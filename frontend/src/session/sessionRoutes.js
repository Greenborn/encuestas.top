// Rutas de sesión para fácil importación en el router principal
import LoginRedirect from './components/LoginRedirect.vue'

export default [
  {
    path: '/login-redirect',
    name: 'LoginRedirect',
    component: LoginRedirect,
    meta: { session: true }
  },
  {
    path: '/login-redirect-datos',
    name: 'LoginRedirectDatos',
    component: LoginRedirect,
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
