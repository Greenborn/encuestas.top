// Mensajes para el usuario a partir de errores de la API (nunca se muestra el código crudo).

const POR_CODIGO = {
  ANON_STORAGE_BLOCKED: 'Tu navegador está bloqueando las cookies y el almacenamiento local de este sitio, así que no podemos recordar tu identidad. Sin eso no registramos votos ni creamos encuestas sin cuenta. Habilitalos para este sitio y probá de nuevo.',
  ANON_DISABLED: 'Las encuestas sin cuenta no están disponibles por ahora.',
  ANON_REQUIRED: 'No pudimos validar tu navegador. Recargá la página y probá de nuevo.',
  ANON_BAD_RESPONSE: 'No pudimos validar tu navegador. Probá de nuevo en unos instantes.',
  INVITATION_INVALID: 'Este enlace de invitación no es válido para esta encuesta.',
  INVALID_MODE: 'El tipo de encuesta elegido no es válido. Elegí otra opción.',
  COMMENTS_DISABLED: 'Esta encuesta no admite comentarios.',
  COMMENTS_SUSPENDED: 'Tu cuenta no puede comentar por incumplir el reglamento.',
  COMMENT_NOT_FOUND: 'Ese comentario ya no está disponible.',
  COMMENT_UNAVAILABLE: 'Ese comentario ya no admite respuestas.',
  MAX_DEPTH: 'El hilo llegó al máximo de respuestas anidadas.',
  RULES_NOT_ACCEPTED: 'Para publicar tenés que aceptar el reglamento.',
  NICKNAME_REQUIRED: 'Para publicar tenés que elegir un apodo. Recargá la página para hacerlo.',
  NICKNAME_TAKEN: 'Ese apodo ya lo usa otra persona. Probá con otro.',
  NICKNAME_SUSPENDED: 'Tu cuenta no puede cambiar el apodo por incumplir el reglamento.',
  POLL_REMOVED: 'Esta encuesta fue retirada por moderación.',
  CONTRIBUTIONS_DISABLED: 'Esta encuesta no admite opciones nuevas.',
  CONTRIBUTIONS_SUSPENDED: 'Tu cuenta no puede publicar por incumplir el reglamento.',
  DUPLICATE_OPTION: 'Esa opción ya está en la encuesta.',
  ALREADY_CONTRIBUTED: 'Ya propusiste una opción en esta encuesta.',
  PROPOSAL_NOT_FOUND: 'Esa propuesta ya fue resuelta.',
  INVITATION_REQUIRED: 'Para proponer una opción necesitás un enlace de invitación válido.',
  OWNER_CANNOT_CONTRIBUTE: 'Ya sos quien creó esta encuesta.',
  IP_BLOCKED: 'Tu conexión está bloqueada por incumplir el reglamento. Podés reclamar al correo de contacto.',
  ALREADY_VOTED_IP: 'Ya se votó en esta encuesta desde tu conexión: admite un solo voto por dirección IP.',
  ALREADY_VOTED: 'Ya votaste en esta encuesta.',
  POLL_FINISHED: 'Esta encuesta ya finalizó, no admite votos ni cambios.',
  POLL_NOT_FOUND: 'No encontramos esta encuesta.',
  OPTION_NOT_FOUND: 'Esa opción ya no está disponible. Elegí otra.',
  OPTION_HAS_VOTES: 'Esa opción ya tiene votos, así que no se puede borrar ni cambiar su texto.',
  POLL_NOT_FOUND_OR_UNAUTHORIZED: 'No encontramos la encuesta o no tenés permiso para administrarla desde este navegador.',
  ANON_IDENTITY_RATE_LIMIT: 'Se pidieron demasiadas identidades desde tu red en poco tiempo. Probá de nuevo más tarde.',
  ANON_CREATE_RATE_LIMIT: 'Se crearon demasiadas encuestas sin cuenta desde tu red en poco tiempo. Probá de nuevo más tarde o ingresá con Google.',
  ANON_VOTE_RATE_LIMIT: 'Hubo demasiados votos desde tu red en poco tiempo. Probá de nuevo más tarde.'
}

export function codigoError(err) {
  return err?.codigo || err?.response?.data?.error || null
}

/**
 * @param err error de axios o de session/anonimo
 * @param porDefecto texto si no hay nada más específico
 */
export function mensajeError(err, porDefecto = 'No pudimos completar la acción. Probá de nuevo en unos instantes.') {
  const codigo = codigoError(err)
  if (codigo && POR_CODIGO[codigo]) return POR_CODIGO[codigo]
  const status = err?.response?.status
  const data = err?.response?.data
  if (Array.isArray(data?.errors) && data.errors.length) {
    const msgs = [...new Set(data.errors.map(e => e?.msg).filter(Boolean))]
    if (msgs.length) return `Revisá los datos: ${msgs.join('. ')}.`
  }
  if (status === 429) return 'Hiciste demasiados intentos en poco tiempo. Esperá un rato y probá de nuevo.'
  if (status === 401) return 'Tu sesión venció. Volvé a ingresar con Google.'
  if (err && !err.response && err.request) return 'No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.'
  return porDefecto
}
