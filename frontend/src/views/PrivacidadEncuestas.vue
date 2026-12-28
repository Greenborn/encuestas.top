<script setup>
import { CORREO_DENUNCIAS } from '@/utils/contacto'
</script>

<template>
  <div class="priv">
    <div class="container priv-wrap">
      <h1>Privacidad en encuestas sin cuenta, por invitación e imágenes</h1>
      <p class="priv-lead">
        Esta página explica qué guardamos cuando creás o votás una encuesta sin cuenta de Google o por invitación, y
        las reglas sobre las <router-link :to="{ hash: '#p-imagenes' }">imágenes de portada</router-link> de las
        encuestas creadas con Google. Completa la
        <a href="/politica-privacidad.html">política de privacidad</a> del sitio, que vale para todas las encuestas.
      </p>

      <section aria-labelledby="p-moderacion">
        <h2 id="p-moderacion">Revisión para moderar</h2>
        <p>
          El equipo de Greenborn puede revisar las encuestas para moderar el uso indebido. Esto vale para todas, incluidas
          las privadas, las de invitación y las creadas con Google: podemos ver el título, la descripción, las opciones y
          la cantidad de votos, también después de que se modifiquen o eliminen, y retirar las que correspondan.
        </p>
      </section>

      <section aria-labelledby="p-imagenes">
        <h2 id="p-imagenes">Imágenes de portada</h2>
        <p>
          Quien crea una encuesta con su cuenta de Google puede agregarle una imagen de portada. Usamos esa imagen solo
          con propósitos ilustrativos de la encuesta: se muestra en sus tarjetas y vistas, en la imagen de
          resultados que se puede descargar y como vista previa al compartir su enlace en redes sociales.
        </p>

        <h3>Si subís una imagen</h3>
        <p>Al subirla declarás que:</p>
        <ul>
          <li>Sos su autor o tenés los derechos o el permiso necesarios para publicarla.</li>
          <li>Tenés el permiso de las personas que aparecen en ella (en el caso de menores, de quienes sean responsables).</li>
          <li>Autorizás que la copiemos, redimensionemos y mostremos para los usos descritos arriba.</li>
        </ul>
        <p>
          Sos responsable del contenido de la imagen y de las consecuencias de publicarla. Las imágenes las eligen y
          suben los usuarios: Encuesta.top y Greenborn no son sus autores, no las revisan antes de publicarlas y, hasta
          donde la ley lo permita, no asumen responsabilidad por ellas.
        </p>

        <h3>Qué no se puede subir</h3>
        <ul>
          <li>Contenido ilegal, o sobre el que no tengas derechos (por ejemplo, fotos, ilustraciones o marcas ajenas sin permiso).</li>
          <li>Contenido sexual o de desnudez, y cualquier contenido que sexualice a menores.</li>
          <li>Violencia explícita, amenazas, acoso, discriminación o incitación al odio.</li>
          <li>Fotos de personas sin su permiso, documentos o datos personales.</li>
          <li>Publicidad engañosa, suplantación de identidad o enlaces y códigos que lleven a fraudes.</li>
        </ul>
        <p>Podemos quitar una imagen, o la encuesta completa, si incumple estas reglas o recibimos un reclamo.</p>

        <h3>Quién puede verla</h3>
        <p>
          La imagen es pública para cualquiera que tenga su enlace, <strong>también si la encuesta es privada o por
          invitación</strong>. No subas imágenes que no quieras que circulen. Las redes sociales y aplicaciones de
          mensajería pueden guardar su propia copia al compartir la encuesta.
        </p>

        <h3>Conservación y borrado</h3>
        <p>
          Guardamos versiones redimensionadas (como máximo de 1920 × 1080 píxeles) y miniaturas, sin los metadatos del
          archivo, como los datos de la cámara o la ubicación. Esto no oculta lo que se ve en la imagen. El archivo
          original no se conserva una vez procesado.
        </p>
        <p>
          Podés cambiarla o quitarla desde la encuesta con la cuenta que la creó. Al cambiarla, quitarla o eliminar la
          encuesta desde el sitio, borramos sus archivos del servidor. Pueden seguir existiendo en copias de seguridad,
          en la memoria caché de navegadores (hasta 30 días) y en las copias que hayan guardado redes sociales u otras
          personas, que no controlamos. Si la retira la moderación, deja de mostrarse pero se conserva.
        </p>

        <h3>Denunciar o pedir la baja de una imagen</h3>
        <p>
          Usá el enlace «Denunciar esta encuesta» o escribí a
          <a :href="`mailto:${CORREO_DENUNCIAS}`">{{ CORREO_DENUNCIAS }}</a> indicando el número de la encuesta y el
          motivo, por ejemplo si aparecés en la imagen o tenés derechos sobre ella.
        </p>
      </section>

      <section aria-labelledby="p-que">
        <h2 id="p-que">Qué guardamos en tu navegador</h2>
        <ul>
          <li>Una cookie llamada <code>encuestas_top_anon</code>, con duración de 1 año.</li>
          <li>Una copia del mismo identificador en el almacenamiento local (localStorage), con la clave <code>encuestas_top_anon</code>.</li>
        </ul>
        <p>
          Sirven para reconocer tu navegador, contar un voto por navegador y dejarte administrar desde ahí las
          encuestas que creaste. No se piden nombre ni correo para votar o crear sin cuenta. Si creás una encuesta
          «sin cuenta» habiendo ingresado con Google, queda asociada a tu cuenta. El resto de lo que se guarda en el
          navegador está en <router-link to="/cookies">Cookies y almacenamiento</router-link>.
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
          <strong>Se registra, pero no se muestra.</strong> Cada voto se guarda junto con la dirección IP desde la que
          se emitió, para limitar abusos y votos repetidos: en las encuestas sin cuenta se admite un solo voto
          por IP (en IPv6, por el grupo de direcciones /64), salvo que quien la creó desactive ese límite. No se aplica
          a los votos con cuenta de Google ni por invitación. También queda la IP en el
          <a href="/reglamento.html#registro">registro legal</a> cuando creás, cambiás o borrás una encuesta.
        </p>
        <p>
          La IP no se muestra a otros usuarios, ni a quien creó la encuesta. En el panel de moderación solo figuran las IP bloqueadas por abuso. Solo puede
          consultarla quien administra el servidor, que también puede relacionarla con la opción votada. La IP del voto
          se conserva mientras exista el voto y se borra al eliminar la encuesta.
        </p>
      </section>

      <section aria-labelledby="p-invitacion">
        <h2 id="p-invitacion">Encuestas por invitación</h2>
        <p>
          Quien crea una encuesta por invitación genera un enlace con un código para cada persona invitada. Cada enlace
          permite un solo voto. Además:
        </p>
        <ul>
          <li>
            Quien creó la encuesta ve los enlaces y cuáles ya se usaron, pero la aplicación no le muestra qué opción se
            votó con cada uno. Si mandó un enlace a una persona, sabe si esa persona lo usó; mirando cómo cambian los
            resultados, podría deducir qué votó.
          </li>
          <li>
            Internamente, la base de datos relaciona cada voto con un derivado (hash) del código, y los códigos están
            guardados. Quien administra el servidor podría vincularlos.
          </li>
          <li>
            Si la encuesta además exige Google, la base guarda qué cuenta (identificador) usó cada invitación, para
            permitir un voto por cuenta. Eso también permite a quien administra el servidor vincular la cuenta con el
            voto.
          </li>
        </ul>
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
          <li>
            El sitio deja de reconocer tu navegador, pero tus votos conservan la dirección IP: si la encuesta admite un
            solo voto por IP, no vas a poder volver a votar desde la misma conexión.
          </li>
        </ul>
        <p>Si querés que retiremos una encuesta tuya, escribinos a <a :href="`mailto:${CORREO_DENUNCIAS}`">{{ CORREO_DENUNCIAS }}</a>.</p>
      </section>

      <section aria-labelledby="p-resultados">
        <h2 id="p-resultados">Resultados orientativos</h2>
        <p>
          Alguien puede votar más de una vez cambiando de conexión o, si la encuesta no limita los votos por IP,
          borrando sus datos, usando otro navegador, otro dispositivo o una ventana privada. Por eso los resultados de las encuestas sin cuenta son orientativos.
        </p>
      </section>

      <section aria-labelledby="p-compromiso">
        <h2 id="p-compromiso">Nuestro compromiso</h2>
        <p>
          Nos comprometemos a no divulgar datos que puedan usarse para conocer la identidad de las personas que votaron,
          salvo ante una orden judicial o un requerimiento legal válido.
        </p>
        <p>
          Aun así, conviene tener en cuenta que lograr un sistema de votación totalmente anónimo basado en internet es
          casi imposible. Por eso te pedimos que leas las secciones anteriores antes de crear o votar una encuesta.
        </p>
      </section>

      <section aria-labelledby="p-denuncia">
        <h2 id="p-denuncia">Denunciar contenido</h2>
        <p>
          Cada encuesta tiene el botón «Denunciar esta encuesta», que abre un formulario; guardamos la denuncia con la
          fecha y tu dirección IP. También podés escribir a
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
.priv h3 { font-size: 1.05rem; margin-top: 1.25rem; }
.priv-lead { color: var(--c-ink-2); }
.priv code { overflow-wrap: anywhere; }
.priv a:not(.btn) { display: inline-block; min-height: 44px; line-height: 44px; overflow-wrap: anywhere; }
.priv-back { margin-top: 2rem; }
</style>
