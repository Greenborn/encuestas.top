// Porcentaje de votos sobre el total, siempre numérico y con hasta 2 decimales.
function porcentaje(votos, total) {
  return total > 0 ? Number(((Number(votos) / total) * 100).toFixed(2)) : 0;
}

module.exports = porcentaje;
