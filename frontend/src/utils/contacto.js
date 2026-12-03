// Única fuente del correo de denuncias (configurable con VITE_CORREO_DENUNCIAS).
export const CORREO_DENUNCIAS = import.meta.env.VITE_CORREO_DENUNCIAS || 'luciano.n.vega@gmail.com'

// Enlace mailto para denunciar una encuesta; el asunto lleva el id.
export const mailtoDenuncia = (idEncuesta) =>
  `mailto:${CORREO_DENUNCIAS}?subject=${encodeURIComponent(`Denuncia de encuesta ${idEncuesta}`)}`
