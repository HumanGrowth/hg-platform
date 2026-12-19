# ADR-0019 · Registros de pantalla y dinámicas de units

- **Estado:** aceptado (2026-12-03). Modelo de la Fase 3: opción A, tabla genérica
- **Fecha:** 2026-12-02
- **Autores:** equipo de producto

## Contexto

Las units se veían como plantillas: cada bloque pintaba la pantalla con un color plano según `presentation.tone`. El
design system v1 retiró el verde y el naranja como fondo dominante. Además, contenido ya escribe dinámicas que la
plataforma no soporta y no había forma de saber si una unit se entiende o sirve.

Restricciones: los bloques son modulares (cantidad y orden varían), el contenido manda (sin dato no hay cifra), las
units publicadas no pueden romperse y toda tabla con datos de usuario lleva `org_id` y RLS (ADR-0001).

## Decisión: lo implementado en las fases 1 y 2

1. **Cuatro registros de pantalla**: `aire` (leer), `dato` (recordar una cifra), `vidrio` (tocar, elegir, escribir) y
   `pausa` (pensar, siempre oscuro). Los elige una función pura en `components/modulos/stage/registers.ts`.
2. **Un escenario común** (`UnitStage`): fija `data-theme` en su subárbol y usa `AmbientBackdrop` con el primer blob en
   el color de la dimensión. `presentation.tone` no cambia de contrato: ahora elige tema y luz, nunca un fondo plano.
3. **Units sin tags**: van por las mismas plantillas, con la plantilla auto-detectada desde el cuerpo y sobre el
   escenario, sin flag (W3-09). La vista clásica (`TextBlockView`) se retiró.
4. **Cierre**: `learning_units.closing_message` es texto escrito por el equipo, sin AI. La síntesis personalizada
   sigue siendo el punto de entrada de AI #3, apagado.
5. **Feedback de contenido sin `user_id`** (`unit_content_feedback`): dos booleanos y un comentario opcional.
   `respondent_hash` es un HMAC de persona + unit canónica. `org_id` está solo para RLS y no se reporta. Lo ve
   únicamente superadmin, agregado por unit.
   - **Límite:** es un seudónimo, no anonimato absoluto. Quien tenga el secreto y los ids de usuario puede recalcular
     el hash. El secreto vive en la configuración, sin valor por defecto: sin él, el endpoint responde 503.
   - Rotar el secreto permite que una persona vuelva a responder como si fuera nueva.
   - Bajo el comentario libre, un aviso: «No incluyas nombres de personas.» Sin revisión previa.
6. **Importador**: los campos editoriales inválidos se descartan con aviso; un `type` desconocido hace fallar esa unit
   con un error que dice la posición. Contrato en `docs/learning-units/unit-json-contract.md`.

## Propuesta: Fase 3 (dinámicas, Respiro y mini juegos)

Nombres y campos son los que ya usa contenido en `borrador_dinamicas.json`.

| `type` | Qué hace | Campos de contenido | Respuesta que se guarda |
|---|---|---|---|
| `commitment` | «Si pasa esto, hago esto» | `if_options` (2–4), `then_options` (2–4), `allow_custom` | El par elegido, en `saved_tips` con `source="commitment"` |
| `predict_reveal` | Predecir un porcentaje y ver el dato real | `question`, `value` (0–100), `explanation`, `citation` | La predicción, sin nota |
| `scenario` | Situación y consecuencia de cada opción | `situation`, `character`, `options[{text, consequence}]` (2–4) | Opción elegida |
| `sort_cards` | Clasificar tarjetas en dos grupos | `labels` (2), `cards[{text, answer, explanation}]` (3–8) | Respuestas, con nota |
| `reframe` | Marcar palabras que cierran y reescribir | `sentence`, `flagged_words`, `tags`, `example` | Palabras + texto, privado |
| `dialogue` | Conversación con guion fijo, sin AI | `character`, `turns[{line, replies[{text, reaction, note}]}]` (≤ 4) | Respuestas elegidas |
| `perspective` | El caso desde el otro lado | `message`, `from`, `emotions` (4–6), `max_pick`, `lesson` | Emociones elegidas |
| `spectrum` | Ubicarse entre dos extremos | `question`, `left`, `right`, `note` | Valor 0–100 con fecha, historial privado |
| `teach_back` | Explicar la idea en una frase | `prompt`, `max_chars` (140), `key_ideas` (2–3), `model_answer` | Texto privado. Ideas detectadas por coincidencia de palabras, sin AI |
| `respiro` | Pausa guiada | `kind`: `breath` (`pattern`: `box`, `double_sigh`, `slow`; `cycles` 2–6), `contemplation` (`question`, `seconds` 30–120, `audio_url`), `grounding` (`steps`), `rehearsal` (`steps[{title, prompt}]`) | Solo completitud. Nunca `required` |
| `game` | Mini juego | `mechanic`: `sort` (`categories` 2–4, `cards[{text, answer, explanation}]`), `associate` (`rounds[{clues, answer, accept_variants, hint}]` o `pairs[{left, right}]`), `allocate` (`total`, `options`, `reference` con fuente); `title`, `timed` | Mejor marca propia por juego |

Respiro y juegos son siempre opcionales, sin promesas de salud ni de agilidad mental y sin rankings. El reloj es
opcional y no se muestra en Paz interior.

### Modelo de datos (decidido: opción A)

**Opción A · tabla genérica (recomendada).** `interactive_blocks` (`id`, `type`, `config JSONB`), validada al escribir
por una unión discriminada de Pydantic, e `interactive_block_responses` (`org_id`, `user_id`, `unit_block_id`,
`payload JSONB`, fechas, RLS `tenant_isolation`) solo para los tipos que guardan algo.

