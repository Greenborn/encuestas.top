// Puente hacia el paquete de eventos y errores del SGI.
// Puente hacia el paquete npm @greenborn/express-greenborn-sgi-eventos.
// Aviso de eventos al panel del SGI. Es secundario: va en segundo plano, con tiempo límite,
// y nunca hace fallar la operación. Sin SGI_EVENTOS_URL y SGI_EVENTOS_API_KEY no envía nada.
// Consultas e inicios de sesión se deduplican por visitante (ver yaAvisado).
// No incluir IP, usuario, código de invitación ni opción votada. Única excepción: el comentario nuevo lleva
// la IP, para poder decidir bloqueos.
// Alta, cambios y bajas llevan el contenido completo (también de las privadas) para poder moderar.
const crypto = require('crypto');
const db = require('../database/connection');
const sgi = require('@greenborn/express-greenborn-sgi-eventos/src').crear();

function enviar(tipo, mensaje, datos) {
  return sgi.evento(tipo, mensaje, datos);
}

// Ventana por visitante: mismo tipo, encuesta y visitante se avisa una vez por ventana. Solo en memoria y por proceso; la IP o el usuario quedan como hash.
const MINUTOS_CONSULTA = 15;
const MINUTOS_SESION = 30;
const MAX_AVISOS = 10000;
const SAL = crypto.randomBytes(16);
const avisados = new Map(); // clave -> momento del aviso, del más antiguo al más nuevo

function yaAvisado(tipo, id_encuesta, visitante, minutos) {
  if (!visitante) return false;
  const ventana = minutos * 60000;
  const clave = crypto.createHmac('sha256', SAL).update(`${tipo}|${id_encuesta}|${visitante}`).digest('hex');
  const ahora = Date.now();
  const anterior = avisados.get(clave);
  if (anterior !== undefined && ahora - anterior < ventana) return true;
  avisados.delete(clave);
  avisados.set(clave, ahora);
  if (avisados.size > MAX_AVISOS) avisados.delete(avisados.keys().next().value);
  return false;
}

// Se requiere al usarlo: los limitadores leen la configuración al cargarse, después de dotenv
function ipVisitante(req) {
  return req?.ip ? require('../middleware/anonLimiters').claveIp(req.ip) : null;
}

// En los votos el título solo se informa en las encuestas públicas
function votoRegistrado(encuesta) {
  const privada = Boolean(encuesta.privada);
  const id = Number(encuesta.id_encuesta);
  const titulo = privada ? undefined : encuesta.titulo;
  const mensaje = `Nuevo voto en la encuesta #${id}${titulo ? `: ${titulo}` : ' (privada)'}`.slice(0, 1000);
  return enviar('voto_registrado', mensaje, { id_encuesta: id, modo: encuesta.modo, privada, titulo });
}

// Consulta exitosa del detalle. Mismo criterio que el voto: el título solo en las públicas.
// No incluye quién consulta, IP ni código de invitación.
function consultaRegistrada(encuesta, req) {
  const privada = Boolean(encuesta.privada);
  const id = Number(encuesta.id_encuesta);
  const titulo = privada ? undefined : encuesta.titulo;
  if (yaAvisado('encuesta_consultada', id, ipVisitante(req), MINUTOS_CONSULTA)) return Promise.resolve(false);
  const mensaje = `Consulta de la encuesta #${id}${titulo ? `: ${titulo}` : ' (privada)'}`.slice(0, 1000);
  return enviar('encuesta_consultada', mensaje, { id_encuesta: id, modo: encuesta.modo, privada, titulo });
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
  // Captura de errores del proceso, de console.error y middleware (ver server.js)
  capturarErroresGlobales: (opciones) => sgi.capturarErroresGlobales(opciones),
  capturarConsoleError: () => sgi.capturarConsoleError(),
  middlewareErrores: () => sgi.middlewareErrores(),
  reportarError: (error, contexto) => sgi.reportarError(error, contexto),
  // Arranque del servicio. Sin datos personales. Nunca lanza.
  servicioIniciado: (puerto, version) => {
    try {
      return Promise.resolve(enviar('inicio_servicio', 'Servicio iniciado', { puerto: Number(puerto), version }))
        .catch(() => false);
    } catch {
      return Promise.resolve(false);
    }
  },
  // Sin datos de la cuenta: solo se informa que hubo un ingreso
  inicioSesion: (req) => yaAvisado('inicio_sesion', '', req?.user?.id ?? ipVisitante(req), MINUTOS_SESION)
    ? Promise.resolve(false)
    : enviar('inicio_sesion', 'Un usuario inició sesión'),
  votoRegistrado,
  // Comentario o respuesta nueva. Lleva el texto para moderar y la IP; sin nombre ni correo.
  comentarioPublicado: ({ id_encuesta, id_comentario, id_padre, texto, privada, ip }) => {
    const que = id_padre ? 'Nueva respuesta' : 'Nuevo comentario';
    const datos = { id_encuesta: Number(id_encuesta), id_comentario: Number(id_comentario), id_padre: id_padre ?? null, texto, privada: Boolean(privada), ip: ip || null };
    return enviar('comentario_publicado', `${que} en la encuesta #${datos.id_encuesta}${datos.privada ? ' (privada)' : ''}: ${texto}`.slice(0, 1000), datos);
  },
  // Sin datos de quien denuncia: solo avisa que hay algo para revisar
  denunciaRecibida: (numero, categoria) => enviar('denuncia_recibida', `Denuncia #${numero} pendiente (${categoria})`, { numero, categoria }),
  consultaRegistrada,
  leerEncuesta,
  encuestaCreada: (id_encuesta) => leerYAvisar('encuesta_creada', 'Nueva encuesta', id_encuesta),
  // cambio: { accion, antes, despues } sobre una opción
  encuestaModificada: (id_encuesta, cambio) => leerYAvisar('encuesta_modificada', 'Encuesta modificada', id_encuesta, { cambio }),
  // datos: lo devuelto por leerEncuesta antes de borrar
  encuestaEliminada: (datos) => avisarContenido('encuesta_eliminada', 'Encuesta eliminada', datos)
};
