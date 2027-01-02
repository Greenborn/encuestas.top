<template>
  <div class="callback">
    <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
    <p v-else role="status">Verificando autenticación…</p>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ssoClient } from '../sso'

const route = useRoute()
const router = useRouter()
const error = ref('')
let temporizador = null

function volverAIngresar(motivo) {
  temporizador = setTimeout(() => router.replace({ path: '/login', query: { error: motivo } }), 3000)
}

onMounted(async () => {
  const { token, unique_id: uniqueId } = route.query
  // Antes de cualquier otra cosa: el token no debe quedar en la URL ni en el historial
  await router.replace({ path: route.path })

  if (!token || !uniqueId) {
    error.value = 'Parámetros de autenticación no recibidos.'
    volverAIngresar('missing_params')
    return
  }

  try {
    await ssoClient.handleCallback(token, uniqueId)
    router.replace(ssoClient.getAndClearRedirectUrl() || '/')
  } catch (err) {
    console.error('Error en callback SSO:', err.message)
    error.value = 'Error al autenticar. Intenta nuevamente.'
    volverAIngresar('auth_failed')
  }
})

onUnmounted(() => clearTimeout(temporizador))
</script>

<style scoped>
.callback { display: flex; justify-content: center; align-items: center; min-height: 50vh; padding: 1rem; text-align: center; }
</style>