**Opción B · una tabla por tipo.** El patrón actual de `BLOCK_TYPE_TO_MODEL`.

| | A · genérica | B · por tipo |
|---|---|---|
| Migraciones | 1 | Hasta 11, más las de respuestas |
| Agregar un tipo | Schema, componente y valor del enum | Además modelo, migración y código de lectura |
| Restricciones en la base | Solo `type` y existencia; la forma la valida Pydantic | Columnas tipadas y checks |
| Cambiar la forma de un tipo | Código, más una migración de datos si ya hay contenido | Migración de esquema |
| Consultar respuestas | Sobre JSONB | Columnas |
| RLS de respuestas | Una política | Una por tabla |

Se recomienda A: el contenido es de solo lectura para la app, entra por un único camino ya validado (el importador y el
CMS) y las formas van a cambiar mientras se aprende qué dinámicas funcionan. El costo es que una escritura directa en la
base puede dejar un `config` inválido. Se mitiga validando también al leer: un bloque inválido muestra un error discreto y
no rompe el player. Si un tipo necesita consultas pesadas, se puede mover a su tabla más adelante.

En los dos casos `unit_block_type` es un enum de Postgres: sumar valores exige migración, y quitarlos no es directo en el
`downgrade`.

### Formas precisadas al implementar (UR-10 a UR-14)

La tabla de arriba fija nombres y campos. Donde dejaba lugar a dudas, se eligió lo más simple; estas formas quedaron
confirmadas (2026-12-18). El detalle y los límites están en `docs/learning-units/unit-json-contract.md`.

- `answer` de `sort_cards` y del juego `sort`: índice del grupo, desde 0.
- `allocate.reference`: `{values, source}`, con un número por opción que suma `total`. La marca es el porcentaje de
  coincidencia con la referencia.
- `associate` con pares: la marca son los intentos (menos es mejor), jugando de memoria o con las cartas a la vista.
- `reframe.tags`: nombre del patrón de la frase. Se muestra junto a las palabras marcadas.
- `teach_back.key_ideas`: una idea aparece con la mitad de sus palabras de 4 letras o más. Orienta, no impide guardar.
- `commitment`: un pendiente por bloque en el plan de acción. Repetirlo lo reescribe, salvo que ya esté hecho.
- El reloj de un juego no se guarda.

### De borrador a unit

Cuando un tipo se implementa, contenido mueve ese bloque de `borrador_dinamicas.json` a `unit.json`. Opcional: un script
que los fusione según `insert_after_position`.

### Privacidad

- `spectrum`, `reframe` y `teach_back` son privados de la persona, igual que la reflexión.
- Nada de la Fase 3 llega a líderes, RRHH ni a Hugie sin una decisión aparte.
- Respiro no guarda respuestas, solo completitud. La mejor marca de un juego la ve solo la persona.

## Alternativas consideradas

- **Feedback con `user_id`**: más simple, pero identifica a quien critica el contenido y sesga las respuestas.
- **Feedback sin ninguna identificación**: más anónimo, pero permite votos duplicados y no deja cambiar la respuesta.
- **Saltear con aviso un `type` desconocido**: la unit quedaría distinta de lo que escribió el equipo, sin que nadie lo
  note.
- **Mantener el look nuevo detrás de un flag global o por empresa**: dos looks en paralelo, con su propio test de
  regresión, para units que las plantillas ya cubren (citas, checklist persistente, dato destacado y guardar tip).

## Consecuencias

- **Positivas:** una sola forma de dibujar pantallas; contenido puede decidir qué actualizar con datos; el importador deja
  de perder campos en silencio.
- **Negativas / riesgos:** sin flag no hay vuelta atrás rápida al look anterior para las units sin tags (se vuelve con
  un revert); el comentario libre puede traer nombres de
  personas pese al aviso; el texto sobre el escenario usa tokens propios para llegar a AA y hay que mantenerlos junto al
  design system.
- **Trabajo de seguimiento:** configurar `CONTENT_FEEDBACK_SECRET` en
  producción antes de publicar.

## Decisiones abiertas

1. ~~Modelo de datos de la Fase 3~~: opción A, aprobada con el ADR (2026-12-03).
2. ~~Si las dinámicas cuentan para el requisito de publicación «al menos un quiz o reflexión obligatorios»~~: no
   cuentan (2026-12-17).
3. ~~Guardar el historial de `spectrum` y la mejor marca de juegos~~: se guardan y solo los ve la persona (2026-12-17).
4. ~~Mantener `respondent_hash` o pasar a feedback sin ninguna identificación~~: se mantiene `respondent_hash`
   (2026-12-18).
5. ~~Aviso bajo el comentario libre, o revisión previa, por si contiene nombres~~: aviso, sin revisión previa
   (2026-12-18).
6. ~~Flag de look v3 para todas las empresas a la vez o por empresa~~: sin flag, el look nuevo es el único (2026-12-18).
7. Voz para el audio de `contemplation`: pospuesta, Wave 3 no usa audio.
8. Criterio legal sobre `org_id` en la tabla de feedback. Pendiente; no bloquea.

## Fuera de alcance

- Revisión del compromiso a los 7 días: cruza con el tope semanal de avisos (ADR-0018).
- «Cómo respondieron otros» en escenarios: agregado anónimo, mínimo 30 respuestas y criterio legal.
- Colección del mosaico en el perfil: es una excepción del design system.
- Registro de ánimo en Respiro: dato sensible, no se implementa.
