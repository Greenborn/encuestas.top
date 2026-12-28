#!/usr/bin/env node
// Administración desde la consola del servidor. Ver ../MODERACION.md.
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env'), quiet: true });
const db = require('../src/database/connection');
const { registrar, verificarCadena } = require('../src/legal/registro');

const AYUDA = `Uso: npm run admin -- <comando>
  agregar <correo|id>      designa un moderador
  quitar <correo|id>       le quita el permiso
  listar                   muestra los moderadores
  verificar                comprueba la integridad del registro legal
  exportar [--encuesta N] [--usuario ID] [--desde AAAA-MM-DD] [--hasta AAAA-MM-DD]
                           escribe el registro en JSON (para un oficio judicial)
  purgar --antes AAAA-MM-DD [--confirmar]
                           borra filas del registro anteriores a la fecha (mínimo 3 años de antigüedad)`;

const opcion = (args, nombre) => { const i = args.indexOf(nombre); return i >= 0 ? args[i + 1] : undefined; };
const fecha = (v) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '') || isNaN(Date.parse(v))) throw new Error(`Fecha inválida: ${v}`); return v; };

async function main([comando, ...args]) {
  if (comando === 'agregar' || comando === 'quitar') {
    let id = (args[0] || '').trim();
    if (!id) throw new Error('Falta el correo o el id de la cuenta');
    if (id.includes('@')) id = id.toLowerCase();
    await db.transaction(async (trx) => {
      if (comando === 'agregar') await trx('administrador').insert({ identificador: id }).onConflict('identificador').ignore();
      else if (!(await trx('administrador').where({ identificador: id }).del())) throw new Error(`${id} no era moderador`);
      await registrar(comando === 'agregar' ? 'admin_agregado' : 'admin_quitado', { trx, identificador: id });
    });
    console.log(comando === 'agregar' ? `${id} ya es moderador (panel: /#/moderacion)` : `${id} ya no es moderador`);
  } else if (comando === 'listar') {
    const filas = await db('administrador').orderBy('fecha_alta');
    console.log(filas.length ? filas.map((f) => f.identificador).join('\n') : 'No hay moderadores');
  } else if (comando === 'verificar') {
    const r = await verificarCadena();
    console.log(r.ok ? `Registro íntegro (${r.total} filas)` : `REGISTRO ALTERADO en la fila ${r.fallaEn}`);
    if (!r.ok) process.exitCode = 1;
  } else if (comando === 'exportar') {
    const q = db('registro_legal').orderBy('id');
    if (opcion(args, '--encuesta')) q.where('id_encuesta', Number(opcion(args, '--encuesta')));
    if (opcion(args, '--usuario')) q.where('id_usuario', opcion(args, '--usuario'));
    if (opcion(args, '--desde')) q.where('fecha', '>=', fecha(opcion(args, '--desde')));
    if (opcion(args, '--hasta')) q.where('fecha', '<', `${fecha(opcion(args, '--hasta'))}T99`);
    const filas = await q;
    console.log(JSON.stringify({ generado: new Date().toISOString(), integridad: await verificarCadena(), filas }, null, 2));
  } else if (comando === 'purgar') {
    const antes = fecha(opcion(args, '--antes'));
    const limite = new Date();
    limite.setFullYear(limite.getFullYear() - 3);
    if (new Date(antes) > limite) throw new Error('Solo se pueden purgar filas con más de 3 años');
    // Se corta por id para que lo que queda siga siendo una cadena continua
    const primera = await db('registro_legal').where('fecha', '>=', antes).orderBy('id').first();
    const q = () => (primera ? db('registro_legal').where('id', '<', primera.id) : db('registro_legal'));
    const n = Number((await q().count('* as n').first()).n);
    if (!args.includes('--confirmar')) return console.log(`Se borrarían ${n} filas. Agregá --confirmar para borrarlas (no se puede deshacer).`);
    await q().del();
    await registrar('registro_purgado', { antes, filas: n });
    console.log(`Borradas ${n} filas`);
  } else {
    console.log(AYUDA);
    process.exitCode = comando ? 1 : 0;
  }
}

main(process.argv.slice(2))
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => db.destroy());
