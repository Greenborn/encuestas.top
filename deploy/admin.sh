#!/usr/bin/env bash
# Moderadores y registro legal en el servidor, por SSH.
#   ./deploy/admin.sh agregar|quitar <correo|id>
#   ./deploy/admin.sh listar | verificar | exportar [...] | purgar --antes AAAA-MM-DD [--confirmar]
# Usa la conexión de deploy/deploy.config.json (la misma que deploy.sh).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG="${DEPLOY_CONFIG:-$SCRIPT_DIR/deploy.config.json}"
die() { echo "ERROR: $*" >&2; exit 1; }
[[ -f "$CONFIG" ]] || die "No existe $CONFIG"

cfg() {
  node -e '
    const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const v = process.argv[2].split(".").reduce((o, k) => (o ? o[k] : undefined), c);
    if (v !== undefined && v !== null) console.log(v);
  ' "$CONFIG" "$1"
}

SSH_HOST="$(cfg ssh.host)"; SSH_PORT="$(cfg ssh.port)"; SSH_USER="$(cfg ssh.user)"
SSH_PASS="$(cfg ssh.password)"; SSH_KEY="$(cfg ssh.identity_file)"
REMOTE_PATH="$(cfg remote.path)"; RUN_AS="$(cfg remote.run_as)"
[[ -n "$SSH_HOST" && -n "$SSH_USER" && -n "$REMOTE_PATH" ]] || die "Config incompleta: ssh.host, ssh.user y remote.path"

SSH_OPTS=(-p "${SSH_PORT:-22}" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
[[ -n "$SSH_KEY" ]] && SSH_OPTS+=(-i "$SSH_KEY")

# Los argumentos viajan escapados, para que el shell remoto no los interprete
ARGS=""
for a in "$@"; do ARGS+=" $(printf '%q' "$a")"; done
SCRIPT="$(printf 'cd %q/backend && NODE_ENV=production node scripts/admin.js%s\n' "$REMOTE_PATH" "$ARGS")"
CMD="bash -s"
[[ -n "$RUN_AS" ]] && CMD="runuser -u $RUN_AS -- env HOME=/home/$RUN_AS bash -s"

if [[ -n "$SSH_PASS" ]]; then
  command -v sshpass >/dev/null 2>&1 || die "sshpass es requerido para autenticar con password"
  printf '%s\n' "$SCRIPT" | SSHPASS="$SSH_PASS" sshpass -e ssh "${SSH_OPTS[@]}" \
    -o PubkeyAuthentication=no -o PreferredAuthentications=password,keyboard-interactive "$SSH_USER@$SSH_HOST" "$CMD"
else
  printf '%s\n' "$SCRIPT" | ssh "${SSH_OPTS[@]}" "$SSH_USER@$SSH_HOST" "$CMD"
fi
