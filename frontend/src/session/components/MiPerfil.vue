<template>
  <div class="perfil">
    <div class="container perfil-wrap">
      <h1>Mi perfil</h1>
      <section class="card perfil-card" aria-labelledby="perfil-sesion">
        <h2 id="perfil-sesion">Tu sesión</h2>
        <p v-if="activa" class="perfil-estado">
          <UserCheck :size="20" aria-hidden="true" />
          Ingresaste con tu cuenta de Google.
        </p>
        <p v-else class="perfil-estado">
          <UserX :size="20" aria-hidden="true" />
          No hay una sesión activa.
        </p>
        <p class="text-muted">Por privacidad, no guardamos tu nombre ni tu correo en este dispositivo.</p>
        <div class="perfil-acciones">
          <template v-if="activa">
            <router-link to="/encuestas/nueva" class="btn btn-primary">Crear encuesta</router-link>
            <router-link to="/encuestas" class="btn btn-outline-primary">Ver encuestas</router-link>
            <button type="button" class="btn btn-outline-secondary" :disabled="saliendo" @click="cerrarSesion">
              Cerrar sesión
            </button>
          </template>
          <router-link v-else to="/registro-requerido" class="btn btn-primary">Ingresar</router-link>
        </div>
      </section>
      <section v-if="activa && cargado" class="card perfil-card mt-3" aria-labelledby="perfil-apodo">
        <h2 id="perfil-apodo">Tu apodo</h2>
        <DefinirApodo :actual="apodo" @guardado="apodo = $event" />
      </section>
      <p v-if="error" class="alert alert-danger mt-3" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { UserCheck, UserX } from 'lucide-vue-next'
import { isAuthenticated, logout } from '../../session/sso'
import DefinirApodo from '../../components/DefinirApodo.vue'
import perfilService from '../../services/perfilService'
import { mensajeError } from '../../utils/errores'

const router = useRouter()
const activa = ref(isAuthenticated())
const saliendo = ref(false)
const apodo = ref('')
const cargado = ref(false)
const error = ref('')

onMounted(async () => {
  if (!activa.value) return
  try {
    apodo.value = (await perfilService.obtener()).apodo || ''
    cargado.value = true
  } catch (err) {
    error.value = mensajeError(err, 'No pudimos cargar tu apodo.')
    activa.value = isAuthenticated()
  }
})

async function cerrarSesion() {
  saliendo.value = true
  try {
    await logout()
  } finally {
    saliendo.value = false
    activa.value = isAuthenticated()
    router.push('/')
  }
}
</script>

<style scoped>
.perfil { padding: 2rem 0 4rem; }
.perfil-wrap { max-width: 640px; }
.perfil-card { padding: 1.5rem; }
.perfil-card h2 { font-size: 1.25rem; }
.perfil-estado { display: flex; align-items: center; gap: 0.5rem; font-weight: 600; }
.perfil-acciones { display: flex; flex-wrap: wrap; gap: 0.75rem; }
@media (max-width: 575.98px) { .perfil-acciones .btn { width: 100%; } }
</style>
