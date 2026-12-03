// page y limit de la query como enteros positivos; lo inválido cae al valor por defecto.
const MAX_LIMIT = 100;

function entero(valor, defecto, maximo) {
  const n = Number(valor);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, maximo) : defecto;
}

function paginacion(query) {
  const page = entero(query.page, 1, 1000000);
  const limit = entero(query.limit, 10, MAX_LIMIT);
  return { page, limit, offset: (page - 1) * limit };
}

module.exports = paginacion;
