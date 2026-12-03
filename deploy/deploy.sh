#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# Despliegue de encuestas.top
#
#   1. Autobump de versión (+0.0.1) en frontend, backend y social_links.
#   2. Commit del bump y push a origin de la rama configurada.
#   3. Conexión SSH al servidor y, ahí:
#        - git fetch + reset a origin/<rama> (pisa los cambios locales del servidor)
#        - npm install en backend, social_links y frontend
#        - build del frontend (vite build)
#        - migraciones de la base (antes de reiniciar)
#        - pm2 restart de los procesos configurados
#
# Uso:
#   ./deploy/deploy.sh            # despliega
#   ./deploy/deploy.sh --dry-run  # muestra el plan, no modifica nada
#
# Configuración: deploy/deploy.config.json (gitignorado). Ver deploy.config.example.json
# -----------------------------------------------------------------------------
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CONFIG="${DEPLOY_CONFIG:-$SCRIPT_DIR/deploy.config.json}"
VERSION_FILES=(frontend backend social_links)

DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
elif [[ -n "${1:-}" ]]; then
  echo "Uso: $0 [--dry-run]" >&2
  exit 1
fi

die() { echo "ERROR: $*" >&2; exit 1; }
log() { echo "==> $*"; }

command -v node >/dev/null 2>&1 || die "node es requerido en la máquina local"
command -v git  >/dev/null 2>&1 || die "git es requerido en la máquina local"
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
# Opcional: usuario del servidor que es dueño de la app y de sus procesos pm2.
RUN_AS="$(cfg remote.run_as)"
BRANCH="$(cfg git.branch)"
PM2_PROCS="$(cfg pm2.processes)"

[[ -n "$SSH_HOST" && -n "$SSH_USER" && -n "$REMOTE_PATH" && -n "$BRANCH" && -n "$PM2_PROCS" ]] \
  || die "Config incompleta: ssh.host, ssh.user, remote.path, git.branch y pm2.processes son obligatorios"
SSH_PORT="${SSH_PORT:-22}"

cd "$REPO_DIR"

# --- Validaciones locales -----------------------------------------------------
CUR_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[[ "$CUR_BRANCH" == "$BRANCH" ]] \
  || die "La rama local es '$CUR_BRANCH' pero la config indica '$BRANCH'. Cambiá de rama o ajustá git.branch."

if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  die "Hay cambios sin commitear en tracked files. Commiteá o descartá antes de desplegar."
fi

# --- Autobump -----------------------------------------------------------------
CURRENT_VERSION="$(node -e 'process.stdout.write(require(process.argv[1]).version)' "$REPO_DIR/frontend/package.json")"
NEW_VERSION="$(node -e '
  const [a, b, c] = process.argv[1].split(".").map(Number);
  process.stdout.write(`${a}.${b}.${c + 1}`);
' "$CURRENT_VERSION")"

log "Versión: $CURRENT_VERSION -> $NEW_VERSION"
log "Servidor: $SSH_USER@$SSH_HOST:$SSH_PORT  ($REMOTE_PATH, rama $BRANCH)"
log "PM2: $PM2_PROCS"

if [[ "$DRY_RUN" -eq 1 ]]; then
  log "Dry-run: no se modificó nada, no se hizo push ni conexión SSH."
  exit 0
fi

for d in "${VERSION_FILES[@]}"; do
  f="$REPO_DIR/$d/package.json"
  node -e '
    const fs = require("fs");
    const [file, from, to] = process.argv.slice(1);
    const src = fs.readFileSync(file, "utf8");
    const re = /("version"\s*:\s*")([^"]+)(")/;
    const m = src.match(re);
    if (!m) { console.error(`${file}: no tiene campo "version"`); process.exit(1); }
    console.log(`${file}: ${m[2]} -> ${to}`);
    fs.writeFileSync(file, src.replace(re, `$1${to}$3`));
  ' "$f" "$CURRENT_VERSION" "$NEW_VERSION"
  git add "$d/package.json"
done

log "Commit del bump"
git commit -q -m "chore(release): v$NEW_VERSION" \
  -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"

log "Push a origin/$BRANCH"
git push origin "$BRANCH"

# --- Conexión SSH -------------------------------------------------------------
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

# Script que corre en el servidor. Se envía por stdin; argumentos: path rama procesos_pm2...
REMOTE_SCRIPT='
set -euo pipefail
APP_DIR="$1"; BRANCH="$2"; shift 2

cd "$APP_DIR"

echo "-> Sincronizando repositorio ($BRANCH)"
git fetch --force origin "+refs/heads/$BRANCH:refs/remotes/origin/$BRANCH"
# -f: el servidor es solo destino, se pisan sus cambios locales (ej: package-lock.json
# reescrito por npm install). Los archivos ignorados (.env) no están en el repo y se conservan.
git checkout -f -B "$BRANCH" "origin/$BRANCH"
git reset --hard "origin/$BRANCH"

echo "-> Instalando dependencias de backend"
(cd backend && npm install --omit=dev --no-audit --no-fund)

echo "-> Instalando dependencias de social_links"
(cd social_links && npm install --omit=dev --no-audit --no-fund)

echo "-> Instalando dependencias y compilando frontend"
(cd frontend && npm install --no-audit --no-fund && npm run build)

# Antes del reinicio: si una migración falla, set -e corta y no se reinicia nada.
# Sin comillas simples: este script remoto está delimitado por ellas.
echo "-> Migraciones de base de datos"
(cd backend && NODE_ENV=production npx --no-install knex migrate:status && NODE_ENV=production npm run migrate)

echo "-> Reiniciando procesos pm2: $*"
for p in "$@"; do
  pm2 restart "$p" --update-env
done

pm2 list
echo "-> Remoto OK"
'

log "Ejecutando despliegue remoto"
REMOTE_CMD="bash -s --"
[[ -n "$RUN_AS" ]] && REMOTE_CMD="runuser -u $RUN_AS -- env HOME=/home/$RUN_AS bash -s --"
printf '%s\n' "$REMOTE_SCRIPT" | run_ssh $REMOTE_CMD "$REMOTE_PATH" "$BRANCH" $PM2_PROCS

log "Despliegue v$NEW_VERSION finalizado"
