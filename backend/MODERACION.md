# Retirar una encuesta (moderación)

Para quien administra el servidor. Las denuncias llegan a: luciano.n.vega@gmail.com.

## Quitar solo la imagen de portada

Si la encuesta puede quedar publicada, hacé el backup y la identificación (pasos 1 y 2), anotá el nombre, quitá la referencia y borrá los cuatro archivos (paso 4):

```sql
SELECT portada FROM encuesta WHERE id_encuesta = 123;
UPDATE encuesta SET portada = NULL WHERE id_encuesta = 123;  -- debe afectar 1 fila
```

Quien creó la encuesta puede volver a subir una imagen; si reincide, retirá la encuesta. Las copias de seguridad, las cachés (hasta 30 días) y las redes sociales pueden conservar la imagen.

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

   **Antes** de borrar, anotá el nombre de la portada: borrar por SQL no elimina los archivos de imagen.

   ```sql
   SELECT portada FROM encuesta WHERE id_encuesta = 123;
   ```

4. **Borrar los archivos de la portada** (si `portada` no era `NULL`). Son cuatro y están en `PORTADAS_DIR` (por defecto, `backend/public/portadas`). Reemplazá `NOMBRE` por el valor anotado:

   ```bash
   ls -l backend/public/portadas/NOMBRE-{full,og,card,mini}.jpg
   rm backend/public/portadas/NOMBRE-{full,og,card,mini}.jpg
   ```

5. **Borrar el gráfico PNG asociado** (el servidor lo genera al votar), solo ese archivo:

   ```bash
   ls -l backend/public/graficos/grafico_encuesta_123.png
   rm backend/public/graficos/grafico_encuesta_123.png
   ```

6. Anotar fecha, id y motivo, y responder a quien denunció. No se guarda la IP de nadie: no hay forma de identificar a quien creó una encuesta anónima.
