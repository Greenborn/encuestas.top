// DDL de MariaDB no es transaccional: cada paso comprueba hasColumn
// para que una ejecución parcial pueda reintentarse sin fallar.
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('encuesta', 'modo'))) {
    await knex.schema.alterTable('encuesta', function(table) {
      table.enu('modo', ['google', 'anonima']).notNullable().defaultTo('google');
    });
  }

  if (!(await knex.schema.hasColumn('usuario', 'tipo'))) {
    await knex.schema.alterTable('usuario', function(table) {
      table.enu('tipo', ['sso', 'anonimo']).notNullable().defaultTo('sso');
    });
  }
};

// ADVERTENCIA: al revertir se pierde el modo de cada encuesta (las encuestas
// 'anonima' pasarían a exigir cuenta de Google) y el tipo de cada usuario
// (las identidades anónimas quedarían indistinguibles de las cuentas SSO).
// En producción es preferible desactivar la funcionalidad antes que revertir.
exports.down = async function(knex) {
  if (await knex.schema.hasColumn('usuario', 'tipo')) {
    await knex.schema.alterTable('usuario', function(table) {
      table.dropColumn('tipo');
    });
  }

  if (await knex.schema.hasColumn('encuesta', 'modo')) {
    await knex.schema.alterTable('encuesta', function(table) {
      table.dropColumn('modo');
    });
  }
};
