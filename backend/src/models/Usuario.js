const db = require('../database/connection');

class Usuario {
  // Alta idempotente: si la fila ya existe (p. ej. dos pedidos simultáneos) no falla ni la modifica.
  // `conexion` puede ser una transacción de knex.
  static async crear(datosUsuario, conexion = db) {
    const moment = require('moment-timezone');
    const now = moment().tz('America/Argentina/Buenos_Aires').format('YYYY-MM-DD HH:mm:ss');
    const fila = { ...datosUsuario, creado_el: now, actualizado_el: now };
    // No se guarda el nombre de la cuenta; el apodo lo elige la persona después
    await conexion('usuario').insert(fila).onConflict('id_usuario').ignore();
    return conexion('usuario').where({ id_usuario: fila.id_usuario }).first();
  }

  static async crearAnonimo(idUsuario, conexion = db) {
    return this.crear({ id_usuario: idUsuario, tipo: 'anonimo' }, conexion);
  }

  static async obtenerPorId(id) {
    return await db('usuario')
      .where({ id_usuario: id })
      .first();
  }



  static async obtenerTodos() {
    return await db('usuario').select('*');
  }

  static async actualizar(id, datosActualizados, conexion = db) {
    const moment = require('moment-timezone');
    datosActualizados.actualizado_el = moment().tz('America/Argentina/Buenos_Aires').format('YYYY-MM-DD HH:mm:ss');
    await conexion('usuario')
      .where({ id_usuario: id })
      .update(datosActualizados);
    return conexion('usuario').where({ id_usuario: id }).first();
  }

  static async eliminar(id) {
    return await db('usuario')
      .where({ id_usuario: id })
      .del();
  }
}

module.exports = Usuario;
