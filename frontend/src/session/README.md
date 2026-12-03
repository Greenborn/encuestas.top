# Módulo de sesión

Sesión SSO sobre `@greenborn/vue-greenborn-sso-front` e identidad para encuestas sin cuenta.

```
src/session/
  sso.js              # Configuración y cliente SSO; quita email y name de lo guardado
  anonimo.js          # Token de identidad sin cuenta
  sessionRoutes.js    # /login-redirect (SsoCallback del paquete), /mi-perfil, /registro-requerido
  components/
    MiPerfil.vue
    RegistroRequerido.vue
  index.js
```

- Las claves de `localStorage` usan el prefijo `app_encuestas_`.
- El token se agrega a los pedidos en `src/config/axios.js`; ante un 401 se borra la sesión.
- Las rutas con `meta.requiresAuth` se protegen en `src/router/index.js`.
