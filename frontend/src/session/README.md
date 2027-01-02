# Módulo de sesión

Sesión SSO sobre `@greenborn/vue-greenborn-sso-front` e identidad para encuestas sin cuenta.

```
src/session/
  sso.js              # Configuración y cliente SSO; canjea el token temporal y quita email y name de lo guardado
  anonimo.js          # Token de identidad sin cuenta
  sessionRoutes.js    # /login-redirect, /mi-perfil, /registro-requerido
  components/
    LoginRedirect.vue # Retorno del SSO: saca el token del historial antes de canjearlo
    MiPerfil.vue
    RegistroRequerido.vue
  index.js
```

- Las claves de `localStorage` usan el prefijo `app_encuestas_`.
- El token se agrega a los pedidos en `src/config/axios.js`; ante un 401 se borra la sesión.
- Las rutas con `meta.requiresAuth` se protegen en `src/router/index.js`.

## Datos personales

El SSO define qué datos entrega según la URL de retorno del login (tabla `allowed_apps`):

| URL de retorno | `privacy` | Uso |
|---|---|---|
| `<origen>/#/login-redirect` | `id_only` | Ingreso normal |
| `<origen>/#/login-redirect-datos` | `all_info` | Solo moderadores designados por correo (`Moderacion.vue`) |

No se pide el nombre real: para publicar, cada persona elige un apodo (`DefinirApodo.vue`, también en Mi perfil).

La segunda es otra app, con su propio `app_id`, que también necesita su entrada en `oauth_credentials.json`
del SSO (puede repetir las credenciales de Google de la primera).
