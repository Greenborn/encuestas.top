#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# Backup de la base de datos y las imágenes de portada de encuestas.top
#
#   1. Lee la conexión SSH de deploy/deploy.config.json (la misma que usa deploy.sh).
#   2. Se conecta al servidor y, ahí, crea con mysqldump el dump comprimido
#      en un archivo temporal, usando las credenciales de la sección
#      "database" de deploy.config.json.
#   3. Descarga el dump por SSH al directorio de copias de seguridad local.
#   4. Borra el archivo temporal del servidor (también si algo falla).
#   5. Copia las imágenes de portada (PORTADAS_DIR de backend/.env o, si no
#      está definida, backend/public/portadas). La copia es incremental: como
#      cada subida usa un nombre nuevo, solo se bajan (tar por SSH) las que
#      faltan o difieren en tamaño. No borra copias locales de imágenes que ya
#      no estén en el servidor. Las subidas parciales no se copian.
#      Si falla, el dump se conserva y el script termina con error.
#
# Uso:
#   ./deploy/backup-db.sh                 # genera el backup
#   ./deploy/backup-db.sh --dry-run       # muestra el plan, no se conecta
#
# Destino: /media/debian/bk_01/encuestas_top_db/encuestas_top_<YYYYmmdd_HHMMSS>.sql.gz
#          /media/debian/bk_01/encuestas_top_db/portadas/
# -----------------------------------------------------------------------------
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG="${DEPLOY_CONFIG:-$SCRIPT_DIR/deploy.config.json}"
BACKUP_ROOT="${BACKUP_ROOT:-/media/debian/bk_01}"
BACKUP_SUBDIR="${BACKUP_SUBDIR:-encuestas_top_db}"
DB_LABEL="encuestas_top"

DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
elif [[ -n "${1:-}" ]]; then
  echo "Uso: $0 [--dry-run]" >&2
  exit 1
fi

die() { echo "ERROR: $*" >&2; exit 1; }
log() { echo "==> $*"; }

command -v node  >/dev/null 2>&1 || die "node es requerido en la máquina local"
command -v gzip  >/dev/null 2>&1 || die "gzip es requerido en la máquina local"
[[ -f "$CONFIG" ]] || die "No existe $CONFIG (copiar deploy/deploy.config.example.json y completarlo)"

# Lee un valor de la config por ruta punteada, ej: ssh.host
cfg() {
  node -e '
    const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const v = process.argv[2].split(".").reduce((o, k) => (o ? o[k] : undefined), c);
    if (v === undefined || v === null) process.exit(0);
    console.log(Array.isArray(v) ? v.join(" ") : v);
  ' "$CONFIG" "$1"
}

SSH_HOST="$(cfg ssh.host)"
SSH_PORT="$(cfg ssh.port)"
SSH_USER="$(cfg ssh.user)"
SSH_PASS="$(cfg ssh.password)"
SSH_KEY="$(cfg ssh.identity_file)"
REMOTE_PATH="$(cfg remote.path)"
# Opcional: usuario del servidor que es dueño de la app (ver deploy.sh).
RUN_AS="$(cfg remote.run_as)"
DB_HOST="$(cfg database.host)"
DB_PORT="$(cfg database.port)"
DB_NAME="$(cfg database.name)"
DB_USER="$(cfg database.user)"
DB_PASS="$(cfg database.password)"

[[ -n "$SSH_HOST" && -n "$SSH_USER" && -n "$REMOTE_PATH" ]] \
  || die "Config incompleta: ssh.host, ssh.user y remote.path son obligatorios"
[[ -n "$DB_NAME" && -n "$DB_USER" && -n "$DB_PASS" ]] \
  || die "Config incompleta: database.name, database.user y database.password son obligatorios"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-3306}"
SSH_PORT="${SSH_PORT:-22}"

BACKUP_DIR="$BACKUP_ROOT/$BACKUP_SUBDIR"
TS="$(date +%Y%m%d_%H%M%S)"
FINAL_FILE="$BACKUP_DIR/${DB_LABEL}_${TS}.sql.gz"
PARTIAL_FILE="${FINAL_FILE}.partial"
PORTADAS_DEST="$BACKUP_DIR/portadas"
PORTADAS_TMP=""

log "Servidor: $SSH_USER@$SSH_HOST:$SSH_PORT  (app en $REMOTE_PATH)"
log "Destino:  $FINAL_FILE"
log "Portadas: $PORTADAS_DEST (incremental)"

if [[ "$DRY_RUN" -eq 1 ]]; then
  log "Dry-run: no se hizo conexión SSH ni se escribió ningún archivo."
  exit 0
