<script setup>
// Inventario de lo que se guarda en el navegador. Si cambia el código que escribe
// alguna clave o cookie (o su duración), actualizar esta lista.
const elementos = [
  {
    nombre: 'encuestas_top_anon',
    tipo: 'Cookie propia (de la API)',
    finalidad: 'Reconocer tu navegador en encuestas sin cuenta: un voto por navegador y administrar las encuestas que creaste. Se crea al usar esas funciones.',
    duracion: '1 año desde que se crea. Si la borrás pero queda la copia local, se vuelve a crear por 1 año.'
  },
  {
    nombre: 'encuestas_top_inv_<número>',
    tipo: 'Cookie propia (de la API)',
    finalidad: 'Recordar con qué invitación votaste, para que puedas volver a ver la encuesta y sus resultados sin el enlace. Se crea al votar con una invitación.',
    duracion: '1 año desde que se crea.'
  },
  {
    nombre: 'encuestas_top_anon',
    tipo: 'localStorage',
    finalidad: 'Copia del identificador anterior, por si la cookie no está disponible.',
    duracion: 'Sin vencimiento: queda hasta que borres los datos del sitio.'
  },
  {
    nombre: 'app_encuestas_unique_id',
    tipo: 'localStorage',
    finalidad: 'Identificador de este navegador para el ingreso con Google. Se crea al abrir el sitio, aunque no ingreses, y se envía en los pedidos a la API. Queda anotado en el registro legal cuando publicás, cambiás, borrás, denunciás o moderás algo.',
    duracion: 'Sin vencimiento. Se borra al cerrar sesión o si la sesión deja de ser válida, y después se genera uno nuevo.'
  },
  {
    nombre: 'app_encuestas_bearer_token',
    tipo: 'localStorage',
    finalidad: 'Mantener tu sesión iniciada.',
    duracion: 'Hasta que cierres sesión o la API la rechace. No tiene vencimiento propio en el navegador.'
  },
  {
    nombre: 'app_encuestas_session_origin',
    tipo: 'localStorage',
    finalidad: 'Recordar que la sesión se inició con el servicio de ingreso.',
    duracion: 'Hasta que cierres sesión o la API rechace la sesión.'
  },
  {
    nombre: 'app_encuestas_user',
    tipo: 'localStorage',
    finalidad: 'Datos de tu cuenta que devuelve el servicio de ingreso (por ejemplo, identificador y foto de perfil). El sitio elimina el nombre y el correo.',
    duracion: 'Hasta que cierres sesión o la API rechace la sesión.'
  },
  {
    nombre: 'encuestas_top_return_url',
    tipo: 'localStorage',
    finalidad: 'Volver a la página en la que estabas después de ingresar.',
    duracion: 'Se borra al completar el ingreso o al cerrar sesión. Si no completás el ingreso, queda guardada.'
  },
  {
    nombre: 'encuestas_top_voto_pendiente',
    tipo: 'localStorage',
    finalidad: 'Recordar la opción que elegiste antes de ingresar, para que puedas confirmar el voto.',
    duracion: 'Se borra al registrar o descartar el voto. Si no completás esos pasos, queda guardada.'
  },
  {
    nombre: 'encuestas_top_return_id',
    tipo: 'localStorage',
    finalidad: 'Saber a qué encuesta corresponde el voto pendiente.',
    duracion: 'Se borra al resolver el voto pendiente después de ingresar. En otros casos, queda guardada.'
  },
  {
    nombre: 'encuestas_top_borrador',
    tipo: 'sessionStorage',
    finalidad: 'No perder la encuesta que estabas escribiendo mientras ingresás con Google.',
    duracion: 'Se borra al volver al formulario; como máximo, dura hasta que cierres la pestaña.'
  },
  {
    nombre: 'encuestas_top_aviso_cookies',
    tipo: 'localStorage',
    finalidad: 'Recordar que ya cerraste el aviso de cookies.',
    duracion: 'Sin vencimiento: queda hasta que borres los datos del sitio.'
  },
  {
    nombre: 'Archivos de la aplicación',
    tipo: 'Cache Storage (service worker)',
    finalidad: 'Guardar una copia de los archivos del sitio para que cargue más rápido y funcione como aplicación.',
    duracion: 'Se reemplaza al actualizarse el sitio; queda hasta que borres los datos del sitio.'
  }
]
</script>

