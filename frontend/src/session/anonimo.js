// Identidad anónima del navegador (encuestas sin cuenta).
// El token lo firma el servidor; acá solo se guarda y se transporta en la cabecera X-Anon-Token.
// Todo acceso a localStorage va en try/catch: puede estar bloqueado (modo estricto, iframes, etc.).

export const CLAVE_TOKEN = 'encuestas_top_anon'
const TOKEN_RE = /^[0-9a-f]{64}\.[0-9a-f]{64}$/

let memoria = null // respaldo si localStorage no sirve

export function esTokenValido(token) {
  return typeof token === 'string' && TOKEN_RE.test(token)
}

function almacen() {
  try {
    return globalThis.localStorage || null
  } catch {
    return null
  }
}

// Devuelve el token guardado (localStorage o memoria) o null. Ignora valores con formato inválido.
export function leerToken() {
  try {
    const ls = almacen()
    const v = ls ? ls.getItem(CLAVE_TOKEN) : null
    if (esTokenValido(v)) return v
  } catch { /* bloqueado */ }
  return esTokenValido(memoria) ? memoria : null
}

// Guarda en memoria siempre y en localStorage si se puede.
// Devuelve true si quedó persistido en localStorage (se verifica leyéndolo de nuevo).
export function guardarToken(token) {
  if (!esTokenValido(token)) return false
  memoria = token
  try {
    const ls = almacen()
    if (!ls) return false
    ls.setItem(CLAVE_TOKEN, token)
    return ls.getItem(CLAVE_TOKEN) === token
  } catch {
    return false
  }
}

export function codigoDeError(err) {
  return err?.codigo || err?.response?.data?.error || null
}

function errorAnon(codigo, mensaje) {
  return Object.assign(new Error(mensaje), { codigo })
}

/**
 * Gestor de la identidad. `pedir({ sinCabecera })` hace GET /anonimo/sesion y devuelve { token, nueva }.
 * - Una sola petición de identidad a la vez (las llamadas simultáneas comparten la promesa).
 * - Guarda siempre el token que devuelve el servidor.
 * - Si localStorage falla y la identidad es nueva, se pide otra vez sin enviar la copia propia:
 *   si el servidor vuelve a dar una identidad nueva, tampoco hay cookie y no se puede garantizar un voto.
 */
export function crearGestorIdentidad(pedir) {
  let enCurso = null
  let bloqueoTotal = null // null = sin evaluar

  async function obtener() {
    const r = await pedir({ sinCabecera: false })
    if (!r || !esTokenValido(r.token)) {
      throw errorAnon('ANON_BAD_RESPONSE', 'Respuesta de identidad inválida')
    }
    const persistido = guardarToken(r.token)
    // Ya se comprobó que no hay cookie ni localStorage: la copia en memoria no alcanza para recordar al navegador
    if (bloqueoTotal === true) {
      throw errorAnon('ANON_STORAGE_BLOCKED', 'Cookies y almacenamiento local bloqueados')
    }
    if (r.nueva && !persistido) {
      if (bloqueoTotal === null) {
        const r2 = await pedir({ sinCabecera: true })
        bloqueoTotal = !!(r2 && r2.nueva === true)
      }
      if (bloqueoTotal) {
        throw errorAnon('ANON_STORAGE_BLOCKED', 'Cookies y almacenamiento local bloqueados')
      }
    }
    return r.token
  }

  function asegurar() {
    if (!enCurso) {
      enCurso = obtener().finally(() => { enCurso = null })
    }
    return enCurso
  }

  return { asegurar }
}

/**
 * Pide identidad, ejecuta `fn` y, si responde ANON_REQUIRED, pide identidad otra vez y reintenta una sola vez.
 */
export async function conIdentidad(asegurar, fn) {
  await asegurar()
  try {
    return await fn()
  } catch (err) {
    if (codigoDeError(err) === 'ANON_REQUIRED') {
      await asegurar()
      return await fn()
    }
    throw err
  }
}

// Solo para pruebas
export function _reiniciar() { memoria = null }
