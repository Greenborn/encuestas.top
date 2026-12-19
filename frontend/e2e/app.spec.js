import { test, expect } from '@playwright/test'
import { mockApi, encuesta } from './helpers.js'

test.describe('Navegación', () => {
  test('home carga y navega a la lista de encuestas', async ({ page }) => {
    await mockApi(page)
    await page.goto('/#/')
    await expect(page.getByRole('heading', { name: 'Encuestas para explorar' })).toBeVisible()
    await page.goto('/#/encuestas')
    await expect(page.getByRole('heading', { name: 'Encuestas', exact: true })).toBeVisible()
    await expect(page.getByText('Encuesta de prueba')).toBeVisible()
  })

  test('ruta inexistente redirige a la home', async ({ page }) => {
    await mockApi(page)
    await page.goto('/#/no-existe-esta-ruta')
    await expect(page).toHaveURL(/#\/$/)
  })
})

test.describe('Votar', () => {
  test('abre el modal de votar y se cierra con Cancelar', async ({ page }) => {
    await mockApi(page)
    await page.goto('/#/encuestas')
    await page.getByRole('button', { name: 'Votar' }).first().click()
    await expect(page.getByText('Elegí tu opción')).toBeVisible()
    await page.getByRole('button', { name: 'Cancelar' }).click()
    await expect(page.getByText('Elegí tu opción')).toBeHidden()
  })

  test('confirmar voto envía el POST y muestra el agradecimiento', async ({ page }) => {
    const calls = await mockApi(page)
    await page.goto('/#/encuestas/1')
    await page.getByRole('button', { name: 'Votar', exact: true }).click()
    await page.locator('#votar-form').getByText('Opción Uno').click()
    await page.getByRole('button', { name: 'Votar', exact: true }).last().click()
    await expect(page.getByText('Vas a votar por esta opción:')).toBeVisible()
    await page.getByRole('button', { name: 'Confirmar voto' }).click()
    await expect(page.getByText('¡Gracias por votar!')).toBeVisible()
    expect(calls).toContain('POST /encuestas/1/votar')
  })

  test('cancelar la confirmación no envía el voto', async ({ page }) => {
    const calls = await mockApi(page)
    await page.goto('/#/encuestas/1')
    await page.getByRole('button', { name: 'Votar', exact: true }).click()
    await page.locator('#votar-form').getByText('Opción Dos').click()
    await page.getByRole('button', { name: 'Votar', exact: true }).last().click()
    await page.getByRole('button', { name: 'Cancelar' }).last().click()
    await expect(page.getByText('Vas a votar por esta opción:')).toBeHidden()
    expect(calls).not.toContain('POST /encuestas/1/votar')
  })

  test('cerrar "Confirmá tu voto" con la X cancela el voto pendiente sin votar', async ({ page }) => {
    const calls = await mockApi(page, { enc: encuesta({ modo: 'google' }) })
    // Sesión simulada y voto pendiente guardado antes del login
    await page.addInitScript(() => {
      localStorage.setItem('app_encuestas_bearer_token', 'token-falso')
      localStorage.setItem('app_encuestas_user', JSON.stringify({ id: 1 }))
      localStorage.setItem('encuestas_top_voto_pendiente', JSON.stringify({ id_encuesta: 1, id_opcion: 10 }))
      localStorage.setItem('encuestas_top_return_id', '1')
    })
    await page.goto('/#/encuestas/1')
    await expect(page.getByText('Vas a votar por esta opción:')).toBeVisible()
    await page.getByRole('dialog').last().getByRole('button', { name: 'Cerrar' }).first().click()
    await expect(page.getByText('Vas a votar por esta opción:')).toBeHidden()
    expect(await page.evaluate(() => localStorage.getItem('encuestas_top_voto_pendiente'))).toBeNull()
    expect(calls).not.toContain('POST /encuestas/1/votar')
  })
})

test.describe('Compartir y eliminar', () => {
  test('el modal de compartir se abre y se cierra', async ({ page }) => {
    await mockApi(page)
    await page.goto('/#/encuestas/1')
    await page.getByRole('button', { name: 'Compartir' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').last().getByRole('button', { name: 'Cerrar' }).first().click()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('cancelar la eliminación no llama a DELETE', async ({ page }) => {
    const calls = await mockApi(page, { enc: encuesta({ es_propietario: true }) })
    await page.goto('/#/encuestas/1')
    await page.getByRole('button', { name: 'Eliminar encuesta' }).click()
    await expect(page.getByText('No se puede deshacer')).toBeVisible()
    await page.getByRole('button', { name: 'No', exact: true }).click()
    await expect(page.getByText('No se puede deshacer')).toBeHidden()
    expect(calls.filter(c => c.startsWith('DELETE'))).toEqual([])
  })
})
