import { createApp } from 'vue'
import App from './App.vue'
import router from './router'

// Importar Bootstrap CSS y JS
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap/dist/js/bootstrap.bundle.min.js'

// Importar estilos personalizados
import './assets/styles/main.css'

// Inicializar unique_id al cargar la aplicación
import sessionModule, { getUniqueId } from './session/sessionModule'
getUniqueId()

// Errores del SSO que indican que la sesión ya no existe o venció (401)
const ERRORES_SESION_INVALIDA = ['SESSION_NOT_FOUND', 'SESSION_EXPIRED'];

// Determina si la respuesta del SSO implica cerrar la sesión local.
// Un 429 (límite de peticiones) no entra aquí, así que la sesión se mantiene.
function debeCerrarSesion(resultado) {
	if (resultado?.data?.valid === false) return true;
	return ERRORES_SESION_INVALIDA.includes(resultado?.error);
}

// Función para chequear validez de sesión al iniciar la app
async function chequearSesionAlIniciar() {
	const { isAuthenticated, verificarSesion, logout } = sessionModule;
	if (isAuthenticated()) {
		const resultado = await verificarSesion();
		// Si la sesión es inválida según el SSO, cerrar sesión
		if (debeCerrarSesion(resultado)) {
			await logout();
		}
	}
}

// Configurar la URL del SSO desde .env

sessionModule.setConfig({
	ssoUrl: import.meta.env.VITE_URL_SSO_SERVICE,
	appBaseUrl: import.meta.env.VITE_APP_BASE,
    storagePrefix: 'app_encuestas_',
});

// Ejecutar chequeo de sesión después de configurar
chequearSesionAlIniciar();

// Verificación periódica de sesión cada 5 minutos
setInterval(async () => {
	const { isAuthenticated, verificarSesion, logout } = sessionModule;
	if (isAuthenticated()) {
		const resultado = await verificarSesion();
		if (debeCerrarSesion(resultado)) {
			await logout();
		}
	}
}, 300 * 1000); // 300 segundos = 5 minutos

const app = createApp(App)

app.use(router)
app.mount('#app')
