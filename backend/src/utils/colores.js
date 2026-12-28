// Colores de opción sin tope de cantidad: primero los de la paleta y después tonos generados.
// Misma lógica que frontend/src/utils/helpers.js.
const PALETA = ['#1F4FA3', '#E07A1F', '#2E9E6B', '#C93C5B', '#7A4FB8', '#74ACDF', '#B8932B', '#4A5568', '#157F8C', '#D977B5'];

// Tonos separados por el ángulo áureo, alternando luminosidad
function generado(n) {
  const h = (n * 137.508) % 360;
  const l = [0.42, 0.56, 0.32][n % 3];
  const a = 0.6 * Math.min(l, 1 - l);
  const canal = (k) => {
    const x = (k + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)))).toString(16).padStart(2, '0');
  };
  return `#${canal(0)}${canal(8)}${canal(4)}`.toUpperCase();
}

function nuevoColor(usados = []) {
  const set = new Set(usados.map((c) => String(c).toUpperCase()));
  const libre = PALETA.find((c) => !set.has(c));
  if (libre) return libre;
  let n = usados.length;
  while (set.has(generado(n)) && n < usados.length + 100) n++;
  return generado(n);
}

module.exports = { PALETA, nuevoColor };
