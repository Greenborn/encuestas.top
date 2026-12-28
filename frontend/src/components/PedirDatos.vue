<script setup>
// Se muestra al querer publicar si el SSO todavía no nos entrega el nombre de la cuenta
import { useRoute } from 'vue-router'
import { getSSOLoginUrl } from '@/session/sso'

const route = useRoute()

const compartir = () => {
  localStorage.setItem('encuestas_top_return_url', route.fullPath)
  window.location.href = getSSOLoginUrl({ conDatos: true })
}
</script>

<template>
  <div class="alert alert-info" role="status">
    <p class="mb-2">
      Para publicar necesitamos los datos de tu cuenta de Google: tu nombre, que se muestra junto a lo que publiques,
      y tu correo y foto, que no se publican. Si aceptás, vas a elegir tu cuenta otra vez.
    </p>
    <button type="button" class="btn btn-primary btn-sm" @click="compartir">Compartir mis datos</button>
  </div>
</template>
