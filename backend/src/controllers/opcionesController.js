const db = require('../database/connection');
const porcentaje = require('../utils/porcentaje');
const VotosController = require('./votosController');
const { body, validationResult } = require('express-validator');
const { autorizarEscritura } = require('../auth/propiedad');
const { puedeVerResultados } = require('../auth/privacidad');
const eventosSgi = require('../utils/eventosSgi');

class OpcionesController {

  /**
   * Agregar opción a encuesta (solo propietario)
   * POST /api/encuestas/:id/opciones
   */
  static async agregarOpcion(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Datos de entrada inválidos',
          errors: errors.array()
        });
      }

      const { id } = req.params;
      const { texto_opcion, color = '#007bff' } = req.body;

      // Verificar que la encuesta existe y pertenece a quien escribe (cuenta o identidad anónima)
      const encuesta = await db('encuesta').where({ id_encuesta: id }).first();

      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada o no tienes permisos para modificarla',
          error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED'
        });
      }

      if (!autorizarEscritura(req, res, encuesta, 'Encuesta no encontrada o no tienes permisos para modificarla')) return;

      // Verificar que la encuesta no haya finalizado
      if (encuesta.fecha_finalizacion && new Date(encuesta.fecha_finalizacion) <= new Date()) {
        return res.status(400).json({
          success: false,
          message: 'No se pueden agregar opciones a una encuesta finalizada',
          error: 'POLL_FINISHED'
        });
      }

      // Verificar límite de opciones (máximo 10)
      const opcionesExistentes = await db('opcion_encuesta')
        .where('id_encuesta', id)
        .count('* as count')
        .first();

      if (opcionesExistentes.count >= 10) {
        return res.status(400).json({
          success: false,
          message: 'Una encuesta no puede tener más de 10 opciones',
          error: 'MAX_OPTIONS_EXCEEDED'
        });
      }

      // Crear la nueva opción
      const [id_opcion] = await db('opcion_encuesta').insert({
        id_encuesta: id,
        texto_opcion,
        color
      });

      eventosSgi.encuestaModificada(id, { accion: 'opcion_agregada', despues: { id_opcion, texto_opcion, color } });
      await VotosController.actualizarResultadoPreliminar(id);

      // Obtener la opción creada
      const nuevaOpcion = await db('opcion_encuesta')
        .where('id_opcion', id_opcion)
        .first();

      res.status(201).json({
        success: true,
        message: 'Opción agregada exitosamente',
        data: {
          ...nuevaOpcion,
          votos: 0
        }
      });

    } catch (error) {
      console.error('Error al agregar opción:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Listar opciones de una encuesta
   * GET /api/encuestas/:id/opciones
   */
  static async listarOpciones(req, res) {
    try {
      const { id } = req.params;

      // Verificar que la encuesta existe
      const encuesta = await db('encuesta')
        .where('id_encuesta', id)
        .first();

      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada',
          error: 'POLL_NOT_FOUND'
        });
      }

      // Obtener opciones con conteo de votos
      const opciones = await db('opcion_encuesta')
        .select(
          'opcion_encuesta.*',
          db.raw('COUNT(voto_encuesta.id) as votos')
        )
        .leftJoin('voto_encuesta', 'opcion_encuesta.id_opcion', 'voto_encuesta.id_opcion')
        .where('opcion_encuesta.id_encuesta', id)
        .groupBy('opcion_encuesta.id_opcion')
        .orderBy('opcion_encuesta.id_opcion');

      // Calcular porcentajes
      const totalVotos = opciones.reduce((sum, opcion) => sum + parseInt(opcion.votos), 0);
      
      const opcionesConPorcentaje = opciones.map(opcion => ({
        ...opcion,
        votos: parseInt(opcion.votos),
        porcentaje: porcentaje(opcion.votos, totalVotos)
      }));

      // Las opciones hacen falta para votar; las cifras de una privada, no
      const visible = await puedeVerResultados(req, encuesta);

      res.json({
        success: true,
        data: {
          opciones: visible ? opcionesConPorcentaje : opciones.map(({ votos, ...opcion }) => opcion),
          total_votos: visible ? totalVotos : null
        }
      });

    } catch (error) {
      console.error('Error al listar opciones:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Eliminar opción de encuesta (solo propietario)
   * DELETE /api/encuestas/:id/opciones/:opcionId
   */
  static async eliminarOpcion(req, res) {
    try {
      const { id, opcionId } = req.params;

      // Verificar que la encuesta existe y pertenece a quien escribe (cuenta o identidad anónima)
      const encuesta = await db('encuesta').where({ id_encuesta: id }).first();

      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada o no tienes permisos para modificarla',
          error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED'
        });
      }

      if (!autorizarEscritura(req, res, encuesta, 'Encuesta no encontrada o no tienes permisos para modificarla')) return;

      // Comprobaciones y borrado de forma atómica: mismo bloqueo de la fila de la encuesta que al votar,
      // así no puede entrar un voto entre la revisión y el borrado (que lo arrastraría por CASCADE).
      let eliminada;
      const rechazo = await db.transaction(async (trx) => {
        const bloqueada = await trx('encuesta').where('id_encuesta', id).forUpdate().first();
        if (!bloqueada) return [404, 'POLL_NOT_FOUND_OR_UNAUTHORIZED', 'Encuesta no encontrada o no tienes permisos para modificarla'];

        // Verificar que la opción existe y pertenece a la encuesta
        const opcion = await trx('opcion_encuesta').where({ id_opcion: opcionId, id_encuesta: id }).first();
        if (!opcion) return [404, 'OPTION_NOT_FOUND', 'Opción no encontrada'];

        // Verificar que quedarán al menos 2 opciones después de eliminar
        const totalOpciones = await trx('opcion_encuesta').where('id_encuesta', id).count('* as count').first();
        if (totalOpciones.count <= 2) return [400, 'MIN_OPTIONS_REQUIRED', 'Una encuesta debe tener al menos 2 opciones'];

        // Verificar que la encuesta no haya finalizado
        if (bloqueada.fecha_finalizacion && new Date(bloqueada.fecha_finalizacion) <= new Date()) {
          return [400, 'POLL_FINISHED', 'No se pueden eliminar opciones de una encuesta finalizada'];
        }

        const voto = await trx('voto_encuesta').where('id_opcion', opcion.id_opcion).first();
        if (voto) return [400, 'OPTION_HAS_VOTES', 'No se puede eliminar una opción que ya tiene votos'];

        await trx('opcion_encuesta').where('id_opcion', opcion.id_opcion).del();
        eliminada = { id_opcion: opcion.id_opcion, texto_opcion: opcion.texto_opcion, color: opcion.color };
        return null;
      });

      if (rechazo) {
        const [status, error, message] = rechazo;
        return res.status(status).json({ success: false, message, error });
      }

      eventosSgi.encuestaModificada(id, { accion: 'opcion_eliminada', antes: eliminada });
      await VotosController.actualizarResultadoPreliminar(id);

      res.json({
        success: true,
        message: 'Opción eliminada exitosamente'
      });

    } catch (error) {
      console.error('Error al eliminar opción:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Actualizar opción de encuesta (solo propietario)
   * PUT /api/encuestas/:id/opciones/:opcionId
   */
  static async actualizarOpcion(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Datos de entrada inválidos',
          errors: errors.array()
        });
      }

      const { id, opcionId } = req.params;
      const { texto_opcion, color } = req.body;

      // Verificar que la encuesta existe y pertenece a quien escribe (cuenta o identidad anónima)
      const encuesta = await db('encuesta').where({ id_encuesta: id }).first();

      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada o no tienes permisos para modificarla',
          error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED'
        });
      }

      if (!autorizarEscritura(req, res, encuesta, 'Encuesta no encontrada o no tienes permisos para modificarla')) return;

      // Verificar que la opción existe y pertenece a la encuesta
      const opcion = await db('opcion_encuesta')
        .where({
          id_opcion: opcionId,
          id_encuesta: id
        })
        .first();

      if (!opcion) {
        return res.status(404).json({
          success: false,
          message: 'Opción no encontrada',
          error: 'OPTION_NOT_FOUND'
        });
      }

      // Verificar que la encuesta no haya finalizado
      if (encuesta.fecha_finalizacion && new Date(encuesta.fecha_finalizacion) <= new Date()) {
        return res.status(400).json({
          success: false,
          message: 'No se pueden modificar opciones de una encuesta finalizada',
          error: 'POLL_FINISHED'
        });
      }

      // Actualizar la opción
      const datosActualizacion = {};
      if (texto_opcion !== undefined) datosActualizacion.texto_opcion = texto_opcion;
      if (color !== undefined) datosActualizacion.color = color;

      // Cambiar el texto alteraría el sentido de los votos ya emitidos. Mismo bloqueo que al votar,
      // así no puede entrar un voto entre la revisión y el cambio. El color sí se puede cambiar.
      let cambio;
      const tieneVotos = await db.transaction(async (trx) => {
        await trx('encuesta').where('id_encuesta', id).forUpdate().first();
        const actual = await trx('opcion_encuesta').where('id_opcion', opcionId).first();
        if (actual && texto_opcion !== undefined && texto_opcion !== actual.texto_opcion
          && await trx('voto_encuesta').where('id_opcion', opcionId).first()) return true;
        if (Object.keys(datosActualizacion).length) {
          await trx('opcion_encuesta').where('id_opcion', opcionId).update(datosActualizacion);
          // Solo se informa si algo cambió de verdad
          if (actual && Object.entries(datosActualizacion).some(([campo, valor]) => actual[campo] !== valor)) {
            const antes = { id_opcion: actual.id_opcion, texto_opcion: actual.texto_opcion, color: actual.color };
            cambio = { accion: 'opcion_actualizada', antes, despues: { ...antes, ...datosActualizacion } };
          }
        }
        return false;
      });

      if (tieneVotos) {
        return res.status(400).json({
          success: false,
          message: 'No se puede cambiar el texto de una opción que ya tiene votos',
          error: 'OPTION_HAS_VOTES'
        });
      }

      if (cambio) eventosSgi.encuestaModificada(id, cambio);
      await VotosController.actualizarResultadoPreliminar(id);

      // Obtener la opción actualizada con conteo de votos
      const opcionActualizada = await db('opcion_encuesta')
        .select(
          'opcion_encuesta.*',
          db.raw('COUNT(voto_encuesta.id) as votos')
        )
        .leftJoin('voto_encuesta', 'opcion_encuesta.id_opcion', 'voto_encuesta.id_opcion')
        .where('opcion_encuesta.id_opcion', opcionId)
        .groupBy('opcion_encuesta.id_opcion')
        .first();

      res.json({
        success: true,
        message: 'Opción actualizada exitosamente',
        data: {
          ...opcionActualizada,
          votos: parseInt(opcionActualizada.votos)
        }
      });

    } catch (error) {
      console.error('Error al actualizar opción:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Validaciones para agregar/actualizar opción
   */
  static validarOpcion() {
    return [
      body('texto_opcion')
        .isString().withMessage('El texto de la opción debe ser texto').bail()
        .notEmpty()
        .withMessage('El texto de la opción es requerido')
        .isLength({ min: 1, max: 255 })
        .withMessage('El texto de la opción debe tener entre 1 y 255 caracteres'),
      
      body('color')
        .optional()
        .isString().withMessage('El color debe ser texto').bail()
        .matches(/^#[0-9A-F]{6}$/i)
        .withMessage('El color debe ser un código hexadecimal válido')
    ];
  }

  /**
   * Validaciones para actualizar opción (campos opcionales)
   */
  static validarActualizarOpcion() {
    return [
      body('texto_opcion')
        .optional()
        .isString().withMessage('El texto de la opción debe ser texto').bail()
        .notEmpty()
        .withMessage('El texto de la opción no puede estar vacío')
        .isLength({ min: 1, max: 255 })
        .withMessage('El texto de la opción debe tener entre 1 y 255 caracteres'),
      
      body('color')
        .optional()
        .isString().withMessage('El color debe ser texto').bail()
        .matches(/^#[0-9A-F]{6}$/i)
        .withMessage('El color debe ser un código hexadecimal válido')
    ];
  }
}

module.exports = OpcionesController;