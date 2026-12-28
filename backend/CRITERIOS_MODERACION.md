# Criterios de moderación (manual interno)

Para quienes moderan. El reglamento público es `frontend/public/reglamento.html` (`/reglamento.html`); la parte técnica (alta de moderadores, registro legal, borrado) está en `MODERACION.md`. Versión 2026-12-28. No reemplaza el asesoramiento de un abogado: ante una duda seria, una causa o un oficio, consultá.

## 1. Cómo decidir

1. **¿Hay riesgo para una persona o un menor?** Actuá ya y pasá a la sección 5.
2. **¿La ilicitud se ve a simple vista?** Ocultá o retirá. No hace falta orden judicial.
3. **¿Incumple claramente el reglamento?** Ocultá o retirá.
4. **¿Es opinable** (hay que probar si algo es cierto, o ponderar honor contra interés público)? No decidas por gusto: escuchá a las partes si podés; puede requerirse orden judicial o administrativa.
5. Opinión, crítica o humor que no encaja en lo anterior: se deja.

La guía es «Rodríguez, María Belén c/ Google» (CSJN, 28/10/2014, Fallos 337:1174), consid. 17 y 18. Trata sobre buscadores y el consid. 18 es *obiter dictum*; aplicarlo a este sitio es una analogía prudente. Como manifiestas menciona: pornografía infantil; datos que faciliten o instruyan delitos; peligro para la vida o la integridad; apología del genocidio, el racismo o la discriminación; incitación a la violencia; frustrar investigaciones secretas; lesiones contumeliosas al honor; montajes notoriamente falsos; violaciones graves y claras a la privacidad. En lo opinable, exige notificación judicial o administrativa.

Desde que llega la denuncia hay conocimiento: no la dejes sin mirar. Las pendientes se listan de la más antigua a la más nueva.

## 2. Plazos

| Caso | Plazo desde que lo conocemos |
|---|---|
| Ilicitud manifiesta | Lo antes posible; máximo 24 horas |
| Incumplimiento claro | 3 días hábiles |
| Ilicitud dudosa | Respuesta en 5 días hábiles |
| Descargo (se presenta hasta 10 días corridos) | Respuesta en 5 días hábiles |
| Acceso a datos personales (Ley 25.326, art. 14) | 10 días corridos |
| Rectificación o supresión (art. 16) | 5 días hábiles |
| Orden judicial o de autoridad | El que fije la orden |

El sistema no controla plazos ni manda respuestas. Revisá el panel todos los días y, en veda electoral, varias veces por día.

## 3. Acciones del panel (`/#/moderacion`)

Toda acción exige escribir antes el **motivo** (queda en el registro legal). No pongas en el motivo datos de quien denunció ni datos sensibles.

| Acción | Dónde | Efecto |
|---|---|---|
| Ocultar comentario | Denuncias o Comentarios | Deja de verse; su autor lo sigue viendo con el motivo |
| Restaurar comentario | Comentarios | Vuelve a verse |
| Suspender / Rehabilitar autor | Comentarios | No puede comentar ni proponer opciones; ve el motivo al intentar comentar. No impide votar ni crear encuestas |
| Retirar encuesta | Denuncias, o Encuestas retiradas (por número) | Nadie la ve ni puede votar, comentar, denunciar ni borrarla, tampoco su creador. La portada deja de servirse. No borra nada |
| Restaurar encuesta | Encuestas retiradas | Vuelve todo |
| Cerrar como aceptada / Rechazar | Denuncias | Solo cierra la denuncia: **no oculta ni retira nada** |
| Verificar el registro legal | Encabezado | Comprueba la cadena de hashes |

Orden habitual: primero ocultar o retirar, después cerrar la denuncia (cada paso pide motivo de nuevo).

**Lo que el panel no hace:**

- Avisar a quien denunció o al creador de una encuesta retirada: si hay correo, escribile vos.
- Quitar o editar una sola opción: retirá la encuesta, o pedí al creador que la edite (no alcanza para un caso urgente).
- Quitar solo la portada: se hace en el servidor (`MODERACION.md`).
- Suspender a quien solo propuso opciones y nunca comentó.
- Moderar un comentario que su autor ya borró (el texto queda en el registro).
- Mostrar direcciones IP.
- Borrar el gráfico PNG de resultados de una encuesta retirada: si expone contenido ilícito, revisalo en `backend/public/graficos/`.

## 4. Casos y ejemplos

| Ejemplo | Decisión |
|---|---|
| «Ese intendente gestiona pésimo» | Se deja: crítica de interés público |
| «El concejal X se robó la plata de la obra» | Dudoso: imputa un delito. Pedí sustento; si no hay reclamo ni es un agravio grosero, evaluá contexto. Ante reclamo, respuesta en 5 días hábiles; puede requerirse orden |
| «X es una basura, un enfermo» (sobre una persona identificable) | Ocultar. Si reincide, suspender |
| Repetir una injuria ajena («dicen que Fulana…») | Igual que propia, salvo cita fiel con fuente (CP art. 113) y contexto de interés público |
| «Te voy a esperar a la salida» | Manifiesto: ocultar, suspender, conservar, orientar a la persona a denunciar (CP art. 149 bis) |
| «A los [colectivo] hay que echarlos a patadas» | Manifiesto: ocultar o retirar (Ley 23.592, art. 3, cubre raza, religión, nacionalidad e ideas políticas; el reglamento suma sexo, género, orientación, discapacidad y otras) |
| Encuesta «¿Quién es la más fea del curso?» | Retirar: humilla y puede involucrar menores (Ley 26.061, art. 22) |
| Nombre, foto, escuela o apodo que identifica a un menor en algo que lo afecta | Retirar de inmediato |
| Foto o video íntimo, real o editado, sin consentimiento | Retirar de inmediato, suspender (Ley 26.485, mod. por Ley 27.736). No reenvíes ni copies el material |
| Teléfono, domicilio, DNI o datos de salud de un tercero | Ocultar. Datos sensibles: máximo 24 horas |
| «Soy [persona conocida]» sin serlo, o nombre de cuenta que suplanta | Ocultar y suspender. El nombre viene de Google: no se puede editar |
| Publicación de un chat privado | Ocultar si puede perjudicar (CP art. 155), salvo interés público evidente |
| Link a descarga pirata, uso de marca o foto ajena | Ocultar o retirar ante aviso del titular o si es evidente. Si se discute la titularidad, pedí acreditación |
| Spam, estafas, enlaces maliciosos | Ocultar y suspender |
| Sátira o meme de un funcionario, claramente humorístico | Se deja, salvo que sea montaje que pase por real, contenido sexual o discriminatorio |

