const db = require('../database/connection');

const MIN_APODO = 3;
const MAX_APODO = 30;
// Lo que se muestra de quien publicó antes de tener apodo. Nunca el nombre de la cuenta.
const SIN_APODO = 'Usuario sin apodo';
// Solo letras latinas (evita suplantar con letras de otros alfabetos que se ven iguales), números,
// espacio, punto y guiones; empieza y termina con letra o número.
const FORMATO = /^[\p{Script=Latin}0-9](?:[\p{Script=Latin}0-9 ._-]*[\p{Script=Latin}0-9])?$/u;
const RESERVADOS = ['admin', 'administrador', 'moderador', 'moderacion', 'soporte', 'greenborn', 'encuestatop', 'usuariosinapodo'];

const normalizarApodo = (v) => (typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
// Para comparar con los reservados: sin tildes, mayúsculas ni separadores
const plano = (v) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[ ._-]/g, '');

// Devuelve el motivo de rechazo, o null si el apodo (ya normalizado) es válido
function errorApodo(apodo) {
  const largo = [...apodo].length;
  if (largo < MIN_APODO || largo > MAX_APODO) return `El apodo debe tener entre ${MIN_APODO} y ${MAX_APODO} caracteres`;
  if (!FORMATO.test(apodo)) return 'El apodo admite letras, números, espacios, puntos y guiones, y empieza y termina con letra o número';
  if (!/\p{L}/u.test(apodo)) return 'El apodo tiene que incluir al menos una letra';
  if (RESERVADOS.includes(plano(apodo))) return 'Ese apodo está reservado';
  return null;
}

async function apodoDe(idUsuario) {
  const fila = await db('usuario').select('apodo').where({ id_usuario: String(idUsuario) }).first();
  return fila?.apodo || null;
}

module.exports = { MIN_APODO, MAX_APODO, SIN_APODO, normalizarApodo, errorApodo, apodoDe };