<template>
  <div class="cook">
    <div class="container cook-wrap">
      <h1>Cookies y almacenamiento en tu navegador</h1>
      <p class="cook-lead">
        Esto es lo que el sitio guarda en tu navegador. Se usa para que funcionen el ingreso, la votación y la
        creación de encuestas. No usamos publicidad ni analítica.
      </p>

      <div class="cook-tabla" role="region" aria-labelledby="c-tabla" tabindex="0">
        <table class="table">
          <caption id="c-tabla">Cookies y datos guardados</caption>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Finalidad</th>
              <th scope="col">Duración</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in elementos" :key="`${e.tipo}-${e.nombre}`">
              <th scope="row"><code>{{ e.nombre }}</code><span class="cook-tipo">{{ e.tipo }}</span></th>
              <td data-label="Finalidad">{{ e.finalidad }}</td>
              <td data-label="Duración">{{ e.duracion }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section aria-labelledby="c-terceros">
        <h2 id="c-terceros">Otros sitios</h2>
        <p>
          Las tipografías se sirven desde este sitio. Si ingresás con Google, pasás por el servicio de ingreso de
          Greenborn (auth.greenborn.com.ar) y por Google. Si usás los botones para compartir, se abre WhatsApp, X,
          Facebook o Reddit. Esos sitios pueden guardar sus propias cookies, según sus propias políticas. Si enviás el
          formulario para reportar un elemento de la página, los datos pasan por nuestra API, que limita
          la cantidad de envíos por dirección IP, y llegan a un servidor de Greenborn (admin.api.greenborn.com.ar).
        </p>
      </section>

      <section aria-labelledby="c-borrar">
        <h2 id="c-borrar">Cómo borrarlos o bloquearlos</h2>
        <p>
          Podés hacerlo desde la configuración de tu navegador. Si los bloqueás, puede que no puedas ingresar, votar
          o crear encuestas. Antes de borrarlos, mirá
          <router-link to="/privacidad-encuestas">qué se pierde en las encuestas sin cuenta</router-link>.
        </p>
        <p>
          Más información en la
          <a href="/politica-privacidad.html" target="_blank" rel="noopener">política de privacidad</a>.
        </p>
      </section>

      <p class="cook-back"><router-link to="/" class="btn btn-outline-primary">Volver al inicio</router-link></p>
    </div>
  </div>
</template>

<style scoped>
.cook { padding: 2.5rem 0 3rem; }
.cook-wrap { max-width: 56rem; }
.cook h2 { font-size: 1.25rem; margin-top: 1.75rem; }
.cook-lead { color: var(--c-ink-2); }
.cook-tabla { overflow-x: auto; }
.cook-tabla table { min-width: 36rem; font-size: 0.9375rem; }
.cook-tabla caption { caption-side: top; font-weight: 600; color: var(--c-ink); }
.cook-tipo { display: block; font-weight: 400; color: var(--c-ink-2); font-size: 0.8125rem; }
.cook-back { margin-top: 2rem; }
/* En móvil cada fila se apila como ficha, sin desplazamiento horizontal */
@media (max-width: 575.98px) {
  .cook-tabla table { display: block; min-width: 0; }
  .cook-tabla caption, .cook-tabla tbody, .cook-tabla tr, .cook-tabla th, .cook-tabla td { display: block; }
  .cook-tabla thead { display: none; }
  .cook-tabla tr { padding: 0.75rem 0; border-bottom: 1px solid var(--c-border); }
  .cook-tabla th, .cook-tabla td { padding: 0.25rem 0; border: 0; background: transparent; overflow-wrap: anywhere; }
  .cook-tabla td::before { content: attr(data-label); display: block; font-weight: 600; }
}
</style>