### Manipulación de votos

Cada voto guarda la IP (`voto_encuesta.ip`); los votos anteriores a ese cambio la tienen vacía. El panel no la muestra: solo se consulta en la base, por quien administra el servidor y únicamente ante un reclamo o indicio de abuso.

```sql
SELECT ip, COUNT(*) AS votos, MIN(fecha_creacion), MAX(fecha_creacion)
FROM voto_encuesta WHERE id_encuesta = 123 GROUP BY ip ORDER BY votos DESC;
```

Muchos votos desde una IP no prueban fraude (escuelas, oficinas, redes móviles con CGNAT). Si hay patrón automatizado, retirá la encuesta con ese motivo. No copies IP en motivos, respuestas ni correos, y no se las des al creador. La IP del voto no está en el registro legal ni en `exportar`, y se pierde si la encuesta se elimina: ante un reclamo, retirala (así nadie la borra).

### Veda electoral

El art. 71 del Código Electoral Nacional prohíbe encuestas y sondeos preelectorales desde 48 horas antes del inicio hasta el cierre, y encuestas y proyecciones sobre el resultado durante los comicios y hasta tres horas después. Retirá toda encuesta electoral visible (también comentarios que difundan sondeos o bocas de urna) y restaurala pasado el plazo. El art. 128 bis prevé multa de $10.000 a $100.000, pero en el texto consultado remite a los incisos f) y h), que no coinciden del todo con la numeración actual del art. 71: no des montos a usuarios. Antes de cada elección revisá el texto vigente (en diciembre de 2026 se sancionó una reforma electoral; verificá su publicación y si cambió la numeración) y la norma provincial o municipal.

## 5. Cuándo denunciar ante una autoridad

Como regla, un particular **puede** denunciar, no está obligado; igual, en estos casos el criterio del sitio es hacerlo (o asistir a la víctima) sin demora:

| Situación | Canal |
|---|---|
| Peligro inminente | 911 |
| Material de abuso sexual infantil o contacto sexual con menores (CP arts. 128 y 131) | Fiscalía o UFECI (Ministerio Público Fiscal); orientación en Línea 137 |
| Derechos de niñas, niños y adolescentes vulnerados | Línea 102 |
| Violencia de género | Línea 144; la denuncia la decide la persona afectada |
| Amenazas graves, incitación a la violencia, estafas, delitos informáticos | Fiscalía o comisaría |
| Calumnias e injurias | No denunciamos: son de acción privada (CP art. 73), las impulsa la persona afectada |

Con material de abuso sexual infantil: retirá, **no lo descargues, copies ni reenvíes**, anotá número de encuesta o comentario y fecha, y denunciá. No lo borres por SQL salvo que la autoridad lo indique o no pueda conservarse de forma segura; consultá primero.

## 6. Oficios y pedidos de autoridades

1. **Verificá que sea auténtico**: juzgado o fiscalía, causa, firma, y confirmación por un canal oficial que busques vos (no el que figure en un correo dudoso). Un pedido policial o de un abogado particular no es una orden judicial: no entregues datos y consultá.
2. Anotá fecha de recepción y plazo. Si no podés cumplir o la orden es ambigua, contestá en plazo explicándolo. No avises al usuario si la orden pide reserva.
3. **Conservá**: retirá en vez de borrar y no purgues esas filas. En violencia digital contra mujeres, el juez puede ordenar quitar contenido identificado por URL y preservar datos (Ley 26.485, art. 26, mod. por Ley 27.736).
4. **Exportá** solo lo que se pide:
   ```bash
   ./deploy/admin.sh verificar
   ./deploy/admin.sh exportar --encuesta 123 --desde 2027-01-01 --hasta 2027-02-01 > oficio.json
   ```
   `--hasta` excluye ese día. `--usuario` filtra por quién hizo la acción; las moderaciones sobre una cuenta figuran a nombre del moderador. Las IP de votos se sacan por consulta aparte, solo si la orden las pide.
5. Entregá por el medio que indique la orden, nunca por el repositorio ni chats. Guardá copia de la respuesta.

Los pedidos de la propia persona sobre sus datos se responden previa acreditación de identidad y sin revelar datos de terceros. No se suprime lo que hay obligación de conservar o afecta derechos de terceros (Ley 25.326, art. 16, inc. 5).

## 7. Trato parejo

No moderes encuestas o comentarios propios ni casos donde seas parte, si hay otro moderador. No uses lo que ves en el panel (correos) para otra cosa. Mismo criterio para todas las ideas.
