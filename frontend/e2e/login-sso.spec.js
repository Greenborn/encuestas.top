import { test, expect } from '@playwright/test'
import { mockApi } from './helpers.js'

const UNIQUE_ID = 'dispositivo-de-prueba'
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }

// El SSO se simula: ningún pedido sale de localhost
async function preparar(page, { status = 200 } = {}) {
  const calls = await mockApi(page)
  const logins = []
  await page.route(/\/auth\/login$/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    logins.push(route.request().postDataJSON())
    await route.fulfill({
      status,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify({ data: { bearer_token: 'bearer-prueba', user: { id: 1, email: 'a@example.com', name: 'A' } } })
    })
  })
  await page.addInitScript((id) => localStorage.setItem('app_encuestas_unique_id', id), UNIQUE_ID)
  return { calls, logins }
}

const retorno = `/#/login-redirect?token=temporal-prueba&unique_id=${UNIQUE_ID}`

test('el retorno del SSO envía unique_id y no deja el token en el historial', async ({ page }) => {
  const { calls, logins } = await preparar(page)
  await page.goto('/')
  // Esperar la primera navegación: un cambio de hash durante la carga se descarta
  await expect(page.getByText('Encuesta de prueba')).toBeVisible()
  await page.goto(retorno)
  await expect.poll(() => logins.length).toBe(1)
  await expect.poll(() => page.url()).toMatch(/#\/$/)

  expect(logins).toEqual([{ token: 'temporal-prueba', unique_id: UNIQUE_ID }])
  const guardado = await page.evaluate(() => ({ ...localStorage }))
  expect(guardado.app_encuestas_bearer_token).toBe('bearer-prueba')
  expect(guardado.app_encuestas_session_origin).toBe('sso')
  expect(JSON.parse(guardado.app_encuestas_user)).toEqual({ id: 1 })
  await expect.poll(() => calls.filter((c) => c === 'POST /usuarios/sesion').length).toBe(1)

  await page.goBack()
  expect(page.url()).not.toContain('temporal-prueba')
})

test('si el SSO rechaza el token, tampoco queda en la URL ni hay sesión', async ({ page }) => {
  await preparar(page, { status: 401 })
  await page.goto(retorno)
  await expect(page.getByText('Error al autenticar')).toBeVisible()
  expect(page.url()).not.toContain('temporal-prueba')
  expect(await page.evaluate(() => localStorage.getItem('app_encuestas_bearer_token'))).toBeNull()
})
