// Versión del reglamento vigente. Cambiarla obliga a aceptarlo de nuevo antes de comentar.
// El texto está en frontend/public/reglamento.html: actualizar ambos juntos.
const VERSION_REGLAMENTO = '2026-12-28';

const CATEGORIAS_DENUNCIA = [
  'menores', 'violencia_amenazas', 'discriminacion', 'genero', 'injurias',
  'datos_personales', 'derechos_autor', 'electoral', 'engano_spam', 'otro'
];

const MAX_COMENTARIO = 1000;

module.exports = { VERSION_REGLAMENTO, CATEGORIAS_DENUNCIA, MAX_COMENTARIO };
