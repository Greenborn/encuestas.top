// Comentarios con cuenta de Google, moderación y registro legal.
// Cada paso comprueba si ya existe: el DDL de MariaDB no es transaccional y debe poder reintentarse.
exports.up = async function(knex) {
  const columna = async (nombre, crear) => {
    if (!(await knex.schema.hasColumn('encuesta', nombre))) await knex.schema.alterTable('encuesta', crear);
  };
  // 'no' por defecto: las encuestas existentes no reciben comentarios sin que su creador lo decida
  await columna('comentarios', (t) => t.enu('comentarios', ['no', 'publicos', 'registrados']).notNullable().defaultTo('no'));
  await columna('retirada', (t) => t.boolean('retirada').notNullable().defaultTo(false));
  await columna('retirada_motivo', (t) => t.string('retirada_motivo', 500).nullable());

  const tabla = async (nombre, crear) => {
    if (!(await knex.schema.hasTable(nombre))) await knex.schema.createTable(nombre, crear);
  };

  await tabla('comentario', (t) => {
    t.increments('id').primary();
    t.integer('id_encuesta').unsigned().notNullable();
    t.string('id_usuario', 255).notNullable();
    t.string('autor_nombre', 255).notNullable();
    t.string('autor_email', 255).nullable();
    t.text('texto').notNullable();
    t.enu('estado', ['visible', 'oculto', 'eliminado']).notNullable().defaultTo('visible');
    t.string('motivo', 500).nullable();
    t.datetime('fecha_creacion').notNullable().defaultTo(knex.fn.now());
    t.foreign('id_encuesta').references('id_encuesta').inTable('encuesta').onDelete('CASCADE');
    t.index(['id_encuesta', 'estado']);
    t.index('id_usuario');
  });

  // Sin claves foráneas en las tablas que siguen: deben sobrevivir al borrado de lo que describen
  await tabla('denuncia', (t) => {
    t.increments('id').primary();
    t.enu('tipo', ['encuesta', 'comentario']).notNullable();
    t.integer('id_encuesta').unsigned().notNullable();
    t.integer('id_comentario').unsigned().nullable();
    t.string('categoria', 40).notNullable();
    t.text('detalle').nullable();
    t.string('contacto', 255).nullable();
    t.string('id_usuario', 255).nullable();
    t.enu('estado', ['pendiente', 'aceptada', 'rechazada']).notNullable().defaultTo('pendiente');
    t.string('resolucion', 500).nullable();
    t.datetime('fecha_creacion').notNullable().defaultTo(knex.fn.now());
    t.datetime('fecha_resolucion').nullable();
    t.index('estado');
  });

  await tabla('aceptacion_reglamento', (t) => {
    t.increments('id').primary();
    t.string('id_usuario', 255).notNullable();
    t.string('version', 20).notNullable();
    t.datetime('fecha').notNullable().defaultTo(knex.fn.now());
    t.unique(['id_usuario', 'version']);
  });

  await tabla('sancion', (t) => {
    t.string('id_usuario', 255).primary();
    t.string('motivo', 500).notNullable();
    t.datetime('fecha').notNullable().defaultTo(knex.fn.now());
  });

  // Se completa solo por consola del servidor (scripts/admin.js). Guarda un correo o un id de cuenta.
  await tabla('administrador', (t) => {
    t.string('identificador', 255).primary();
    t.datetime('fecha_alta').notNullable().defaultTo(knex.fn.now());
  });

  await tabla('registro_legal', (t) => {
    t.bigIncrements('id').primary();
    t.string('fecha', 30).notNullable(); // ISO 8601 en UTC, tal como entra en el hash
    t.string('evento', 60).notNullable();
    t.integer('id_encuesta').unsigned().nullable();
    t.integer('id_comentario').unsigned().nullable();
    t.string('id_usuario', 255).nullable();
    t.text('datos', 'mediumtext').notNullable(); // JSON completo del evento
    t.string('hash_anterior', 64).notNullable();
    t.string('hash', 64).notNullable();
    t.index('id_encuesta');
    t.index('id_usuario');
    t.index('fecha');
  });

  // Una sola fila: serializa las escrituras de la cadena de hashes
  await tabla('registro_ancla', (t) => {
    t.integer('id').primary();
    t.string('hash', 64).notNullable();
  });
  await knex('registro_ancla').insert({ id: 1, hash: '0'.repeat(64) }).onConflict('id').ignore();
};

// ADVERTENCIA: borra comentarios, denuncias y el registro legal. En producción no revertir.
exports.down = async function(knex) {
  for (const t of ['registro_ancla', 'registro_legal', 'administrador', 'sancion', 'aceptacion_reglamento', 'denuncia', 'comentario']) {
    await knex.schema.dropTableIfExists(t);
  }
  for (const c of ['comentarios', 'retirada', 'retirada_motivo']) {
    if (await knex.schema.hasColumn('encuesta', c)) await knex.schema.alterTable('encuesta', (t) => t.dropColumn(c));
  }
};
