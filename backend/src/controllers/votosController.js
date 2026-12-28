const db = require('../database/connection');
const { claveIp } = require('../middleware/anonLimiters');
const porcentaje = require('../utils/porcentaje');
const paginacion = require('../utils/paginacion');
const { body, validationResult } = require('express-validator');
const Usuario = require('../models/Usuario');
const { idsAnonimos, identidadEscritura, idUsuarioAnonimo, anonHabilitado,
  responderAnonDeshabilitado, exigirAnon } = require('../auth/anonimo');
const { esCodigoValido, idVotanteInvitacion } = require('../auth/invitacion');
const { responderFalloSesion } = require('../auth/propiedad');
const { recordarInvitacion, puedeVerResultados, responderResultadosPrivados } = require('../auth/privacidad');

const eventosSgi = require('../utils/eventosSgi');

class VotosController {

  /**
   * Middleware previo a votar: carga la encuesta y resuelve quién vota según su modo.
   * - 'google': exige cuenta (si no, 401 con el mismo formato que authSesion).
   * - 'anonima': identidad anónima aunque haya sesión (403 ANON_DISABLED / ANON_REQUIRED).
   */
  static async prepararVoto(req, res, next) {
    try {
      const encuesta = await db('encuesta').where('id_encuesta', req.params.id).first();
      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada',
          error: 'POLL_NOT_FOUND'
        });
      }
      req.encuesta = encuesta;

      if (encuesta.modo === 'anonima') {
        if (!anonHabilitado()) return responderAnonDeshabilitado(res);
        if (!exigirAnon(req, res)) return;
        // Identidad que escribe: la cookie si es válida; si no, la cabecera. Se revisan todas las válidas.
        req.votante = {
          id_usuario: idUsuarioAnonimo(identidadEscritura(req).id),
          revisar: idsAnonimos(req),
          tipo: 'anonimo'
        };
      } else if (encuesta.modo === 'invitacion') {
        // La credencial es el código del enlace; además se pide cuenta si la encuesta lo exige
        if (encuesta.requiere_google && !req.user) return responderFalloSesion(req, res);
        const codigo = req.body ? req.body.invitacion : undefined;
        const invitacion = esCodigoValido(codigo)
          ? await db('invitacion').where({ id_encuesta: encuesta.id_encuesta, codigo }).first()
          : null;
        if (!invitacion) {
          return res.status(403).json({
            success: false,
            message: 'Esta encuesta requiere un enlace de invitación válido',
            error: 'INVITATION_INVALID'
          });
        }
        const id = idVotanteInvitacion(codigo);
        req.votante = { id_usuario: id, revisar: [id], tipo: 'invitado', codigo,
          cuenta: encuesta.requiere_google ? String(req.user.id) : null };
      } else {
        if (!req.user) return responderFalloSesion(req, res);
        req.votante = { id_usuario: String(req.user.id), revisar: [String(req.user.id)], tipo: 'sso' };
      }
      next();
    } catch (error) {
      console.error('Error al preparar voto:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Votar por una opción en una encuesta
   * POST /api/encuestas/:id/votar
   */
  static async votar(req, res) {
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
      const { id_opcion } = req.body;
      const encuesta = req.encuesta;
      const votante = req.votante;

      // Verificar que la encuesta no haya finalizado
      if (encuesta.fecha_finalizacion && new Date(encuesta.fecha_finalizacion) <= new Date()) {
        return res.status(400).json({
          success: false,
          message: 'La encuesta ha finalizado',
          error: 'POLL_FINISHED'
        });
      }

      // Verificar que la opción existe y pertenece a la encuesta
      const opcion = await db('opcion_encuesta')
        .where({
          id_opcion,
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

      // Revisión de todas las identidades y alta del voto de forma atómica: se bloquea la fila de la
      // encuesta (SELECT ... FOR UPDATE), así dos pedidos con ids distintos de una misma persona
      // no pueden pasar a la vez. El índice único (id_encuesta, id_usuario) queda como respaldo.
      const trx = await db.transaction();
      let resultado;
      try {
        const bloqueada = await trx('encuesta').where('id_encuesta', id).forUpdate().first();
        if (!bloqueada) {
          resultado = 'POLL_NOT_FOUND';
        } else if (!(await trx('opcion_encuesta').where({ id_opcion, id_encuesta: id }).first())) {
          // La opción pudo borrarse entre la verificación previa y el bloqueo
          resultado = 'OPTION_NOT_FOUND';
        } else {
          const previo = await trx('voto_encuesta')
            .where('id_encuesta', id)
            .whereIn('id_usuario', votante.revisar)
            .first();
          // La fila de la encuesta está bloqueada: dos votos simultáneos desde una IP no pasan juntos.
          // Solo en encuestas sin cuenta: con Google ya vale un voto por cuenta y con invitación uno por código.
          const ip_clave = req.ip ? claveIp(req.ip) : null;
          const mismaIp = !previo && ip_clave && bloqueada.un_voto_por_ip && bloqueada.modo === 'anonima'
            && await trx('voto_encuesta').where({ id_encuesta: id, ip_clave }).first();
          if (previo) {
            resultado = 'ALREADY_VOTED';
          } else if (mismaIp) {
            resultado = 'ALREADY_VOTED_IP';
          } else {
            if (votante.tipo !== 'sso') await Usuario.crearAnonimo(votante.id_usuario, trx);
            await trx('voto_encuesta').insert({
              id_opcion,
              id_encuesta: id,
              id_usuario: votante.id_usuario,
              ip: req.ip || null,
              ip_clave
            });
            // Índice único (encuesta, usado_por): si la cuenta ya votó, ER_DUP_ENTRY revierte todo
            if (votante.cuenta) await trx('invitacion').where({ codigo: votante.codigo }).update({ usado_por: votante.cuenta });
            resultado = 'OK';
          }
        }
        await trx.commit();
      } catch (error) {
        await trx.rollback();
        if (error && error.code === 'ER_DUP_ENTRY') {
          resultado = 'ALREADY_VOTED';
        } else {
          throw error;
        }
      }

      if (resultado === 'POLL_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada',
          error: 'POLL_NOT_FOUND'
        });
      }
      if (resultado === 'OPTION_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Opción no encontrada',
          error: 'OPTION_NOT_FOUND'
        });
      }
      if (resultado === 'ALREADY_VOTED_IP') {
        return res.status(409).json({
          success: false,
          message: 'Ya se votó en esta encuesta desde tu conexión: admite un solo voto por dirección IP',
          error: 'ALREADY_VOTED_IP'
        });
      }
      if (resultado === 'ALREADY_VOTED') {
        return res.status(400).json({
          success: false,
          message: 'Ya has votado en esta encuesta',
          error: 'ALREADY_VOTED'
        });
      }

      // Sin sesión, la cookie permite volver a ver los resultados sin el enlace
      if (votante.tipo === 'invitado') recordarInvitacion(res, encuesta.id_encuesta, votante.codigo);

      // Voto guardado: lo que sigue no debe hacerlo fallar
      eventosSgi.votoRegistrado(encuesta);
      await VotosController.actualizarResultadoPreliminar(id);

      // Privada: no se publica el gráfico como imagen
      if (!encuesta.privada) try {
        // Generar gráfico actualizado y guardarlo como imagen
        const opcionesGrafico = await db('opcion_encuesta')
          .select(
            'opcion_encuesta.id_opcion',
            'opcion_encuesta.texto_opcion',
            'opcion_encuesta.color',
            db.raw('COUNT(voto_encuesta.id) as votos')
          )
          .leftJoin('voto_encuesta', 'opcion_encuesta.id_opcion', 'voto_encuesta.id_opcion')
          .where('opcion_encuesta.id_encuesta', id)
          .groupBy('opcion_encuesta.id_opcion');

        const { generarGraficoResultados } = require('../utils/graficos');
        const fs = require('fs');
        const path = require('path');
        const buffer = await generarGraficoResultados({ opciones: opcionesGrafico, tipo: 'pie', width: 600, height: 400 });
        const outputDir = path.join(__dirname, '../../public/graficos');
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
        const outputPath = path.join(outputDir, `grafico_encuesta_${id}.png`);
        fs.writeFileSync(outputPath, buffer);
      } catch (errorGrafico) {
        console.error('Error al generar el gráfico de la encuesta (el voto ya fue registrado):', errorGrafico.message);
      }

      // Obtener información actualizada de la opción votada
      const opcionActualizada = await db('opcion_encuesta')
        .select(
          'opcion_encuesta.*',
          db.raw('COUNT(voto_encuesta.id) as votos')
        )
        .leftJoin('voto_encuesta', 'opcion_encuesta.id_opcion', 'voto_encuesta.id_opcion')
        .where('opcion_encuesta.id_opcion', id_opcion)
        .groupBy('opcion_encuesta.id_opcion')
        .first();

      res.status(201).json({
        success: true,
        message: 'Voto registrado exitosamente',
        data: {
          voto: {
            id_opcion,
            id_encuesta: id,
            fecha_creacion: new Date()
          },
          opcion_votada: {
            ...opcionActualizada,
            votos: parseInt(opcionActualizada.votos)
          }
        }
      });

    } catch (error) {
      console.error('Error al registrar voto:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Obtener resultados de la encuesta
   * GET /api/encuestas/:id/resultados
   */
  static async obtenerResultados(req, res) {
    try {
      const { id } = req.params;

      // Verificar que la encuesta existe
      const encuesta = await db('encuesta')
        .select('encuesta.*')
        .where('encuesta.id_encuesta', id)
        .first();

      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada',
          error: 'POLL_NOT_FOUND'
        });
      }

      if (!(await puedeVerResultados(req, encuesta))) return responderResultadosPrivados(res);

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

      // Calcular estadísticas
      const totalVotos = opciones.reduce((sum, opcion) => sum + parseInt(opcion.votos), 0);
      
      const opcionesConEstadisticas = opciones.map(opcion => {
        const votos = parseInt(opcion.votos);
        
        return {
          ...opcion,
          votos,
          porcentaje: porcentaje(votos, totalVotos)
        };
      });

      // Encontrar la opción ganadora
      const opcionGanadora = opcionesConEstadisticas.reduce((max, opcion) => 
        opcion.votos > max.votos ? opcion : max, opcionesConEstadisticas[0]);

      // Obtener votos por fecha para gráfico temporal
      const votosPorFecha = await db('voto_encuesta')
        .select(
          db.raw('DATE(fecha_creacion) as fecha'),
          db.raw('COUNT(*) as votos_dia')
        )
        .where('id_encuesta', id)
        .groupBy(db.raw('DATE(fecha_creacion)'))
        .orderBy('fecha');

      // Actualizar resultado preliminar en la base de datos
      const resultadoPreliminar = opcionesConEstadisticas.reduce((acc, opcion) => {
        acc[opcion.id_opcion] = {
          texto: opcion.texto_opcion,
          votos: opcion.votos,
          porcentaje: opcion.porcentaje
        };
        return acc;
      }, {});

      await db('encuesta')
        .where('id_encuesta', id)
        .update({
          resultado_preliminar: JSON.stringify(resultadoPreliminar)
        });

      res.json({
        success: true,
        data: {
          encuesta: {
            id_encuesta: encuesta.id_encuesta,
            titulo: encuesta.titulo,
            descripcion: encuesta.descripcion,
            fecha_creacion: encuesta.fecha_creacion,
            fecha_finalizacion: encuesta.fecha_finalizacion,
            // nombre_creador eliminado
            finalizada: encuesta.fecha_finalizacion && new Date(encuesta.fecha_finalizacion) <= new Date()
          },
          resultados: {
            opciones: opcionesConEstadisticas,
            total_votos: totalVotos,
            opcion_ganadora: totalVotos > 0 ? opcionGanadora : null,
            votos_por_fecha: votosPorFecha
          }
        }
      });

    } catch (error) {
      console.error('Error al obtener resultados:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Obtener historial de votos del usuario
   * GET /api/mis-votos
   */
  static async obtenerMisVotos(req, res) {
    try {
      const userId = req.user.id;
      const { page, limit, offset } = paginacion(req.query);

      // Obtener votos del usuario con información de encuestas
      const votos = await db('voto_encuesta')
        .select(
          'voto_encuesta.*',
          'encuesta.titulo as titulo_encuesta',
          'encuesta.descripcion as descripcion_encuesta',
          'opcion_encuesta.texto_opcion',
          'opcion_encuesta.color'
        )
        .join('encuesta', 'voto_encuesta.id_encuesta', 'encuesta.id_encuesta')
        .join('opcion_encuesta', 'voto_encuesta.id_opcion', 'opcion_encuesta.id_opcion')
        .where('voto_encuesta.id_usuario', userId)
        .where('encuesta.retirada', false)
        .orderBy('voto_encuesta.fecha_creacion', 'desc')
        .limit(limit)
        .offset(offset);

      // Contar total de votos
      const totalVotos = await db('voto_encuesta')
        .where('id_usuario', userId)
        .count('* as count')
        .first();

      res.json({
        success: true,
        data: {
          votos: votos.map(({ id_usuario, ip, ip_clave, ...resto }) => resto),
          pagination: {
            page,
            limit,
            total: totalVotos.count,
            pages: Math.ceil(totalVotos.count / limit)
          }
        }
      });

    } catch (error) {
      console.error('Error al obtener historial de votos:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Método auxiliar para actualizar resultado preliminar
   */
  static async actualizarResultadoPreliminar(id_encuesta) {
    try {
      const opciones = await db('opcion_encuesta')
        .select(
          'opcion_encuesta.*',
          db.raw('COUNT(voto_encuesta.id) as votos')
        )
        .leftJoin('voto_encuesta', 'opcion_encuesta.id_opcion', 'voto_encuesta.id_opcion')
        .where('opcion_encuesta.id_encuesta', id_encuesta)
        .groupBy('opcion_encuesta.id_opcion');

      const totalVotos = opciones.reduce((sum, opcion) => sum + parseInt(opcion.votos), 0);

      const resultadoPreliminar = opciones.reduce((acc, opcion) => {
        const votos = parseInt(opcion.votos);
        acc[opcion.id_opcion] = {
          texto: opcion.texto_opcion,
          votos,
          porcentaje: porcentaje(votos, totalVotos)
        };
        return acc;
      }, {});

      await db('encuesta')
        .where('id_encuesta', id_encuesta)
        .update({
          resultado_preliminar: JSON.stringify(resultadoPreliminar)
        });

    } catch (error) {
      console.error('Error al actualizar resultado preliminar:', error);
    }
  }

  /**
   * Validaciones para votar
   */
  static validarVoto() {
    return [
      body('id_opcion')
        .custom((v) => typeof v !== 'object').withMessage('El ID de la opción debe ser un número').bail()
        .notEmpty()
        .withMessage('El ID de la opción es requerido')
        .isInt({ min: 1 })
        .withMessage('El ID de la opción debe ser un número entero positivo')
    ];
  }
}

module.exports = VotosController;