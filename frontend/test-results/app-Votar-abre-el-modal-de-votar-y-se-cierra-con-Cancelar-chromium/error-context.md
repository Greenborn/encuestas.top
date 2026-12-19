# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: app.spec.js >> Votar >> abre el modal de votar y se cierra con Cancelar
- Location: e2e/app.spec.js:22:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Votar' }).first()

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - link "Saltar al contenido" [ref=e4] [cursor=pointer]:
    - /url: /#contenido
  - banner [ref=e5]:
    - navigation "Principal" [ref=e6]:
      - link "Encuesta.top" [ref=e7] [cursor=pointer]:
        - /url: /#/
      - generic [ref=e9]:
        - list [ref=e10]:
          - listitem [ref=e11]:
            - link "Inicio" [ref=e12] [cursor=pointer]:
              - /url: /#/
          - listitem [ref=e13]:
            - link "Encuestas" [ref=e14] [cursor=pointer]:
              - /url: /#/encuestas
          - listitem [ref=e15]:
            - link "Crear encuesta" [ref=e16] [cursor=pointer]:
              - /url: /#/encuestas/nueva
          - listitem [ref=e17]:
            - link "Mis encuestas" [ref=e18] [cursor=pointer]:
              - /url: /#/mis-encuestas
        - button "Ingresar" [ref=e20] [cursor=pointer]
  - region "Cookies y datos en tu navegador" [ref=e24]:
    - generic [ref=e25]:
      - generic [ref=e26]:
        - heading "Cookies y datos en tu navegador" [level=2] [ref=e27]
        - paragraph [ref=e28]:
          - text: Usamos cookies y almacenamiento local solo para que el sitio funcione, como ingresar con tu cuenta o votar sin cuenta. No usamos publicidad ni analítica.
          - link "Ver el detalle" [ref=e29] [cursor=pointer]:
            - /url: /#/cookies
      - button "Entendido" [ref=e30] [cursor=pointer]
  - main [ref=e31]:
    - region "Encuestas" [ref=e33]:
      - generic [ref=e34]:
        - generic [ref=e35]:
          - heading "Encuestas" [level=1] [ref=e36]
          - paragraph [ref=e37]: Mirá las encuestas públicas y sumá tu voto.
        - link "Crear encuesta" [ref=e38] [cursor=pointer]:
          - /url: /#/encuestas/nueva
      - generic [ref=e40]:
        - generic [ref=e41]: Buscar encuestas
        - searchbox "Buscar encuestas" [ref=e42]
      - alert [ref=e43]:
        - generic [ref=e44]: No pudimos cargar las encuestas. Probá de nuevo en unos instantes.
        - button "Reintentar" [ref=e45] [cursor=pointer]
  - contentinfo [ref=e46]:
    - generic [ref=e47]:
      - paragraph [ref=e48]:
        - generic [ref=e49]: Encuesta.top
        - generic [ref=e50]: © 2026
      - navigation "Información legal" [ref=e51]:
        - link "Privacidad sin cuenta y por invitación" [ref=e52] [cursor=pointer]:
          - /url: /#/privacidad-encuestas
        - link "Cookies" [ref=e53] [cursor=pointer]:
          - /url: /#/cookies
        - link "Política de privacidad" [ref=e54] [cursor=pointer]:
          - /url: https://greenborn.com.ar/politica-privacidad.html
        - link "Condiciones de servicio" [ref=e55] [cursor=pointer]:
          - /url: https://greenborn.com.ar/condiciones-servicio.html
      - paragraph [ref=e56]:
        - text: Un desarrollo de
        - link "Greenborn Software" [ref=e57] [cursor=pointer]:
          - /url: https://greenborn.com.ar/
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test'
  2  | import { mockApi, encuesta } from './helpers.js'
  3  | 
  4  | test.describe('Navegación', () => {
  5  |   test('home carga y navega a la lista de encuestas', async ({ page }) => {
  6  |     await mockApi(page)
  7  |     await page.goto('/#/')
  8  |     await expect(page.getByRole('heading', { name: 'Encuestas para explorar' })).toBeVisible()
  9  |     await page.goto('/#/encuestas')
  10 |     await expect(page.getByRole('heading', { name: 'Encuestas', exact: true })).toBeVisible()
  11 |     await expect(page.getByText('Encuesta de prueba')).toBeVisible()
  12 |   })
  13 | 
  14 |   test('ruta inexistente redirige a la home', async ({ page }) => {
  15 |     await mockApi(page)
  16 |     await page.goto('/#/no-existe-esta-ruta')
  17 |     await expect(page).toHaveURL(/#\/$/)
  18 |   })
  19 | })
  20 | 
  21 | test.describe('Votar', () => {
  22 |   test('abre el modal de votar y se cierra con Cancelar', async ({ page }) => {
  23 |     await mockApi(page)
  24 |     await page.goto('/#/encuestas')
> 25 |     await page.getByRole('button', { name: 'Votar' }).first().click()
     |                                                               ^ Error: locator.click: Test timeout of 30000ms exceeded.
  26 |     await expect(page.getByText('Elegí tu opción')).toBeVisible()
  27 |     await page.getByRole('button', { name: 'Cancelar' }).click()
  28 |     await expect(page.getByText('Elegí tu opción')).toBeHidden()
  29 |   })
  30 | 
  31 |   test('confirmar voto envía el POST y muestra el agradecimiento', async ({ page }) => {
  32 |     const calls = await mockApi(page)
  33 |     await page.goto('/#/encuestas/1')
  34 |     await page.getByRole('button', { name: 'Votar', exact: true }).click()
  35 |     await page.getByText('Opción Uno').click()
  36 |     await page.getByRole('button', { name: 'Votar', exact: true }).last().click()
  37 |     await expect(page.getByText('Vas a votar por esta opción:')).toBeVisible()
  38 |     await page.getByRole('button', { name: 'Confirmar voto' }).click()
  39 |     await expect(page.getByText('¡Gracias por votar!')).toBeVisible()
  40 |     expect(calls).toContain('POST /encuestas/1/votar')
  41 |   })
  42 | 
  43 |   test('cancelar la confirmación no envía el voto', async ({ page }) => {
  44 |     const calls = await mockApi(page)
  45 |     await page.goto('/#/encuestas/1')
  46 |     await page.getByRole('button', { name: 'Votar', exact: true }).click()
  47 |     await page.getByText('Opción Dos').click()
  48 |     await page.getByRole('button', { name: 'Votar', exact: true }).last().click()
  49 |     await page.getByRole('button', { name: 'Cancelar' }).click()
  50 |     await expect(page.getByText('Vas a votar por esta opción:')).toBeHidden()
  51 |     expect(calls).not.toContain('POST /encuestas/1/votar')
  52 |   })
  53 | 
  54 |   test('cerrar "Confirmá tu voto" con Escape cancela el voto pendiente sin votar', async ({ page }) => {
  55 |     const calls = await mockApi(page, { enc: encuesta({ modo: 'google' }) })
  56 |     // Sesión simulada y voto pendiente guardado antes del login
  57 |     await page.addInitScript(() => {
  58 |       localStorage.setItem('app_encuestas_bearer_token', 'token-falso')
  59 |       localStorage.setItem('app_encuestas_user', JSON.stringify({ id: 1 }))
  60 |       localStorage.setItem('encuestas_top_voto_pendiente', JSON.stringify({ id_encuesta: 1, id_opcion: 10 }))
  61 |       localStorage.setItem('encuestas_top_return_id', '1')
  62 |     })
  63 |     await page.goto('/#/encuestas/1')
  64 |     await expect(page.getByText('Vas a votar por esta opción:')).toBeVisible()
  65 |     await page.keyboard.press('Escape')
  66 |     await expect(page.getByText('Vas a votar por esta opción:')).toBeHidden()
  67 |     expect(await page.evaluate(() => localStorage.getItem('encuestas_top_voto_pendiente'))).toBeNull()
  68 |     expect(calls).not.toContain('POST /encuestas/1/votar')
  69 |   })
  70 | })
  71 | 
  72 | test.describe('Compartir y eliminar', () => {
  73 |   test('el modal de compartir se abre y se cierra', async ({ page }) => {
  74 |     await mockApi(page)
  75 |     await page.goto('/#/encuestas/1')
  76 |     await page.getByRole('button', { name: 'Compartir' }).click()
  77 |     await expect(page.getByRole('dialog')).toBeVisible()
  78 |     await page.keyboard.press('Escape')
  79 |     await expect(page.getByRole('dialog')).toBeHidden()
  80 |   })
  81 | 
  82 |   test('cancelar la eliminación no llama a DELETE', async ({ page }) => {
  83 |     const calls = await mockApi(page, { enc: encuesta({ es_propietario: true }) })
  84 |     await page.goto('/#/encuestas/1')
  85 |     await page.getByRole('button', { name: 'Eliminar encuesta' }).click()
  86 |     await expect(page.getByText('No se puede deshacer')).toBeVisible()
  87 |     await page.getByRole('button', { name: /cancelar/i }).click()
  88 |     await expect(page.getByText('No se puede deshacer')).toBeHidden()
  89 |     expect(calls.filter(c => c.startsWith('DELETE'))).toEqual([])
  90 |   })
  91 | })
  92 | 
```