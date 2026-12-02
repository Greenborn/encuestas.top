#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# Backup de la base de datos de encuestas.top
#
#   1. Lee la conexión SSH de deploy/deploy.config.json (la misma que usa deploy.sh).
#   2. Se conecta al servidor y, ahí, crea con mysqldump el dump comprimido
#      en un archivo temporal, usando las credenciales de la sección
#      "database" de deploy.config.json.
#   3. Descarga el dump por SSH al directorio de copias de seguridad local.
#   4. Borra el archivo temporal del servidor (también si algo falla).
#
# Uso:
#   ./deploy/backup-db.sh                 # genera el backup
#   ./deploy/backup-db.sh --dry-run       # muestra el plan, no se conecta
#
# Destino: /media/debian/bk_01/encuestas_top_db/encuestas_top_<YYYYmmdd_HHMMSS>.sql.gz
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

log "Servidor: $SSH_USER@$SSH_HOST:$SSH_PORT  (app en $REMOTE_PATH)"
log "Destino:  $FINAL_FILE"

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

echo
echo "============================================="
echo "  BACKUP COMPLETADO"
echo "============================================="
echo "  Servidor: $SSH_USER@$SSH_HOST"
echo "  Archivo:  $FINAL_FILE"
echo "  Tamaño:   $(du -h "$FINAL_FILE" | cut -f1)"
echo "============================================="
