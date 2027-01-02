require('dotenv').config();
const app = require('./src/app');
const { validarConfiguracion } = require('./src/auth/anonimo');
const { avisarConfiguracionSso } = require('./src/auth/sso');
const { programarLimpieza } = require('./src/utils/subidas');

const PORT = process.env.PORT || 3000;

// Función para iniciar el servidor
const startServer = async () => {
  try {
    // ANON_SECRET obligatorio (mínimo 32 caracteres): sin él no se firman identidades anónimas
    validarConfiguracion();
    avisarConfiguracionSso();
    // Borra las subidas parciales abandonadas, ahora y periódicamente
    programarLimpieza();

    // Verificar conexión a la base de datos
    const db = require('./src/database/connection');
    await db.raw('SELECT 1');
    console.log('✅ Conexión a la base de datos establecida correctamente');

    // ERRORES AL SGI: captura de errores no controlados y de console.error.
    // El manejador global de app.js ya responde los 500 y los registra con console.error (cubierto aquí).
    // salir_en_excepcion: false porque el manejo de uncaughtException de este archivo ya termina el proceso.
    const eventosSgi = require('./src/utils/eventosSgi');
    eventosSgi.capturarErroresGlobales({ salir_en_excepcion: false });
    eventosSgi.capturarConsoleError();

    // Iniciar el servidor
    const server = app.listen(PORT, () => {
      console.log(`🚀 Servidor iniciado en puerto ${PORT}`);
      console.log(`📍 URL: http://localhost:${PORT}`);
      console.log(`🏥 Health check: http://localhost:${PORT}/health`);
      console.log(`📊 API Base: http://localhost:${PORT}/api`);
      console.log(`🌍 Entorno: ${process.env.NODE_ENV || 'development'}`);
      // Aviso al SGI en segundo plano: no retrasa ni hace fallar el arranque
      eventosSgi.servicioIniciado(PORT, require('./package.json').version);
    });

    // Manejo de cierre graceful
    const gracefulShutdown = (signal) => {
      console.log(`\n📴 Recibida señal ${signal}. Cerrando servidor...`);
      
      server.close(async () => {
        console.log('🔌 Servidor HTTP cerrado');
        
        try {
          // Cerrar conexión a la base de datos
          await db.destroy();
          console.log('🗄️ Conexión a la base de datos cerrada');
        } catch (error) {
          console.error('❌ Error al cerrar la base de datos:', error);
        }
        
        console.log('✅ Aplicación cerrada correctamente');
        process.exit(0);
      });

      // Forzar cierre después de 10 segundos
      setTimeout(() => {
        console.error('⚠️ Forzando cierre de la aplicación');
        process.exit(1);
      }, 10000);
    };

    // Escuchar señales de cierre
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Manejo de errores no capturados
    process.on('unhandledRejection', (reason, promise) => {
      console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
    });

    process.on('uncaughtException', (error) => {
      console.error('❌ Uncaught Exception:', error);
      process.exit(1);
    });

  } catch (error) {
    console.error('❌ Error al iniciar el servidor:', error);
    process.exit(1);
  }
};

// Iniciar el servidor
startServer();