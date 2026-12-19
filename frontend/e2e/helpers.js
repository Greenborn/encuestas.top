// Mocks de red: la app apunta a http://localhost:<puerto>/api (nunca a producción).
const TOKEN_ANON = 'a'.repeat(64) + '.' + 'b'.repeat(64)

export const encuesta = (extra = {}) => ({
  id_encuesta: 1,
  titulo: 'Encuesta de prueba',
  descripcion: 'Descripción de prueba',
  modo: 'anonimo',
  puede_votar: true,
  ya_voto: false,
  es_propietario: false,
  fecha_finalizacion: '2099-01-01T00:00:00.000Z',
  fecha_creacion: '2025-01-01T00:00:00.000Z',
  opciones: [
    { id_opcion: 10, texto_opcion: 'Opción Uno', color: '#ff0000' },
    { id_opcion: 11, texto_opcion: 'Opción Dos', color: '#0000ff' }
  ],
  resultado_preliminar: { 10: { votos: 3 }, 11: { votos: 1 } },
  ...extra
})

// La API es de otro origen (localhost:3000): se simulan las cabeceras CORS
const CORS = {
  'access-control-allow-origin': 'http://localhost:5177',
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS'
}
const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) })

// Registra mocks y devuelve el registro de llamadas por método+ruta.
export async function mockApi(page, { enc = encuesta() } = {}) {
  const calls = []
  // Cualquier host externo (SGI, SSO, social) se corta: nada sale de localhost
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort())
  // La API puede estar en :3000 o :3003 según el .env
  await page.route(/^http:\/\/localhost:(?!5177)\d+\/api\//, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api/, '')
    const method = req.method()
    calls.push(`${method} ${path}`)
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (path === '/anonimo/sesion') return json(route, { data: { token: TOKEN_ANON, nueva: false } })
    if (method === 'GET' && path === '/encuestas') {
      return json(route, { data: { encuestas: [enc], pagination: { pages: 1, total: 1 } } })
    }
    if (method === 'GET' && path === `/encuestas/${enc.id_encuesta}/opciones`) {
      return json(route, { data: { opciones: enc.opciones } })
    }
    if (method === 'GET' && path === `/encuestas/${enc.id_encuesta}`) return json(route, { data: enc })
    if (method === 'POST' && path.endsWith('/votar')) return json(route, { data: { ok: true } })
    if (method === 'DELETE') return json(route, { data: { ok: true } })
    return json(route, { data: {} })
  })
  return calls
}
