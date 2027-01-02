const db = require('../database/connection');
const porcentaje = require('../utils/porcentaje');
const paginacion = require('../utils/paginacion');
const { body, validationResult } = require('express-validator');
const Usuario = require('../models/Usuario');
const { idsAnonimos, identidadEscritura, idUsuarioAnonimo, anonHabilitado,
  responderAnonDeshabilitado, exigirAnon } = require('../auth/anonimo');
const { esDuenio, autorizarEscritura, responderFalloSesion } = require('../auth/propiedad');

const { generarCodigoEncuesta, conIdPublico } = require('../auth/idPublico');
const { MIN_INVITACIONES, MAX_INVITACIONES, generarCodigo, idVotanteInvitacion } = require('../auth/invitacion');
const { votanteInvitado, cuentaUsoInvitacion } = require('../auth/privacidad');

const eventosSgi = require('../utils/eventosSgi');
const { registrar, registrarSinFallar } = require('../legal/registro');
const { borrarPortada } = require('../utils/portadas');
const Aportes = require('./aportesController');

const MODOS = ['google', 'anonima', 'invitacion'];

// Quita id_usuario (dato interno) de lo que se devuelve al cliente
function sinIdUsuario(obj) {
  if (!obj) return obj;
  const { id_usuario, ...resto } = obj;
  return conIdPublico(resto);
}

// Filas guardadas antes pueden tener el porcentaje como texto. Conserva el tipo (texto u objeto).
function conPorcentajeNumerico(guardado) {
  if (!guardado) return guardado;
  try {
    const esTexto = typeof guardado === 'string';
    const datos = esTexto ? JSON.parse(guardado) : guardado;
    for (const r of Object.values(datos)) r.porcentaje = Number(r.porcentaje) || 0;
    return esTexto ? JSON.stringify(datos) : datos;
  } catch {
    return guardado;
  }
}

class EncuestasController {
  
  /**
   * Resuelve el modo y la identidad antes de validar/crear (middleware).
   * - Sin sesión: modo siempre 'anonima'. Si se pidió 'google' o vino un Authorization inválido o vencido
   *   (también al pedir 'anonima'), se responde el error de sesión: la encuesta no se crea en silencio a
   *   nombre del navegador cuando el cliente creía estar con su cuenta. El cliente muestra el aviso y
   *   deja reintentar sin cuenta.
   * - Con sesión: 'google' por defecto, 'anonima' si se pide.
   */
  static prepararCreacion(req, res, next) {
    const pedido = req.body ? req.body.modo : undefined;
    if (pedido !== undefined && (typeof pedido !== 'string' || !MODOS.includes(pedido))) {
      return res.status(400).json({
        success: false,
        message: 'Modo inválido: debe ser "google", "anonima" o "invitacion"',
        error: 'INVALID_MODE'
      });
    }

    let modo;
    if (req.user) {
      modo = pedido || 'google';
    } else {
      if (pedido === 'google') return responderFalloSesion(req, res);
      if (req.authFallo) return responderFalloSesion(req, res);
      modo = pedido || 'anonima';
    }

    // Sin cuenta, tanto 'anonima' como 'invitacion' dependen de la identidad anónima
    if (modo === 'anonima' || (modo === 'invitacion' && !req.user)) {
      if (!anonHabilitado()) return responderAnonDeshabilitado(res);
      // Sin cuenta el dueño es la identidad anónima: exige la cabecera X-Anon-Token (403 ANON_REQUIRED)
      if (!req.user && !exigirAnon(req, res)) return;
    }
    req.modoEncuesta = modo;
    next();
  }

