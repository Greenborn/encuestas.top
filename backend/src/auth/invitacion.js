const crypto = require('crypto');

const MIN_INVITACIONES = 2;
const MAX_INVITACIONES = 500;
const CODIGO_RE = /^[0-9a-f]{32}$/;

const generarCodigo = () => crypto.randomBytes(16).toString('hex');
const esCodigoValido = (c) => typeof c === 'string' && CODIGO_RE.test(c);
// Id de votante en usuario/voto_encuesta: el índice único (encuesta, usuario) da un voto por invitación
const idVotanteInvitacion = (codigo) => 'inv_' + crypto.createHash('sha256').update(codigo).digest('hex').slice(0, 64);

module.exports = { MIN_INVITACIONES, MAX_INVITACIONES, generarCodigo, esCodigoValido, idVotanteInvitacion };
