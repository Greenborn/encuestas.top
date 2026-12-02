<template>
  <div class="redir">
    <div class="container redir-wrap" role="status" aria-live="polite">
      <h1>Ingresando</h1>
      <p v-if="loading">Estamos confirmando tu cuenta. Un momento, por favor.</p>
      <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
      <p v-if="success">Listo, ya ingresaste. Te llevamos de vuelta.</p>
    </div>
  </div>
</template>

<script setup>
import sessionModule from '../../session/sessionModule';
import { ref } from 'vue';
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const loading = ref(true);
const error = ref('');
const success = ref(false);

const route = useRoute();
const router = useRouter();

onMounted(async () => {
  const token = route.query.token;
  const uniqueId = route.query.unique_id;
  if (!token || !uniqueId) {
    error.value = 'Faltan datos en la dirección. Volvé a intentar el ingreso.';
    loading.value = false;
    return;
  }
  const sessionUrl = sessionModule.getSSOUrl() + '/auth/login';
  try {
    const response = await fetch(sessionUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    const result = await response.json();
    if (result.success) {
      // Guardar solo datos mínimos del usuario, sin email ni name
      const minimalUser = { ...result.data.user };
      delete minimalUser.email;
      delete minimalUser.name;
      sessionModule.saveSession({
        bearer_token: result.data.bearer_token,
        expires_at: result.data.expires_at,
        user: minimalUser
      });
      success.value = true;
      // Redirección priorizando encuestas_top_return_url
      let redirectUrl = localStorage.getItem('encuestas_top_return_url');
      if (!redirectUrl || !redirectUrl.startsWith('/')) {
        redirectUrl = localStorage.getItem('app_mascota_url_login_redirect');
      }
      if (redirectUrl && redirectUrl.startsWith('/')) {
        localStorage.removeItem('encuestas_top_return_url');
        router.replace(redirectUrl);
      } else {
        router.replace('/');
      }
    } else {
      error.value = 'No pudimos confirmar tu cuenta. Probá de nuevo más tarde.';
    }
  } catch (e) {
    console.error(e)
    error.value = 'No pudimos conectarnos con el servicio de ingreso. Probá de nuevo en un rato.';
  }
  loading.value = false;
});
</script>

<style scoped>
.redir { padding: 4rem 0; }
.redir-wrap { max-width: 520px; text-align: center; }
</style>
