// Cliente del SSO que le informa la IP del usuario (X-Client-IP). Sin esto el SSO ve siempre la IP
// de este backend y todos los usuarios comparten su límite de pedidos.
// El SSO solo la acepta si esta máquina figura en su TRUSTED_BACKEND_IPS.
const { AsyncLocalStorage } = require('async_hooks');
const axios = require('axios');

const contexto = new AsyncLocalStorage();
// El paquete llama al cliente sin la petición: la IP viaja en el contexto asíncrono
const recordarIp = (req, res, next) => contexto.run(req.ip, next);

function crearSsoClient({ ssoBaseUrl, timeoutMs = 5000, logger = console }) {
  const base = String(ssoBaseUrl).replace(/\/+$/, '');
  const opciones = (token) => {
    const ip = contexto.getStore();
    return { headers: { Authorization: `Bearer ${token}`, ...(ip ? { 'X-Client-IP': ip } : {}) }, timeout: timeoutMs };
  };
  const conId = (ruta, id) => `${base}${ruta}?unique_id=${encodeURIComponent(id)}`;

  return {
    base,
    log: logger,
    verifyToken: (token, uniqueId) => axios.get(conId('/auth/verify', uniqueId), opciones(token)),
    extendSession: (token, uniqueId) => axios.post(`${base}/auth/extend`, { unique_id: uniqueId }, opciones(token)),
    logout: (token, uniqueId) => axios.post(conId('/auth/logout', uniqueId), null, opciones(token)),
    isTokenValid: (res) => Boolean(res?.data?.success && res?.data?.data?.valid)
  };
}

module.exports = { crearSsoClient, recordarIp };
