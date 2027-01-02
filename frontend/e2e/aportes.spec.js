import { test, expect } from '@playwright/test'
import { mockApi, encuesta } from './helpers.js'

const conSesion = (page) => page.addInitScript(() => {
  localStorage.setItem('app_encuestas_bearer_token', 'token-de-prueba')
  localStorage.setItem('app_encuestas_user', JSON.stringify({ id: 'u1' }))
})

test.describe('Opciones aportadas', () => {
  test('el creador aprueba, edita o rechaza las propuestas', async ({ page }) => {
    const enc = encuesta({ es_propietario: true, puede_votar: false, opciones_abiertas: true, aportes_pendientes: [{ id: 5, texto_opcion: 'Propuesta' }] })
    const calls = await mockApi(page, { enc })
    await conSesion(page)
    await page.goto('/#/encuestas/1')
    await expect(page.getByRole('heading', { name: 'Te propusieron una opción' })).toBeVisible()
    await page.getByRole('button', { name: 'Aprobar la opción Propuesta' }).click()
    await expect.poll(() => calls.filter((c) => c === 'PUT /encuestas/1/aportes/5/aprobar').length).toBe(1)
    await page.getByRole('button', { name: 'Editar la opción Propuesta' }).click()
    await page.getByLabel('Texto de la opción').fill('Corregida')
    await page.getByRole('button', { name: 'Guardar y aprobar' }).click()
    await expect(page.getByLabel('Texto de la opción')).toBeHidden()
    await expect.poll(() => calls.filter((c) => c === 'PUT /encuestas/1/aportes/5/aprobar').length).toBe(2)
    await page.getByRole('button', { name: 'Rechazar la opción Propuesta' }).click()
    await page.getByRole('button', { name: /confirmar|aceptar|^s[ií]$/i }).click()
    await expect.poll(() => calls).toContain('PUT /encuestas/1/aportes/5/rechazar')
  })

  test('otro usuario registrado propone una opción', async ({ page }) => {
    const enc = encuesta({ opciones_abiertas: true, aporte: { acepto_reglamento: false, suspendido: false, version_reglamento: '2026-12-28' } })
    const calls = await mockApi(page, { enc })
    await conSesion(page)
    await page.goto('/#/encuestas/1')
    await page.getByLabel('¿Falta una opción? Proponela').fill('Opción Tres')
    await page.locator('#aporte-acepta').check()
    await page.getByRole('button', { name: 'Proponer' }).click()
    await expect.poll(() => calls).toContain('POST /encuestas/1/aportes')
  })

  test('quien ya propuso ve el estado y no el formulario', async ({ page }) => {
    await mockApi(page, { enc: encuesta({ opciones_abiertas: true, aporte: { propia: { texto_opcion: 'Opción Tres', estado: 'pendiente' } } }) })
    await conSesion(page)
    await page.goto('/#/encuestas/1')
    await expect(page.getByText('Está esperando que quien creó la encuesta la apruebe.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Proponer' })).toHaveCount(0)
  })

  test('muchas opciones: se puede votar la última y descargar la imagen', async ({ page }) => {
    const opciones = Array.from({ length: 500 }, (_, i) => ({ id_opcion: i + 1, texto_opcion: `Alternativa ${i + 1}`, color: '#1F4FA3' }))
    const resultado_preliminar = Object.fromEntries(opciones.map((o) => [o.id_opcion, { votos: 1 }]))
    const calls = await mockApi(page, { enc: encuesta({ opciones, resultado_preliminar }) })
    await page.goto('/#/encuestas/1')
    const descarga = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Descargar imagen' }).click()
    const bytes = (await import('node:fs')).statSync(await (await descarga).path()).size
    expect(bytes).toBeGreaterThan(10000)
    await page.getByRole('button', { name: 'Votar', exact: true }).click()
    await page.locator('#votar-form').getByText('Alternativa 500', { exact: true }).click()
    await page.getByRole('button', { name: 'Votar', exact: true }).last().click()
    await page.getByRole('button', { name: 'Confirmar voto' }).click()
    await expect.poll(() => calls).toContain('POST /encuestas/1/votar')
  })

  test('el aviso aparece en la tarjeta del listado', async ({ page }) => {
    await mockApi(page, { enc: encuesta({ es_propietario: true, aportes_pendientes: 2 }) })
    await page.goto('/#/encuestas')
    await expect(page.getByText('2 opciones propuestas por revisar')).toBeVisible()
  })
})

test('quien no tiene apodo lo elige antes de proponer', async ({ page }) => {
  await mockApi(page, { enc: encuesta({ opciones_abiertas: true, aporte: { acepto_reglamento: true, suspendido: false, falta_apodo: true } }) })
  await conSesion(page)
  let enviado
  await page.route(/\/api\/usuarios\/apodo/, (route) => {
    const cabeceras = { 'access-control-allow-origin': 'http://localhost:5177', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'PUT,OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cabeceras })
    enviado = route.request().postDataJSON()
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cabeceras, body: JSON.stringify({ data: { apodo: enviado.apodo } }) })
  })
  await page.goto('/#/encuestas/1')
  await expect(page.getByRole('button', { name: 'Proponer' })).toHaveCount(0)
  await page.getByLabel('Elegí un apodo').fill('El Zorro')
  await page.getByRole('button', { name: 'Guardar apodo' }).click()
  await expect.poll(() => enviado).toEqual({ apodo: 'El Zorro' })
})
