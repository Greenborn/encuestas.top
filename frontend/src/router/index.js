import { createRouter, createWebHashHistory } from 'vue-router'
import { sessionRoutes } from '../session';
import apiClient from '../config/axios';
import { isAuthenticated, getSSOLoginUrl, limpiarDatosPersonales } from '../session/sso';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('@/views/Home.vue'),
    meta: { title: 'Inicio' }
  },
  {
    path: '/encuestas',
    name: 'EncuestasLista',
    component: () => import('@/views/EncuestasLista.vue'),
    meta: { title: 'Encuestas públicas' }
  },
  {
    path: '/mis-encuestas',
    name: 'MisEncuestas',
    component: () => import('@/views/MisEncuestas.vue'),
    meta: { title: 'Mis encuestas' }
  },
  {
    path: '/encuestas/nueva',
    name: 'EncuestaCrear',
    component: () => import('@/views/EncuestaCrear.vue'),
    meta: { title: 'Crear encuesta' }
  },
  {
    path: '/encuestas/:id',
    name: 'EncuestaDetalle',
    component: () => import('@/views/EncuestaDetalle.vue'),
    meta: { title: 'Detalle de la encuesta' }
  },
  {
    path: '/encuestas/:id/invitaciones',
    name: 'EncuestaInvitaciones',
    component: () => import('@/views/EncuestaInvitaciones.vue'),
    meta: { title: 'Invitaciones' }
  },
  {
    path: '/encuestas/:id/resultados',
    name: 'EncuestaResultados',
    component: () => import('@/views/EncuestaDetalle.vue'),
    meta: { title: 'Resultados de la encuesta' }
  },
  {
    path: '/moderacion',
    name: 'Moderacion',
    component: () => import('@/views/Moderacion.vue'),
    meta: { title: 'Moderación', requiresAuth: true }
  },
  {
    path: '/privacidad-encuestas',
    name: 'PrivacidadEncuestas',
    component: () => import('@/views/PrivacidadEncuestas.vue'),
    meta: { title: 'Privacidad e imágenes' }
  },
  {
    path: '/cookies',
    name: 'Cookies',
    component: () => import('@/views/Cookies.vue'),
    meta: { title: 'Cookies y almacenamiento' }
  },
  {
    path: '/restringida',
    name: 'Restringida',
  component: () => import('@/session/components/RegistroRequerido.vue'),
    meta: { title: 'Área restringida' }
  },
  // Rutas de sesión del módulo
  ...sessionRoutes,
  {
    path: '/login',
    name: 'Login',
    beforeEnter: (to) => {
      // Si el ingreso falló, se muestra el error en vez de reenviar solo a Google
      if (to.query.error) return { path: '/registro-requerido', query: { error: to.query.error } };
      // Redirigir directamente al SSO de Google
      window.location.href = getSSOLoginUrl();
    }
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  // Enlaces a una sección (p. ej. las reglas de imágenes); sin ancla no cambia nada
  scrollBehavior: (to) => (to.hash ? { el: to.hash, top: 80 } : undefined)
})

// Guard global para rutas protegidas
router.beforeEach((to, from, next) => {
  // Actualizar título de la página
  document.title = to.meta.title ? `${to.meta.title} · Encuesta.top` : 'Encuesta.top';
  // Verificar autenticación para rutas protegidas
  if (to.meta.requiresAuth && !isAuthenticated()) {
    // Guardar la URL de destino para redirigir después del login
    localStorage.setItem('encuestas_top_return_url', to.fullPath);
    // Redirigir a página de registro requerido
    next('/registro-requerido');
  } else {
    next();
  }
});

// El callback SSO guarda el token sin emitir evento: al terminar cada navegación
// se avisa a la UI (NavBar) para que refresque el estado de sesión.
router.afterEach((to, from) => {
  // Ingreso recién completado: se avisa al backend. Si falla, no afecta al usuario.
  // (to.name !== from.name: el callback primero quita el token de la URL sin cambiar de ruta)
  if (['LoginRedirect', 'LoginRedirectDatos'].includes(from.name) && to.name !== from.name && !to.query.error && isAuthenticated()) {
    apiClient.post('/usuarios/sesion').catch(() => {});
  }
  // Por si quedó guardado un usuario con email/name
  limpiarDatosPersonales();
  window.dispatchEvent(new Event('app_encuestas_login'));
});

export default router
