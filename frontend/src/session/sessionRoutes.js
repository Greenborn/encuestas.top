// Rutas de sesión para fácil importación en el router principal
import { SsoCallback } from '@greenborn/vue-greenborn-sso-front'

export default [
  {
    path: '/login-redirect',
    name: 'LoginRedirect',
    component: SsoCallback,
    meta: { session: true }
  },
  {
    path: '/login-redirect-datos',
    name: 'LoginRedirectDatos',
    component: SsoCallback,
    meta: { session: true }
  },
  {
    path: '/mi-perfil',
    name: 'MiPerfil',
    component: () => import('./components/MiPerfil.vue'),
    meta: { requiresAuth: true, session: true }
  },
  {
    path: '/registro-requerido',
    name: 'RegistroRequerido',
    component: () => import('./components/RegistroRequerido.vue'),
    meta: { session: true }
  }
];
