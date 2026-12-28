# Social Links Backend

Backend para servir encuestas con metatags sociales (OpenGraph, Twitter, SEO, etc.)

## Instalación

1. Copia `.env.example` a `.env` y configura los valores.
2. Instala dependencias:
   ```bash
   npm install
   ```
3. Inicia el servidor:
   ```bash
   npm start
   ```

## Endpoints

- `GET /encuesta/:id_encuesta` - Devuelve HTML con metatags sociales para la encuesta. Con `#invitacion=CODIGO` redirige conservando el código, que nunca llega al servidor. Declara `og:image:width` y `og:image:height`; con portada los lee descargando la imagen desde `PORTADAS_BASE_URL` (el servidor debe poder alcanzarla).

## Configuración

- PORT: puerto de escucha (el ejemplo usa 3002 para no chocar con el backend, en 3000)
- Host, usuario, contraseña y nombre de la base de datos MariaDB
- SERVICE_BASE_URL: URL base pública del servicio (por ejemplo, https://social.encuesta.top). Se utiliza para construir las URLs absolutas en los metatags (og:url, twitter:url, etc.)

- REDIRECT_BASE_URL: URL del frontend a la que se redirige (por defecto https://encuesta.top)

## Requisitos
- Node.js >= 22
- MariaDB