fi

# --- Destino local -----------------------------------------------------------
# Se exige que la unidad de backups esté montada para no escribir en el disco raíz.
mountpoint -q "$BACKUP_ROOT" || die "$BACKUP_ROOT no está montado; montá la unidad de backups antes de continuar"
mkdir -p "$BACKUP_DIR" || die "No se pudo crear $BACKUP_DIR"
[[ -w "$BACKUP_DIR" ]] || die "Sin permisos de escritura en $BACKUP_DIR"

# --- Conexión SSH (mismo criterio que deploy.sh) -----------------------------
SSH_OPTS=(-p "$SSH_PORT" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
if [[ -n "$SSH_KEY" ]]; then
  SSH_OPTS+=(-i "$SSH_KEY")
fi

run_ssh() {
  if [[ -n "$SSH_PASS" ]]; then
    command -v sshpass >/dev/null 2>&1 || die "sshpass es requerido para autenticar con password (apt install sshpass)"
    SSHPASS="$SSH_PASS" sshpass -e ssh "${SSH_OPTS[@]}" \
      -o PubkeyAuthentication=no -o PreferredAuthentications=password,keyboard-interactive \
      "$SSH_USER@$SSH_HOST" "$@"
  else
    ssh "${SSH_OPTS[@]}" "$SSH_USER@$SSH_HOST" "$@"
  fi
}

# Script que corre en el servidor. Se envía por stdin, con las credenciales de
# deploy.config.json (sección database) al inicio. La contraseña va por MYSQL_PWD,
# no como argumento, para no aparecer en la lista de procesos.
# Argumento: ruta del temporal de salida.
REMOTE_SCRIPT="$(printf '%s\n' \
  'set -o pipefail' \
  'umask 077' \
  "export MYSQL_PWD=$(printf '%q' "$DB_PASS")" \
  "DB_HOST=$(printf '%q' "$DB_HOST")" \
  "DB_PORT=$(printf '%q' "$DB_PORT")" \
  "DB_USER=$(printf '%q' "$DB_USER")" \
  "DB_NAME=$(printf '%q' "$DB_NAME")" \
  'OUT="$1"' \
  'mysqldump \' \
  '  -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" \' \
  '  --single-transaction --quick --routines --triggers --events \' \
  '  --no-tablespaces --default-character-set=utf8mb4 \' \
  '  "$DB_NAME" | gzip -c > "$OUT"')"

# Temporal en el servidor: se crea con el dump y se borra tras descargarlo.
REMOTE_TMP="/tmp/${DB_LABEL}_${TS}_$$.sql.gz"

remove_remote_tmp() {
  [[ -n "$REMOTE_TMP" ]] || return 0
  if run_ssh "rm -f '$REMOTE_TMP'" >/dev/null 2>&1; then
    log "Temporal remoto borrado: $REMOTE_TMP"
  else
    echo "AVISO: no se pudo borrar el temporal remoto $REMOTE_TMP (borrarlo a mano)" >&2
  fi
  REMOTE_TMP=""
}

cleanup() {
  [[ -n "$PARTIAL_FILE" ]] && rm -f "$PARTIAL_FILE"
  [[ -n "$PORTADAS_TMP" ]] && rm -rf "${PORTADAS_TMP:?}"
  remove_remote_tmp
}
trap cleanup EXIT

log "Generando dump en el servidor ($REMOTE_TMP)"
printf '%s\n' "$REMOTE_SCRIPT" | run_ssh bash -s -- "$REMOTE_TMP" \
  || die "Falló el mysqldump remoto"

log "Descargando copia por SSH"
run_ssh "cat '$REMOTE_TMP'" > "$PARTIAL_FILE" || die "Falló la descarga del backup"
remove_remote_tmp

log "Verificando integridad del archivo"
gzip -t "$PARTIAL_FILE" || die "El archivo comprimido está corrupto"
zcat "$PARTIAL_FILE" | tail -n 2 | grep -q "Dump completed" \
  || die "El dump no terminó correctamente (falta la línea 'Dump completed')"

mv "$PARTIAL_FILE" "$FINAL_FILE" || die "No se pudo mover el backup a $FINAL_FILE"
PARTIAL_FILE=""

# --- Imágenes de portada -----------------------------------------------------
# Script remoto: escribe por stdout un tar con las portadas que faltan en la copia
# local. Recibe la ruta de la app; la lista local ("nombre tamaño") se le agrega
# al enviarlo. Los avisos van por stderr para no ensuciar el tar.
PORTADAS_SCRIPT="$(cat <<'REMOTO'
set -euo pipefail
export LC_ALL=C
cd "$1/backend"

dir=""
if [[ -e .env ]]; then
  [[ -r .env ]] || { echo "Sin permiso para leer $1/backend/.env" >&2; exit 1; }
  # Mismo criterio que dotenv: vale la última definición; admite comillas y comentarios
  dir="$(sed -nE 's/^[[:space:]]*(export[[:space:]]+)?PORTADAS_DIR[[:space:]]*=[[:space:]]*//p' .env | tail -n 1 | tr -d '\r')"
  case "$dir" in
    \"*) dir="${dir#?}"; dir="${dir%%\"*}" ;;
    \'*) dir="${dir#?}"; dir="${dir%%\'*}" ;;
    *) dir="${dir%%#*}"; dir="${dir%"${dir##*[![:space:]]}"}" ;;
  esac
fi
dir="${dir:-public/portadas}"

if [[ ! -e "$dir" ]]; then
  echo "La carpeta de portadas todavía no existe ($dir): no hay imágenes para copiar" >&2
  tar -cf - -T /dev/null
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "${work:?}"' EXIT
printf '%s\n' "$LOCAL_LIST" | sort > "$work/local"
# -maxdepth 1 deja afuera las subidas parciales (encuestas-subidas/)
find "$dir/" -maxdepth 1 -type f -regextype posix-extended \
  -regex '.*/[0-9a-f]{32}-(full|og|card|mini)\.jpg' -printf '%f %s\n' | sort > "$work/remoto"
comm -23 "$work/remoto" "$work/local" | cut -d' ' -f1 > "$work/nuevas"
# --ignore-failed-read: una portada puede borrarse mientras se copia
tar -cf - --ignore-failed-read -C "$dir" -T "$work/nuevas"
REMOTO
)"

backup_portadas() {
  local lista cmd nombres n=0
  mkdir -p "$PORTADAS_DEST" || return 1
  PORTADAS_TMP="$(mktemp -d "$BACKUP_DIR/.portadas.partial.XXXXXX")" || return 1
  lista="$(find "$PORTADAS_DEST" -maxdepth 1 -type f -name '*.jpg' -printf '%f %s\n')" || return 1

  cmd="bash -s --"
  [[ -n "$RUN_AS" ]] && cmd="runuser -u $RUN_AS -- env HOME=/home/$RUN_AS bash -s --"
  { printf 'LOCAL_LIST=%q\n' "$lista"; printf '%s\n' "$PORTADAS_SCRIPT"; } \
    | run_ssh "$cmd $(printf '%q' "$REMOTE_PATH")" > "$PORTADAS_TMP/portadas.tar" || return 1

  # Se extrae aparte y se mueve al final: una descarga cortada no deja imágenes a medias
  nombres="$(tar -tf "$PORTADAS_TMP/portadas.tar")" || return 1
  if [[ -n "$nombres" ]]; then
    if grep -qvE '^[0-9a-f]{32}-(full|og|card|mini)\.jpg$' <<<"$nombres"; then
      echo "El archivo recibido contiene nombres inesperados" >&2
      return 1
    fi
    mkdir "$PORTADAS_TMP/x" || return 1
    tar -xf "$PORTADAS_TMP/portadas.tar" -C "$PORTADAS_TMP/x" --no-same-owner || return 1
    find "$PORTADAS_TMP/x" -maxdepth 1 -type f -exec mv -f -t "$PORTADAS_DEST" {} + || return 1
    n="$(wc -l <<<"$nombres")"
  fi
  rm -rf "${PORTADAS_TMP:?}"
  PORTADAS_TMP=""
  log "Imágenes nuevas copiadas: $n"
}

log "Copiando imágenes de portada"
PORTADAS_OK=1
backup_portadas || PORTADAS_OK=0

echo
echo "============================================="
if [[ "$PORTADAS_OK" -eq 1 ]]; then
  echo "  BACKUP COMPLETADO"
else
  echo "  BACKUP INCOMPLETO: fallaron las imágenes"
fi
echo "============================================="
echo "  Servidor: $SSH_USER@$SSH_HOST"
echo "  Archivo:  $FINAL_FILE"
echo "  Tamaño:   $(du -h "$FINAL_FILE" | cut -f1)"
if [[ "$PORTADAS_OK" -eq 1 ]]; then
  echo "  Portadas: $PORTADAS_DEST ($(du -sh "$PORTADAS_DEST" | cut -f1))"
fi
echo "============================================="

[[ "$PORTADAS_OK" -eq 1 ]] || die "No se pudieron copiar las imágenes de portada (el dump de la base quedó guardado)"
