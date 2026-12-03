# Retirar una encuesta (moderación)

Para quien administra el servidor. Las denuncias llegan a: luciano.n.vega@gmail.com.

## Procedimiento

1. **Backup** antes de tocar nada (la contraseña se pide por consola, no la pegues en el comando):

   ```bash
   mysqldump -u USUARIO -p --single-transaction NOMBRE_BASE > backup_$(date +%F_%H%M).sql
   ```

2. **Identificar la encuesta** por el id de su enlace y comprobar que es la correcta:

   ```sql
   SELECT id_encuesta, titulo, modo, fecha_creacion FROM encuesta WHERE id_encuesta = 123;
   SELECT COUNT(*) AS votos FROM voto_encuesta WHERE id_encuesta = 123;
   ```

   Si el primer SELECT no devuelve exactamente una fila, detenete.

3. **Borrar por id, en transacción.** Las opciones y los votos se eliminan en cascada (claves foráneas `ON DELETE CASCADE`), así que alcanza con borrar la fila de `encuesta`:

   ```sql
   START TRANSACTION;
   DELETE FROM encuesta WHERE id_encuesta = 123;
   -- Debe afectar exactamente 1 fila. Si no: ROLLBACK;
   SELECT COUNT(*) FROM voto_encuesta WHERE id_encuesta = 123;  -- debe dar 0
   COMMIT;
   ```

   Nunca ejecutes un DELETE sin `WHERE id_encuesta = ...`. No borres filas de `usuario`.

4. **Borrar el gráfico PNG asociado** (el servidor lo genera al votar), solo ese archivo:

   ```bash
   ls -l backend/public/graficos/grafico_encuesta_123.png
   rm backend/public/graficos/grafico_encuesta_123.png
   ```

5. Anotar fecha, id y motivo, y responder a quien denunció. No se guarda la IP de nadie: no hay forma de identificar a quien creó una encuesta anónima.
