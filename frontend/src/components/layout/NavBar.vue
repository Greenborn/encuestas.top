<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { Menu, X, LogIn, LogOut } from 'lucide-vue-next'
import { isAuthenticated, getSessionData, getSSOLoginUrl, logout } from '../../session/sso'
import apiClient from '../../config/axios'

const router = useRouter()
const isAuth = ref(false)
const userPhoto = ref('')
const menuOpen = ref(false)
const esAdmin = ref(false)
let adminConsultado = null // token para el que ya se preguntó: la navegación dispara el evento cada vez

const actualizarAdmin = async () => {
  const token = isAuthenticated() ? getSessionData().token : null
  if (token === adminConsultado) return
  adminConsultado = token
  esAdmin.value = false
  if (!token) return
  try {
    esAdmin.value = !!(await apiClient.get('/moderacion/yo')).data.data.es_admin
  } catch {
    adminConsultado = null
  }
}

const updateAuthStatus = () => {
  isAuth.value = isAuthenticated()
  const session = getSessionData()
  // El objeto puede ser { usuario, usuario_id, token, uniqueId }
  const user = session && (session.usuario || session.user)
  userPhoto.value = user && user.profile_img_base64
    ? `data:image/jpeg;base64,${user.profile_img_base64}`
    : ''
  actualizarAdmin()
}

const closeMenu = () => { menuOpen.value = false }

const handleLogout = () => {
  logout()
  updateAuthStatus()
  closeMenu()
  router.push('/')
}

const handleLogin = () => {
  window.dispatchEvent(new Event('app_encuestas_antes_login'))
  localStorage.setItem('encuestas_top_return_url', router.currentRoute.value.fullPath)
  window.location.href = getSSOLoginUrl()
}

const handleCreateEncuesta = () => {
  router.push('/encuestas/nueva')
  closeMenu()
}

const onKeydown = (e) => { if (e.key === 'Escape') closeMenu() }

onMounted(() => {
  updateAuthStatus()
  window.addEventListener('storage', updateAuthStatus)
  window.addEventListener('app_encuestas_login', updateAuthStatus)
  window.addEventListener('app_encuestas_logout', updateAuthStatus)
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('storage', updateAuthStatus)
  window.removeEventListener('app_encuestas_login', updateAuthStatus)
  window.removeEventListener('app_encuestas_logout', updateAuthStatus)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <header class="site-header">
    <nav class="container site-nav" aria-label="Principal">
      <router-link to="/" class="brand" @click="closeMenu">
        <img src="/icon-encuesta.png" alt="" width="28" height="28" />
        <span class="brand-text">Encuesta<span class="brand-dot">.top</span></span>
      </router-link>

      <button
        class="nav-toggle"
        type="button"
        aria-controls="menu-principal"
        :aria-expanded="menuOpen"
        :aria-label="menuOpen ? 'Cerrar menú' : 'Abrir menú'"
        @click="menuOpen = !menuOpen"
      >
        <X v-if="menuOpen" :size="22" aria-hidden="true" />
        <Menu v-else :size="22" aria-hidden="true" />
      </button>

      <div id="menu-principal" class="nav-menu" :class="{ open: menuOpen }">
        <ul class="nav-list">
          <li><router-link to="/" exact-active-class="active" class="nav-item-link" @click="closeMenu">Inicio</router-link></li>
          <li><router-link to="/encuestas" active-class="active" exact-active-class="active" class="nav-item-link" @click="closeMenu">Encuestas</router-link></li>
          <li>
            <a href="#/encuestas/nueva" class="nav-item-link" :class="{ active: $route.path === '/encuestas/nueva' }" @click.prevent="handleCreateEncuesta">Crear encuesta</a>
          </li>
          <li><router-link to="/mis-encuestas" active-class="active" class="nav-item-link" @click="closeMenu">Mis encuestas</router-link></li>
          <li v-if="esAdmin"><router-link to="/moderacion" active-class="active" class="nav-item-link" @click="closeMenu">Moderación</router-link></li>
        </ul>
        <div class="nav-session">
          <button v-if="!isAuth" type="button" class="btn btn-primary" @click="handleLogin">
            <LogIn :size="18" aria-hidden="true" /> Ingresar
          </button>
          <template v-else>
            <img v-if="userPhoto" :src="userPhoto" alt="" class="nav-avatar" width="36" height="36" />
            <router-link to="/mi-perfil" class="btn btn-outline-secondary" @click="closeMenu">Mi perfil</router-link>
            <button type="button" class="btn btn-outline-secondary" @click="handleLogout">
              <LogOut :size="18" aria-hidden="true" /> Cerrar sesión
            </button>
          </template>
        </div>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 1030;
  background: var(--c-surface);
  border-bottom: 1px solid var(--c-border);
}
.site-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  min-height: 64px;
  gap: 0.5rem;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 44px;
  text-decoration: none;
}
.brand:hover { text-decoration: none; }
.brand-text { font-size: 1.3rem; font-weight: 800; color: var(--c-ink); letter-spacing: -0.02em; }
.brand-dot { color: var(--c-primary); }

.nav-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: 1px solid var(--c-border);
  border-radius: var(--radius-sm);
  background: var(--c-surface);
  color: var(--c-ink);
}
.nav-menu { display: none; flex-basis: 100%; padding: 0.5rem 0 1rem; }
.nav-menu.open { display: block; }
.nav-list { list-style: none; margin: 0 0 0.75rem; padding: 0; }
.nav-item-link {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 0.75rem;
  color: var(--c-ink-2);
  font-weight: 600;
  border-radius: var(--radius-sm);
  text-decoration: none;
}
.nav-item-link:hover { color: var(--c-ink); background: var(--c-accent-soft); text-decoration: none; }
.nav-item-link.active { color: var(--c-primary); background: var(--c-accent-soft); }
.nav-session { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
.nav-session .btn { display: inline-flex; align-items: center; gap: 0.5rem; }
.nav-avatar { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 1px solid var(--c-border); }

@media (min-width: 992px) {
  .nav-toggle { display: none; }
  .nav-menu { display: flex; flex-basis: auto; align-items: center; gap: 1.5rem; padding: 0; }
  .nav-list { display: flex; gap: 0.25rem; margin: 0; }
  .nav-item-link { padding: 0 1rem; }
}
</style>
