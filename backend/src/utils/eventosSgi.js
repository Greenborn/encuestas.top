// Aviso de eventos al panel del SGI. Es secundario: va en segundo plano, con tiempo límite,
// y nunca hace fallar la operación. Sin SGI_EVENTOS_URL y SGI_EVENTOS_API_KEY no envía nada.
// No incluir IP, usuario, código de invitación ni opción votada.
// Alta, cambios y bajas llevan el contenido completo (también de las privadas) para poder moderar.
const db = require('../database/connection');

const TIEMPO_LIMITE_MS = 3000;

async function enviar(tipo, mensaje, datos) {
  const { SGI_EVENTOS_URL: url, SGI_EVENTOS_API_KEY: apiKey } = process.env;
  if (!url || !apiKey) return;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({ app: 'backend', tipo, mensaje, datos, ocurrido_en: new Date().toISOString() }),
      signal: AbortSignal.timeout(TIEMPO_LIMITE_MS)
    });
    if (!res.ok) console.warn(`[eventos-sgi] ${tipo} rechazado: HTTP ${res.status}`);
  } catch (error) {
    console.warn(`[eventos-sgi] No se pudo enviar ${tipo}: ${error.message}`);
  }
}

// En los votos el título solo se informa en las encuestas públicas
function votoRegistrado(encuesta) {
  const privada = Boolean(encuesta.privada);
  const id = Number(encuesta.id_encuesta);
  const titulo = privada ? undefined : encuesta.titulo;
  const mensaje = `Nuevo voto en la encuesta #${id}${titulo ? `: ${titulo}` : ' (privada)'}`.slice(0, 1000);
  return enviar('voto_registrado', mensaje, { id_encuesta: id, modo: encuesta.modo, privada, titulo });
}

// Contenido completo de la encuesta, sin datos de quién la creó. Nunca lanza.
async function leerEncuesta(id_encuesta) {
  try {
    const encuesta = await db('encuesta').where({ id_encuesta }).first();
    if (!encuesta) return null;
    const opciones = await db('opcion_encuesta')
      .select('opcion_encuesta.id_opcion', 'opcion_encuesta.texto_opcion', 'opcion_encuesta.color',
        db.raw('COUNT(voto_encuesta.id) as votos'))
      .leftJoin('voto_encuesta', 'opcion_encuesta.id_opcion', 'voto_encuesta.id_opcion')
      .where('opcion_encuesta.id_encuesta', id_encuesta)
      .groupBy('opcion_encuesta.id_opcion')
      .orderBy('opcion_encuesta.id_opcion');
    const lista = opciones.map((o) => ({ ...o, votos: Number(o.votos) }));
    return {
      id_encuesta: Number(encuesta.id_encuesta),
      titulo: encuesta.titulo,
      descripcion: encuesta.descripcion,
      modo: encuesta.modo,
      privada: Boolean(encuesta.privada),
      requiere_google: Boolean(encuesta.requiere_google),
      fecha_creacion: encuesta.fecha_creacion,
      fecha_finalizacion: encuesta.fecha_finalizacion,
      total_votos: lista.reduce((total, o) => total + o.votos, 0),
      opciones: lista
    };
  } catch (error) {
    console.warn(`[eventos-sgi] No se pudo leer la encuesta ${id_encuesta}: ${error.message}`);
    return null;
  }
}

function avisarContenido(tipo, texto, datos, extra) {
  const mensaje = `${texto} #${datos.id_encuesta}: ${datos.titulo}${datos.privada ? ' (privada)' : ''}`.slice(0, 1000);
  return enviar(tipo, mensaje, { ...datos, ...extra });
}

// Lee la encuesta como quedó y la informa
async function leerYAvisar(tipo, texto, id_encuesta, extra) {
  const datos = await leerEncuesta(id_encuesta);
  if (datos) await avisarContenido(tipo, texto, datos, extra);
}

module.exports = {
  // Sin datos de la cuenta: solo se informa que hubo un ingreso
  inicioSesion: () => enviar('inicio_sesion', 'Un usuario inició sesión'),
  votoRegistrado,
  leerEncuesta,
  encuestaCreada: (id_encuesta) => leerYAvisar('encuesta_creada', 'Nueva encuesta', id_encuesta),
  // cambio: { accion, antes, despues } sobre una opción
  encuestaModificada: (id_encuesta, cambio) => leerYAvisar('encuesta_modificada', 'Encuesta modificada', id_encuesta, { cambio }),
  // datos: lo devuelto por leerEncuesta antes de borrar
  encuestaEliminada: (datos) => avisarContenido('encuesta_eliminada', 'Encuesta eliminada', datos)
};
