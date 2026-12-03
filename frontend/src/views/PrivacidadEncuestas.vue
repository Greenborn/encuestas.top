<script setup>
import { CORREO_DENUNCIAS } from '@/utils/contacto'
</script>

<template>
  <div class="priv">
    <div class="container priv-wrap">
      <h1>Privacidad en encuestas sin cuenta</h1>
      <p class="priv-lead">
        Esta página explica qué guardamos cuando creás o votás una encuesta sin cuenta de Google. No reemplaza a la
        política de privacidad del sitio, que sigue vigente para las encuestas con Google.
      </p>

      <section aria-labelledby="p-que">
        <h2 id="p-que">Qué guardamos en tu navegador</h2>
        <ul>
          <li>Una cookie llamada <code>encuestas_top_anon</code>, con duración de 1 año.</li>
          <li>Una copia del mismo identificador en el almacenamiento local (localStorage), con la clave <code>encuestas_top_anon</code>.</li>
        </ul>
        <p>
          Sirven para reconocer tu navegador, contar un voto por navegador y dejarte administrar desde ahí las
          encuestas que creaste. No se piden nombre ni correo en las encuestas sin cuenta.
        </p>
      </section>

      <section aria-labelledby="p-enlace">
        <h2 id="p-enlace">Qué se guarda en el servidor</h2>
        <p>
          El mismo identificador enlaza, dentro de la base, todos los votos y encuestas hechos desde ese navegador.
          Ese enlace es interno y no se publica. El servidor guarda una versión derivada del identificador, no el
          identificador en sí.
        </p>
      </section>

      <section aria-labelledby="p-ip">
        <h2 id="p-ip">Qué pasa con la dirección IP</h2>
        <p>
          La dirección IP se usa en la memoria del servidor para limitar abusos (por ejemplo, demasiados votos o
          identidades desde la misma red). No se guarda junto al voto en la base de datos.
        </p>
      </section>

      <section aria-labelledby="p-borrar">
        <h2 id="p-borrar">Cómo borrar estos datos y qué se pierde</h2>
        <p>
          Borrá las cookies y los datos del sitio <strong>encuesta.top</strong> desde la configuración de tu navegador.
          Tenés que borrar las dos copias (cookie y localStorage). Al hacerlo:
        </p>
        <ul>
          <li>Perdés el control de las encuestas sin cuenta que creaste: ya no vas a poder eliminarlas desde ese navegador.</li>
          <li>Los votos ya emitidos quedan en los resultados; dejan de estar asociados a un navegador que puedas usar.</li>
          <li>Podrías volver a votar en esas encuestas, porque el sitio ya no te reconoce.</li>
        </ul>
        <p>Si querés que retiremos una encuesta tuya, escribinos a <a :href="`mailto:${CORREO_DENUNCIAS}`">{{ CORREO_DENUNCIAS }}</a>.</p>
      </section>

      <section aria-labelledby="p-resultados">
        <h2 id="p-resultados">Resultados orientativos</h2>
        <p>
          Alguien puede votar más de una vez borrando sus datos, usando otro navegador, otro dispositivo o una
          ventana privada. Por eso los resultados de las encuestas sin cuenta son orientativos.
        </p>
      </section>

      <section aria-labelledby="p-denuncia">
        <h2 id="p-denuncia">Denunciar contenido</h2>
        <p>
          Cada encuesta tiene un enlace para denunciarla por correo. También podés escribir a
          <a :href="`mailto:${CORREO_DENUNCIAS}`">{{ CORREO_DENUNCIAS }}</a> indicando el número de la encuesta.
        </p>
      </section>

      <p class="priv-back"><router-link to="/" class="btn btn-outline-primary">Volver al inicio</router-link></p>
    </div>
  </div>
</template>

<style scoped>
.priv { padding: 2.5rem 0 3rem; }
.priv-wrap { max-width: 46rem; }
.priv h2 { font-size: 1.25rem; margin-top: 1.75rem; }
.priv-lead { color: var(--c-ink-2); }
.priv code { overflow-wrap: anywhere; }
.priv a:not(.btn) { display: inline-block; min-height: 44px; line-height: 44px; overflow-wrap: anywhere; }
.priv-back { margin-top: 2rem; }
</style>
