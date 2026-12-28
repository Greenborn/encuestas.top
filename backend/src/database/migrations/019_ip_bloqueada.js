// IPs que no pueden publicar ni votar. `clave` es la IP normalizada (IPv6 por /64).
exports.up = async function(knex) {
  if (!(await knex.schema.hasTable('ip_bloqueada'))) {
    await knex.schema.createTable('ip_bloqueada', (t) => {
      t.increments('id').primary();
      t.string('clave', 45).notNullable().unique();
      t.string('ip', 45).notNullable(); // como la cargó quien modera
      t.string('motivo', 500).notNullable();
      t.datetime('fecha').notNullable().defaultTo(knex.fn.now());
    });
  }
};

exports.down = async function(knex) {
  await knex.schema.dropTableIfExists('ip_bloqueada');
};
