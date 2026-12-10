// Aviso de eventos al panel del SGI. Es secundario: va en segundo plano, con tiempo límite,
// y nunca hace fallar la operación. Sin SGI_EVENTOS_URL y SGI_EVENTOS_API_KEY no envía nada.
// No incluir IP, usuario, código de invitación ni opción votada.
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

// El título solo se informa en las encuestas públicas
function avisar(tipo, texto, encuesta) {
  const privada = Boolean(encuesta.privada);
  const id = Number(encuesta.id_encuesta);
  const titulo = privada ? undefined : encuesta.titulo;
  const mensaje = `${texto} #${id}${titulo ? `: ${titulo}` : ' (privada)'}`.slice(0, 1000);
  return enviar(tipo, mensaje, { id_encuesta: id, modo: encuesta.modo, privada, titulo });
}

module.exports = {
  // Sin datos de la cuenta: solo se informa que hubo un ingreso
  inicioSesion: () => enviar('inicio_sesion', 'Un usuario inició sesión'),
  encuestaCreada: (encuesta) => avisar('encuesta_creada', 'Nueva encuesta', encuesta),
  votoRegistrado: (encuesta) => avisar('voto_registrado', 'Nuevo voto en la encuesta', encuesta)
};