  /**
   * Crear nueva encuesta
   * POST /api/encuestas
   */
  static async crearEncuesta(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Datos de entrada inválidos',
          errors: errors.array()
        });
      }

      const { titulo, descripcion, fecha_finalizacion, opciones } = req.body;
      const modo = req.modoEncuesta;

      if (!(Array.isArray(opciones) && opciones.length >= 2)) {
        return res.status(400).json({
          success: false,
          message: 'Datos de entrada inválidos',
          errors: [{ msg: 'Debe haber al menos 2 opciones', path: 'opciones', location: 'body' }]
        });
      }

      // Dueño: la cuenta si hay sesión; si no, la identidad anónima
      const id_usuario = req.user ? String(req.user.id) : idUsuarioAnonimo(identidadEscritura(req).id);

      // Iniciar transacción
      const trx = await db.transaction();

      try {
        if (!req.user) await Usuario.crearAnonimo(id_usuario, trx);

        // Crear la encuesta
        const [id_encuesta] = await trx('encuesta').insert({
          titulo,
          descripcion,
          id_usuario,
          modo,
          privada: req.body.privada === true,
          codigo: req.body.privada === true || modo === 'invitacion' ? generarCodigoEncuesta() : null,
          un_voto_por_ip: req.body.un_voto_por_ip !== false,
          comentarios: req.body.comentarios || 'no',
          opciones_abiertas: req.body.opciones_abiertas === true,
          requiere_google: modo === 'invitacion' && req.body.requiere_google === true,
          fecha_finalizacion: fecha_finalizacion ? new Date(fecha_finalizacion) : null,
          resultado_preliminar: JSON.stringify({})
        });

        if (modo === 'invitacion') {
          const total = Number(req.body.cantidad_invitaciones);
          await trx('invitacion').insert(Array.from({ length: total }, (_, i) => ({
            id_encuesta, numero: i + 1, codigo: generarCodigo()
          })));
        }

        // Crear las opciones
        await trx('opcion_encuesta').insert(opciones.map(opcion => ({
          id_encuesta,
          texto_opcion: opcion.texto_opcion,
          color: opcion.color || '#007bff'
        })));

        await registrar('encuesta_creada', {
          req, trx, id_encuesta, id_usuario, modo,
          titulo, descripcion, opciones: opciones.map((o) => o.texto_opcion)
        });

        await trx.commit();

        eventosSgi.encuestaCreada(id_encuesta);

        // Obtener la encuesta completa con opciones
        const encuestaCompleta = await EncuestasController.obtenerEncuestaCompleta(id_encuesta);

        res.status(201).json({
          success: true,
          message: 'Encuesta creada exitosamente',
          data: sinIdUsuario(encuestaCompleta)
        });

      } catch (error) {
        await trx.rollback();
        throw error;
      }

    } catch (error) {
      console.error('Error al crear encuesta:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Listar encuestas públicas
   * GET /api/encuestas
   */
  static async listarEncuestas(req, res) {
    try {
      const { search } = req.query;
      const { page, limit, offset } = paginacion(req.query);
      const userId = req.user?.id;

      let query = db('encuesta')
        .select(
          'encuesta.*',
          db.raw('COUNT(voto_encuesta.id) as total_votos')
        )
        .leftJoin('usuario', 'encuesta.id_usuario', 'usuario.id_usuario')
        .leftJoin('voto_encuesta', 'encuesta.id_encuesta', 'voto_encuesta.id_encuesta')
        .groupBy('encuesta.id_encuesta');

      // Filtro de búsqueda (el mismo para el listado y para el total)
      // mias=1: solo las de la cuenta o de las identidades anónimas de quien consulta
      const propios = [...(userId ? [String(userId)] : []), ...idsAnonimos(req)];
      const filtrar = (consulta) => {
        consulta.where('encuesta.retirada', false);
        // Las privadas nunca salen en el listado público, solo entre las propias
        if (req.query.mias === '1') consulta.whereIn('encuesta.id_usuario', propios);
        else consulta.where('encuesta.privada', false);
        if (!search) return consulta;
        return consulta.where(function() {
          this.where('encuesta.titulo', 'like', `%${search}%`)
              .orWhere('encuesta.descripcion', 'like', `%${search}%`);
        });
      };
      query = filtrar(query);

      // Total de encuestas: consulta aparte, sin join ni groupBy (contarían votos por encuesta)
      const total = await filtrar(db('encuesta')).count('* as count').first();
      const totalCount = Number(total.count) || 0;

      // De la más nueva a la más vieja (el id desempata fechas iguales)
      const encuestas = await query
        .orderBy([{ column: 'encuesta.fecha_creacion', order: 'desc' }, { column: 'encuesta.id_encuesta', order: 'desc' }])
        .limit(limit)
        .offset(offset);

      // Estado del visitante en todas las encuestas de la página, con consultas por lote
      const ids = encuestas.map(e => e.id_encuesta);
      const hashes = idsAnonimos(req);
      const identidades = [];
      if (userId) identidades.push(String(userId));
      identidades.push(...hashes);

      const votadas = new Set();
      if (ids.length && identidades.length) {
        const votos = await db('voto_encuesta')
          .select('id_encuesta', 'id_usuario')
          .whereIn('id_encuesta', ids)
          .whereIn('id_usuario', identidades);
        for (const v of votos) votadas.add(`${v.id_encuesta}:${v.id_usuario}`);
      }

      const opcionesPorEncuesta = new Map();
      if (ids.length) {
        const todas = await db('opcion_encuesta')
          .select('*')
          .whereIn('id_encuesta', ids)
          .orderBy('id_opcion');
        for (const o of todas) {
          if (!opcionesPorEncuesta.has(o.id_encuesta)) opcionesPorEncuesta.set(o.id_encuesta, []);
          opcionesPorEncuesta.get(o.id_encuesta).push(o);
        }
      }

      // Opciones propuestas sin resolver (solo se informa a quien creó la encuesta)
      const porRevisar = new Map();
      if (ids.length) {
        const filas = await db('opcion_propuesta')
          .select('id_encuesta')
          .count('* as n')
          .whereIn('id_encuesta', ids)
          .where('estado', 'pendiente')
          .groupBy('id_encuesta');
        for (const f of filas) porRevisar.set(f.id_encuesta, Number(f.n));
      }

      const encuestasConEstado = encuestas.map((encuesta) => {
        const estado = EncuestasController.estadoVisitante(req, encuesta, hashes, (idUsr) => votadas.has(`${encuesta.id_encuesta}:${idUsr}`));
        return {
          ...sinIdUsuario(encuesta),
          resultado_preliminar: conPorcentajeNumerico(encuesta.resultado_preliminar),
          ...estado,
          ...(estado.es_propietario ? { aportes_pendientes: porRevisar.get(encuesta.id_encuesta) || 0 } : {}),
          opciones: opcionesPorEncuesta.get(encuesta.id_encuesta) || []
        };
      });

      res.json({
        success: true,
        data: {
          encuestas: encuestasConEstado,
          pagination: {
            page,
            limit,
            total: totalCount,
            pages: Math.ceil(totalCount / limit)
          }
        }
      });

    } catch (error) {
      console.error('Error al listar encuestas:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Obtener detalles de una encuesta
   * GET /api/encuestas/:id
   */
  static async obtenerEncuesta(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

  const encuesta = await EncuestasController.obtenerEncuestaCompleta(id);

      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada',
          error: 'POLL_NOT_FOUND'
        });
      }

      // Verificar estado del visitante con respecto a esta encuesta
      const hashes = idsAnonimos(req);
      const invitado = encuesta.modo === 'invitacion' ? await votanteInvitado(req, encuesta.id_encuesta) : null;
      req.idInvitado = invitado;
      // Con Google obligatorio: la cuenta que ya usó otra invitación no puede volver a votar
      req.cuentaYaVoto = await cuentaUsoInvitacion(req, encuesta);
      const identidades = encuesta.modo === 'invitacion' ? (invitado ? [invitado] : [])
        : encuesta.modo === 'anonima' ? hashes : (userId ? [String(userId)] : []);
      let votos = [];
      if (identidades.length) {
        votos = await db('voto_encuesta')
          .select('id_usuario')
          .where('id_encuesta', id)
          .whereIn('id_usuario', identidades);
      }
      const votantes = new Set(votos.map(v => v.id_usuario));
      const estado = EncuestasController.estadoVisitante(req, encuesta, hashes, (idUsr) => votantes.has(idUsr));

      // Privada: sin haber votado ni ser quien la creó, se ve la pregunta y las opciones, sin cifras
      const oculto = !!encuesta.privada && !estado.es_propietario && !estado.ya_voto;
      const visible = oculto ? {
        ...encuesta,
        opciones: encuesta.opciones.map(({ votos, ...opcion }) => opcion),
        total_votos: null,
        resultado_preliminar: null
      } : encuesta;

      // Consulta exitosa: se informa al SGI en segundo plano, sin retrasar la respuesta
      eventosSgi.consultaRegistrada(encuesta, req);

      res.json({
        success: true,
        data: {
          ...sinIdUsuario(visible),
          ...estado,
          ...(await Aportes.resumen(req, encuesta, estado.es_propietario)),
          resultados_ocultos: oculto
        }
      });

    } catch (error) {
      console.error('Error al obtener encuesta:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Eliminar encuesta (solo propietario)
   * DELETE /api/encuestas/:id
   */
  static async eliminarEncuesta(req, res) {
    try {
      const { id } = req.params;
      // Verificar que la encuesta existe y pertenece a quien escribe (cuenta o identidad anónima)
      const encuesta = await db('encuesta').where({ id_encuesta: id }).first();

      if (!encuesta) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada o no tienes permisos para eliminarla',
          error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED'
        });
      }

      if (!autorizarEscritura(req, res, encuesta, 'Encuesta no encontrada o no tienes permisos para eliminarla')) return;

      // El contenido se lee antes de borrar, para informarlo al SGI
      const contenido = await eventosSgi.leerEncuesta(id);

      // Eliminar la encuesta (las opciones y votos se eliminan por CASCADE)
      const borradas = await db('encuesta')
        .where('id_encuesta', id)
        .del();
      if (borradas) await borrarPortada(encuesta.portada);
      if (borradas && contenido) eventosSgi.encuestaEliminada(contenido);
      if (borradas) await registrarSinFallar('encuesta_eliminada', { req, id_encuesta: id, contenido });

      res.json({
        success: true,
        message: 'Encuesta eliminada exitosamente'
      });

    } catch (error) {
      console.error('Error al eliminar encuesta:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor',
        error: 'INTERNAL_SERVER_ERROR'
      });
    }
  }

  /**
   * Activar o desactivar el límite de un voto por IP (solo propietario)
   * PUT /api/encuestas/:id/voto-por-ip  { activo }
   */
  static async configurarVotoPorIp(req, res) {
    try {
      const noEncontrada = 'Encuesta no encontrada o no tienes permisos para modificarla';
      const encuesta = await db('encuesta').where({ id_encuesta: req.params.id }).first();
      if (!encuesta) {
        return res.status(404).json({ success: false, message: noEncontrada, error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED' });
      }
      if (!autorizarEscritura(req, res, encuesta, noEncontrada)) return;
      const activo = req.body?.activo;
      if (typeof activo !== 'boolean') {
        return res.status(400).json({ success: false, message: 'activo debe ser verdadero o falso', error: 'INVALID_VALUE' });
      }
      await db.transaction(async (trx) => {
        await trx('encuesta').where({ id_encuesta: encuesta.id_encuesta }).update({ un_voto_por_ip: activo });
        await registrar('voto_por_ip_configurado', { req, trx, id_encuesta: encuesta.id_encuesta, activo });
      });
      res.json({ success: true, data: { un_voto_por_ip: activo } });
    } catch (error) {
      console.error('Error al configurar el voto por IP:', error);
      res.status(500).json({ success: false, message: 'Error interno del servidor', error: 'INTERNAL_SERVER_ERROR' });
    }
  }

  /**
   * Invitaciones con sus códigos (solo propietario)
   * GET /api/encuestas/:id/invitaciones
   */
  static async listarInvitaciones(req, res) {
    try {
      const noEncontrada = 'Encuesta no encontrada o no tienes permisos para ver sus invitaciones';
      const encuesta = await db('encuesta').where({ id_encuesta: req.params.id }).first();
      if (!encuesta || encuesta.modo !== 'invitacion') {
        return res.status(404).json({ success: false, message: noEncontrada, error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED' });
      }
      if (!autorizarEscritura(req, res, encuesta, noEncontrada)) return;

      const filas = await db('invitacion').where({ id_encuesta: encuesta.id_encuesta }).orderBy('numero');
      const votos = await db('voto_encuesta').select('id_usuario').where({ id_encuesta: encuesta.id_encuesta });
      const usados = new Set(votos.map(v => v.id_usuario));
      res.set('Cache-Control', 'no-store');
      res.json({
        success: true,
        data: {
          titulo: encuesta.titulo,
          invitaciones: filas.map(f => ({ numero: f.numero, codigo: f.codigo, usada: usados.has(idVotanteInvitacion(f.codigo)) }))
        }
      });
    } catch (error) {
      console.error('Error al listar invitaciones:', error);
      res.status(500).json({ success: false, message: 'Error interno del servidor', error: 'INTERNAL_SERVER_ERROR' });
    }
  }

  /**
   * Calcula ya_voto, puede_votar y es_propietario con una única regla (listado y detalle).
   * - modo 'google': cuenta (req.user). - modo 'anonima': ids anónimos válidos (cookie o cabecera).
   * puede_votar en 'anonima' no exige identidad previa (se obtiene con GET /api/anonimo/sesion),
   * pero sí que ANON_ENABLED esté activo.
   */
  static estadoVisitante(req, encuesta, hashes, haVotado) {
    const anonima = encuesta.modo === 'anonima';
    const porInvitacion = encuesta.modo === 'invitacion';
    const identidades = porInvitacion ? (req.idInvitado ? [req.idInvitado] : [])
      : anonima ? hashes : (req.user ? [String(req.user.id)] : []);
    const yaVoto = identidades.some(haVotado) || (porInvitacion && !!req.cuentaYaVoto);

    let fechaFin = encuesta.fecha_finalizacion;
    if (fechaFin && typeof fechaFin === 'string' && fechaFin.length === 10) {
      // Si solo viene la fecha, agregar hora 23:59:59 en UTC
      fechaFin = `${fechaFin}T23:59:59Z`;
    }
    const abierta = !fechaFin || new Date(fechaFin) > new Date();
    // Por invitación solo puede votar quien trae un código válido (detalle; en el listado nunca)
    const habilitado = porInvitacion ? !!req.idInvitado && (!encuesta.requiere_google || !!req.user) : anonima ? anonHabilitado() : !!req.user;

    return {
      puede_votar: habilitado && !yaVoto && abierta,
      ya_voto: yaVoto,
      es_propietario: esDuenio(req, encuesta.id_usuario, hashes),
      // Portada: solo encuestas creadas con cuenta, y solo desde esa cuenta
      puede_editar_portada: !!req.user && esDuenio(req, encuesta.id_usuario, [])
    };
  }

  /**
   * Método auxiliar para obtener encuesta completa con opciones
   */
  static async obtenerEncuestaCompleta(id_encuesta) {
    const encuesta = await db('encuesta')
      .select(
        'encuesta.*'
      )
      .leftJoin('usuario', 'encuesta.id_usuario', 'usuario.id_usuario')
      .where('encuesta.id_encuesta', id_encuesta)
      .first();

    if (!encuesta) {
      return null;
    }

    // Obtener opciones con conteo de votos
    const opciones = await db('opcion_encuesta')
      .select(
        'opcion_encuesta.*',
        db.raw('COUNT(voto_encuesta.id) as votos')
      )
      .leftJoin('voto_encuesta', 'opcion_encuesta.id_opcion', 'voto_encuesta.id_opcion')
      .where('opcion_encuesta.id_encuesta', id_encuesta)
      .groupBy('opcion_encuesta.id_opcion')
      .orderBy('opcion_encuesta.id_opcion');

    // Calcular total de votos
    const totalVotos = opciones.reduce((sum, opcion) => sum + parseInt(opcion.votos), 0);

    // Actualizar resultado preliminar
    const resultadoPreliminar = opciones.reduce((acc, opcion) => {
      acc[opcion.id_opcion] = {
        texto: opcion.texto_opcion,
        votos: parseInt(opcion.votos),
        porcentaje: porcentaje(opcion.votos, totalVotos)
      };
      return acc;
    }, {});

    // Actualizar en base de datos
    await db('encuesta')
      .where('id_encuesta', id_encuesta)
      .update({
        resultado_preliminar: JSON.stringify(resultadoPreliminar)
      });

    return {
      ...encuesta,
      opciones,
      total_votos: totalVotos,
      resultado_preliminar: resultadoPreliminar
    };
  }

  /**
   * Validaciones para crear encuesta
   */
  static validarCrearEncuesta() {
    return [
      body('titulo')
        .notEmpty()
        .withMessage('El título es requerido')
        .isLength({ min: 3, max: 255 })
        .withMessage('El título debe tener entre 3 y 255 caracteres'),
      
      body('descripcion')
        .optional()
        .isLength({ max: 1000 })
        .withMessage('La descripción no puede exceder 1000 caracteres'),
      
      body('fecha_finalizacion')
        .optional()
        .isISO8601()
        .withMessage('La fecha de finalización debe ser válida')
        .custom((value) => {
          if (!value) return true;
          // Si viene solo la fecha, agregar hora 23:59:59
          let fecha = value.length === 10 ? `${value}T23:59:59` : value;
          const fechaFinal = new Date(fecha);
          const ahora = new Date();
          if (fechaFinal <= ahora) {
            throw new Error('La fecha de cierre debe ser futura');
          }
          return true;
        }),
      
      // Encuestas anónimas: fecha de cierre obligatoria y como máximo ANON_MAX_DURATION_DAYS (90)
      // más un día de tolerancia (el frontend envía 'YYYY-MM-DDT23:59:00' sin zona horaria).
      body('fecha_finalizacion')
        .if((value, { req }) => req.modoEncuesta === 'anonima' || !req.user)
        .custom((value) => {
          if (value === undefined || value === null || value === '') {
            throw new Error('La fecha de finalización es obligatoria en encuestas sin cuenta');
          }
          if (typeof value !== 'string') return true; // el formato lo valida la regla anterior
          const fecha = new Date(value.length === 10 ? `${value}T23:59:59` : value);
          if (isNaN(fecha.getTime())) return true;
          const dias = parseInt(process.env.ANON_MAX_DURATION_DAYS, 10);
          const maxDias = Number.isInteger(dias) && dias > 0 ? dias : 90;
          const limite = Date.now() + (maxDias + 1) * 24 * 60 * 60 * 1000;
          if (fecha.getTime() > limite) {
            throw new Error(`La fecha de finalización no puede superar los ${maxDias} días en encuestas sin cuenta`);
          }
          return true;
        }),

      body('cantidad_invitaciones')
        .if((value, { req }) => req.modoEncuesta === 'invitacion')
        .isInt({ min: MIN_INVITACIONES, max: MAX_INVITACIONES })
        .withMessage(`La cantidad de invitaciones debe estar entre ${MIN_INVITACIONES} y ${MAX_INVITACIONES}`),

      body('un_voto_por_ip')
        .optional()
        .isBoolean({ strict: true })
        .withMessage('un_voto_por_ip debe ser verdadero o falso'),

      body('privada')
        .optional()
        .isBoolean({ strict: true })
        .withMessage('privada debe ser verdadero o falso'),

      body('comentarios')
        .optional()
        .isIn(['no', 'publicos', 'registrados'])
        .withMessage('Opción de comentarios inválida'),

      body('opciones_abiertas')
        .optional()
        .isBoolean({ strict: true })
        .withMessage('opciones_abiertas debe ser verdadero o falso'),

      body('requiere_google')
        .optional()
        .isBoolean({ strict: true })
        .withMessage('requiere_google debe ser verdadero o falso'),

      body('opciones')
        .optional()
        .isArray({ min: 2 })
        .withMessage('Debe haber al menos 2 opciones'),
      
      body('opciones.*.texto_opcion')
        .if(body('opciones').exists())
        .notEmpty()
        .withMessage('El texto de la opción es requerido')
        .isLength({ min: 1, max: 255 })
        .withMessage('El texto de la opción debe tener entre 1 y 255 caracteres'),
      
      body('opciones.*.color')
        .optional()
        .matches(/^#[0-9A-F]{6}$/i)
        .withMessage('El color debe ser un código hexadecimal válido')
    ];
  }
}

module.exports = EncuestasController;