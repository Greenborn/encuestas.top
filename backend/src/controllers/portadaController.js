const express = require('express');
const db = require('../database/connection');
const { esDuenio, esIdAnonimo } = require('../auth/propiedad');
const { guardarPortada, borrarPortada, ImagenInvalida } = require('../utils/portadas');

const subidas = require('../utils/subidas');
const crypto = require('crypto');
const { registrarSinFallar } = require('../legal/registro');

const invalida = (res, message) => res.status(400).json({ success: false, message, error: 'INVALID_IMAGE' });
const errorInterno = (res, contexto, error) => {
  console.error(contexto, error);
  res.status(500).json({ success: false, message: 'Error interno del servidor', error: 'INTERNAL_SERVER_ERROR' });
};

class PortadaController {
  // Antes de leer el cuerpo: solo la cuenta que creó la encuesta
  static async autorizar(req, res, next) {
    try {
      const encuesta = await db('encuesta').where({ id_encuesta: req.params.id }).first();
      if (!encuesta || esIdAnonimo(encuesta.id_usuario) || !esDuenio(req, encuesta.id_usuario, [])) {
        return res.status(404).json({
          success: false,
          message: 'Encuesta no encontrada o no tienes permisos para cambiar su portada',
          error: 'POLL_NOT_FOUND_OR_UNAUTHORIZED'
        });
      }
      req.encuesta = encuesta;
      next();
    } catch (error) {
      errorInterno(res, 'Error al autorizar la portada:', error);
    }
  }

  // La imagen viaja en fragmentos binarios
  static leerFragmento = express.raw({ type: 'application/octet-stream', limit: subidas.MAX_FRAGMENTO });

  // POST /api/encuestas/:id/portada/subidas  { total }
  static async iniciarSubida(req, res) {
    try {
      const total = req.body?.total;
      if (!Number.isInteger(total) || total < 1 || total > subidas.MAX_TOTAL) {
        return invalida(res, 'La imagen está vacía o es demasiado grande');
      }
      const subida = await subidas.iniciar(req.encuesta.id_encuesta, total);
      res.status(201).json({ success: true, data: { subida } });
    } catch (error) {
      errorInterno(res, 'Error al iniciar la subida:', error);
    }
  }

  // PUT /api/encuestas/:id/portada/subidas/:subida?posicion=N
  // Con el último fragmento se procesa la imagen y la respuesta trae la portada.
  static async recibirFragmento(req, res) {
    const noEncontrada = () => res.status(404).json({
      success: false, message: 'La subida venció o no existe: volvé a elegir la imagen', error: 'UPLOAD_NOT_FOUND'
    });
    let nombre;
    try {
      const { id_encuesta } = req.encuesta;
      const subida = await subidas.buscar(id_encuesta, req.params.subida);
      if (!subida) return noEncontrada();
      const posicion = Number(req.query.posicion);
      const datos = req.body;
      if (!Buffer.isBuffer(datos) || !datos.length || !Number.isInteger(posicion) || posicion < 0 ||
          posicion > subida.recibido || posicion + datos.length > subida.total) {
        return res.status(409).json({
          success: false, message: 'Fragmento fuera de lugar', error: 'UPLOAD_OFFSET', data: { recibido: subida.recibido }
        });
      }
      await subidas.escribir(subida.ruta, datos, posicion);
      const recibido = Math.max(subida.recibido, posicion + datos.length);
      if (recibido < subida.total) return res.json({ success: true, data: { recibido } });

      const imagen = await subidas.tomar(subida.ruta);
      if (!imagen) return noEncontrada();
      nombre = await guardarPortada(imagen);
      // La anterior se relee dentro de la transacción: dos subidas a la vez no dejan archivos huérfanos
      const anterior = await db.transaction(async (trx) => {
        const fila = await trx('encuesta').where({ id_encuesta }).forUpdate().first();
        if (!fila) return undefined;
        await trx('encuesta').where({ id_encuesta }).update({ portada: nombre, portada_recorte: null });
        return fila.portada;
      });
      if (anterior === undefined) { // la encuesta se borró mientras se procesaba
        await borrarPortada(nombre);
        return res.status(404).json({ success: false, message: 'Encuesta no encontrada', error: 'POLL_NOT_FOUND' });
      }
      await borrarPortada(anterior);
      await registrarSinFallar('portada_publicada', {
        req, id_encuesta, portada: nombre, sha256_original: crypto.createHash('sha256').update(imagen).digest('hex')
      });
      res.json({ success: true, data: { recibido, portada: nombre } });
    } catch (error) {
      if (error instanceof ImagenInvalida) return invalida(res, error.message);
      await borrarPortada(nombre);
      errorInterno(res, 'Error al guardar la portada:', error);
    }
  }

  // PUT /api/encuestas/:id/portada/recorte  { portada, x, y, ancho, alto }
  // Solo guarda el encuadre: la imagen no se modifica.
  static async guardarRecorte(req, res) {
    try {
      const { portada, x, y, ancho, alto } = req.body || {};
      const valido = [x, y, ancho, alto].every((n) => Number.isFinite(n) && n >= 0) &&
        ancho >= 0.01 && alto >= 0.01 && x + ancho <= 1.0001 && y + alto <= 1.0001;
      if (!valido) {
        return res.status(400).json({ success: false, message: 'Encuadre inválido', error: 'INVALID_CROP' });
      }
      // El encuadre vale para una imagen concreta: si la cambiaron mientras tanto, no se aplica
      if (!req.encuesta.portada || portada !== req.encuesta.portada) {
        return res.status(409).json({ success: false, message: 'La portada cambió: volvé a encuadrarla', error: 'COVER_CHANGED' });
      }
      const recorte = JSON.stringify({ x: +x.toFixed(5), y: +y.toFixed(5), ancho: +ancho.toFixed(5), alto: +alto.toFixed(5) });
      await db('encuesta').where({ id_encuesta: req.encuesta.id_encuesta }).update({ portada_recorte: recorte });
      res.json({ success: true, data: { portada_recorte: recorte } });
    } catch (error) {
      errorInterno(res, 'Error al guardar el encuadre:', error);
    }
  }

  // DELETE /api/encuestas/:id/portada
  static async eliminar(req, res) {
    try {
      await db('encuesta').where({ id_encuesta: req.encuesta.id_encuesta }).update({ portada: null, portada_recorte: null });
      await borrarPortada(req.encuesta.portada);
      await registrarSinFallar('portada_quitada', { req, id_encuesta: req.encuesta.id_encuesta, portada: req.encuesta.portada });
      res.json({ success: true, data: { portada: null } });
    } catch (error) {
      errorInterno(res, 'Error al eliminar la portada:', error);
    }
  }
}

module.exports = PortadaController;
