import { createRouter, createWebHashHistory } from 'vue-router'
import { sessionRoutes } from '../session';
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
    meta: { title: 'Encuestas Públicas' }
  },
  {
    path: '/encuestas/nueva',
    name: 'EncuestaCrear',
    component: () => import('@/views/EncuestaCrear.vue'),
    meta: { title: 'Crear Encuesta', requiresAuth: true }
  },
  {
    path: '/encuestas/:id',
    name: 'EncuestaDetalle',
    component: () => import('@/views/EncuestaDetalle.vue'),
    meta: { title: 'Detalle de Encuesta' }
  },
  {
    path: '/encuestas/:id/resultados',
    name: 'EncuestaResultados',
    component: () => import('@/views/EncuestaDetalle.vue'),
    meta: { title: 'Resultados de Encuesta' }
  },
  {
    path: '/restringida',
    name: 'Restringida',
  component: () => import('@/session/components/RegistroRequerido.vue'),
    meta: { title: 'Área Restringida' }
  },
  // Rutas de sesión del módulo
  ...sessionRoutes,
  {
    path: '/login',
    name: 'Login',
    beforeEnter: () => {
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
  routes
})

// Guard global para rutas protegidas
router.beforeEach((to, from, next) => {
  // Actualizar título de la página
  document.title = to.meta.title ? `${to.meta.title} - Encuestas.top` : 'Encuestas.top';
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
router.afterEach(() => {
  // El SsoCallback del paquete guarda el usuario con email/name: se limpia aquí
  limpiarDatosPersonales();
  window.dispatchEvent(new Event('app_encuestas_login'));
});

export default router
