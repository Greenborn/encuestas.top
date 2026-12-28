# Moderación

Criterios y plazos: `frontend/public/reglamento.html` (publicado en `/reglamento.html`).

## Designar moderadores (por SSH)

Desde tu máquina, con la configuración de `deploy/deploy.config.json`:

```bash
./deploy/admin.sh agregar correo@gmail.com   # o el id de la cuenta
./deploy/admin.sh listar
./deploy/admin.sh quitar correo@gmail.com
```

Dentro del servidor: `cd backend && NODE_ENV=production npm run admin -- agregar correo@gmail.com`.

Al ingresar con esa cuenta aparece **Moderación** en el menú (`/#/moderacion`): denuncias, ocultar o restaurar comentarios, suspender autores y retirar o restaurar encuestas. Retirar no borra nada; es la vía normal.

## Registro legal

Tabla `registro_legal`: solo se agregan filas, encadenadas por hash. No incluye votos.

Cada voto guarda su IP en `voto_encuesta.ip` (se borra con la encuesta; los votos anteriores no la tienen). Para revisar abusos:

```sql
SELECT ip, COUNT(*) AS votos FROM voto_encuesta WHERE id_encuesta = 123 GROUP BY ip ORDER BY votos DESC;
```

```bash
./deploy/admin.sh verificar                         # integridad de la cadena
./deploy/admin.sh exportar --encuesta 123 > r.json  # ante un oficio judicial
./deploy/admin.sh purgar --antes 2027-01-01         # muestra; borra con --confirmar (mínimo 3 años)
```

- La cadena detecta cambios fila por fila, pero quien tenga acceso total a la base puede rehacerla. Guardá cada tanto una exportación fuera del servidor.
- El puerto solo se registra si el proxy lo envía. En nginx: `proxy_set_header X-Real-Port $remote_port;` (sirve para identificar a alguien detrás de CGNAT).
- No purgues filas vinculadas a un reclamo o causa abierta.

# Borrado definitivo de una encuesta (por SQL)

Usalo solo si hay obligación de eliminar (orden judicial o material que no se puede conservar en el sitio). En lo demás, retirala desde el panel.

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

6. Anotar fecha, id y motivo, y responder a quien denunció. La publicación queda en el registro legal (con IP) para las encuestas creadas desde esta versión; las anteriores no tienen ese dato.
