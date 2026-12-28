// Un voto por IP en las encuestas sin cuenta (modo 'anonima'). Activo por defecto; el creador
// puede desactivarlo. ip_clave es la IP normalizada (IPv6 por /64), la que se compara.
exports.up = async function(knex) {
  if (!(await knex.schema.hasColumn('encuesta', 'un_voto_por_ip'))) {
    await knex.schema.alterTable('encuesta', (t) => t.boolean('un_voto_por_ip').notNullable().defaultTo(true));
  }
  if (!(await knex.schema.hasColumn('voto_encuesta', 'ip_clave'))) {
    await knex.schema.alterTable('voto_encuesta', (t) => {
      t.string('ip_clave', 45).nullable();
      t.index(['id_encuesta', 'ip_clave']);
    });
  }
};

exports.down = async function(knex) {
  if (await knex.schema.hasColumn('voto_encuesta', 'ip_clave')) {
    await knex.schema.alterTable('voto_encuesta', (t) => {
      t.dropIndex(['id_encuesta', 'ip_clave']);
      t.dropColumn('ip_clave');
    });
  }
  if (await knex.schema.hasColumn('encuesta', 'un_voto_por_ip')) {
    await knex.schema.alterTable('encuesta', (t) => t.dropColumn('un_voto_por_ip'));
  }
};
