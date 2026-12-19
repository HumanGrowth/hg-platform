# Contrato de `unit.json`

Archivo de contenido de cada unidad, en su carpeta de Drive. Es la fuente de verdad: el importador
(`hg.scripts.sync_units_from_drive`) lo lee, lo normaliza y lo escribe en la base. No cambies nombres de campo sin
avisar al equipo de contenido.

Recorrido: `sync_units_from_drive` → `sanitize_unit_json` → `assemble_unit_dict` → `upsert_unit_from_dict` (alta) o
`update_unit_in_place` (actualización que conserva el progreso).

## Unidad

| Campo | Regla |
|---|---|
| `slug` | Obligatorio. Minúsculas, números y guiones |
| `title` | Obligatorio, hasta 200 caracteres |
| `dimension_code` | `CP`, `PR`, `RE`, `SA`, `PI` o `ES`. Si la carpeta o el MP4 traen el código, mandan ellos |
| `level_code`, `pillar_code`, `unit_number` | Igual: manda el nombre de la carpeta. `GENERAL` pasa a L1 |
| `competency_code` | `C1` a `C5`. Otro valor queda en `null`, con aviso |
| `estimated_duration_seconds` | Entero |
| `narrative_tone` | `active`, `contemplative`, `analytical` o `warm` |
| `keywords` | Lista de hasta 20 textos |
| `title_emphasis` | Hasta 40 caracteres. Fragmento **exacto** del título que va en color de acento |
| `closing_message` | Hasta 400 caracteres. Despedida de Hugie. Admite `{nombre}` y un acento `==así==` |
| `blocks` | Lista ordenada. La cantidad y el orden varían por unidad |

`narrative_tone`, `keywords`, `title_emphasis` y `closing_message` inválidos **se descartan con aviso**: no tiran la
unidad. Al actualizar, si el campo no viene se conserva lo que ya tenía; si viene en `null`, se borra.

## Bloques

La clave del tipo es `type` (no `block_type`); `required` es `true` si no viene.

| `type` | Campos |
|---|---|
| `video_intro`, `video_teaching`, `video_closing` | `duration_seconds`, `eyebrow_label`, `subtitle_url`, `transcript_text`. Es un espacio: la URL del video la pone el importador con los MP4 de la carpeta, en orden. Un espacio sin MP4 se descarta |
| `text_context`, `text_evidence`, `text_solution`, `text_reflection` | `body` (obligatorio), `eyebrow`, `citation`, `hero_stat`, `checklist_items` (hasta 5), `applies_to`. `text_solution` admite `requires_evidence_position` |
| `quiz_recall` | `questions`, cada una con su `type`: `single_choice`, `multiple_choice`, `true_false`, `ordering`, `matching` o `fill_blank` |
| `reflection_write` | `prompt` (obligatorio), `min_chars`, `max_chars`, `example` |

Los bloques de texto aceptan **tags de presentación planos**: `template`, `tone`, `format`, `accent`, `motif`,
`emphasis_level`, `pull_quote` y `cta`. Un valor inválido se ignora con aviso.

`template` admite `editorial`, `stat`, `quote`, `tip`, `steps`, `contrast`, `recap` y `model`. Las tres últimas
llevan sus campos también planos en el bloque. Si falta un campo que la plantilla necesita, el bloque se ve como
`editorial` con su `body`, que siempre es obligatorio. Cada campo se valida por separado: uno fuera de límite se
ignora con aviso y no tira la unidad.

| `template` | Campos | Cómo se ve |
|---|---|---|
| `contrast` | `left` y `right` (obligatorios, hasta 160), `left_label` y `right_label` (hasta 30) | Titular `>>` del `body`, los dos lados enfrentados con un «≠» y el resto del `body` como conclusión. Registro aire |
| `recap` | `items` (obligatorio, 2 a 4 de hasta 24), `emphasis` (índice en `items`, 0 a 3) | Las palabras numeradas en grande, la de `emphasis` en acento, y el `body` debajo. Registro dato; con `tone: "charcoal"`, versión oscura (pausa) con acento ámbar |
| `model` | `text` (obligatorio, hasta 400), `speaker` (hasta 40), `marks` (0 a 4 de hasta 30) | Titular `>>`, quién habla, `text` en oraciones numeradas con `marks[i]` debajo de la oración i, y el resto del `body`. Registro aire |

En `model`, `text` se parte por línea si trae saltos; si no, por fin de oración. Las marcas que sobran no se
muestran, y un `emphasis` fuera de `items` no resalta ninguna palabra.

```json
{ "type": "text_context", "template": "recap", "tone": "charcoal", "eyebrow": "Para recordar",
  "items": ["Leer", "Anclar", "Proponer"], "emphasis": 2,
  "body": "El cambio se elige mejor cuando se ve venir." }
```

Las cifras y fuentes salen siempre del JSON. La plataforma no inventa datos: sin dato, no hay cifra.

## Qué se ignora

- En los videos: `video_id`, `youtube_video_id`, `video_url_or_id`, `internal_video_id` y cualquier otra referencia
  que no sea una URL final.
- `keywords` a nivel de bloque: no hay dónde guardarlo.
- Cualquier clave que no esté en este documento.
- El archivo `borrador_dinamicas.json`, completo.

## Dinámicas

Van en `unit.json` como cualquier bloque, con sus campos planos junto a `type`, `required` y `eyebrow` (opcional, hasta
60 caracteres). A diferencia de los tags de presentación, un campo mal formado **hace fallar la unidad**: el mensaje
dice la posición, el campo y el motivo. Las claves que no están en la tabla se ignoran.

Las dinámicas no cuentan para publicar: la unidad necesita igual al menos un `quiz_recall` o `reflection_write`
obligatorio. `respiro` y `game` son siempre opcionales, aunque digan `"required": true`.

| `type` | Campos |
|---|---|
| `respiro` | `kind` y los campos de ese `kind` (tabla de abajo). Siempre opcional; no guarda respuestas |
| `sort_cards` | `labels`: exactamente 2, hasta 80 caracteres; `cards`: 3 a 8 tarjetas `{text, answer, explanation}`. `answer` es el **índice** en `labels`: `0` o `1` |
| `game` | `mechanic`, `title` (hasta 80), `timed` (opcional, `false`) y los campos de la mecánica. Siempre opcional; guarda solo la mejor marca propia |
| `commitment` | `if_options` y `then_options`: 2 a 4 textos cada una; `allow_custom` (opcional, `false`) suma «Escribir el mío». Se guarda en el plan de acción |
| `predict_reveal` | `question`, `value` (0 a 100), `explanation` y `citation` completa, obligatoria |
| `scenario` | `situation`, `character` (opcional), `options`: 2 a 4 `{text, consequence}`. Sin respuesta correcta ni nota |
| `perspective` | `message`, `from`, `emotions` (4 a 6), `max_pick` (cuántas se pueden elegir), `lesson` |
| `spectrum` | `question`, `left`, `right` (hasta 80 cada uno), `note` (opcional). Guarda un historial que solo ve la persona |
| `dialogue` | `character`, `turns`: 1 a 4 `{line, replies}`, con 2 a 4 `replies` `{text, reaction, note}`. Guion fijo: la respuesta cambia la reacción, no el turno siguiente |
| `reframe` | `sentence`; `flagged_words`: 1 a 8 palabras o frases que aparecen tal cual en `sentence`; `tags` (opcional, hasta 6): nombre del patrón, por ejemplo «Generalizar»; `example` (opcional) |
| `teach_back` | `prompt`, `max_chars` (60 a 280, por defecto 140), `key_ideas` (2 o 3, cortas), `model_answer` |

Largo máximo: 300 caracteres por texto; 600 en `situation`, `message`, `lesson` y `explanation`.

**`respiro`**

| `kind` | Campos |
|---|---|
| `breath` | `pattern`: `box` (4·4·4·4), `double_sigh` (dos inhalaciones y una exhalación larga) o `slow` (5,5 por minuto); `cycles`: 2 a 6 |
| `contemplation` | `question` (hasta 300, admite un acento `==así==`), `seconds`: 30 a 120, `audio_url` opcional (`https`) |
| `grounding` | `steps`: 3 a 5 textos. Se muestran en cuenta regresiva: con cinco, 5-4-3-2-1 |
| `rehearsal` | `steps`: 2 o 3 pasos `{title, prompt}` |

La plataforma solo agrega la nota de mareo en `breath`. El resto del texto, sin promesas de salud, lo pone el contenido.

**`game`**

| `mechanic` | Campos |
|---|---|
| `sort` | `categories`: 2 a 4; `cards`: 3 a 12 tarjetas `{text, answer, explanation}`, con `answer` como índice en `categories` desde `0` |
| `associate`, palabra puente | `rounds`: 1 a 8 `{clues, answer, accept_variants, hint}`, con 2 a 4 `clues`. `accept_variants` y `hint` son opcionales. Se compara sin mayúsculas, acentos ni puntuación |
| `associate`, pares | `pairs`: 3 a 6 `{left, right}`. Va `rounds` o `pairs`, nunca los dos. La marca son los intentos: menos es mejor |
| `allocate` | `total` (2 a 1000), `options` (2 a 6 textos), `reference`: `{values, source}`, con un número por opción que sume `total` y la fuente obligatoria |

Con `timed`, el reloj se puede apagar y no se muestra en Paz interior. El tiempo no se guarda.

**`teach_back`:** una idea de `key_ideas` se marca como detectada cuando aparece al menos la mitad de sus palabras de 4
letras o más, sin importar mayúsculas ni acentos. No usa AI ni da nota: conviene escribir ideas de 1 a 3 palabras.

### Dinámicas que todavía no existen

Hoy están implementadas todas las del ADR-0019. Una nueva va en `borrador_dinamicas.json`, en la carpeta de la unidad,
nunca en `unit.json`. Un `type` desconocido o sin implementar en `unit.json` **hace fallar esa unidad** con un mensaje
que dice cuál es y en qué posición está. Cuando la plataforma implemente el tipo, su contenido pasa a `unit.json`.

## Ejemplo válido

```json
{
  "slug": "hg-cp-l1-p1-014-elegi-tu-foco",
  "title": "Elegí tu foco",
  "title_emphasis": "tu foco",
  "dimension_code": "CP",
  "level_code": "L1",
  "pillar_code": "P1",
  "unit_number": 14,
  "competency_code": "C1",
  "estimated_duration_seconds": 300,
  "narrative_tone": "warm",
  "keywords": ["foco", "prioridades"],
  "closing_message": "Bien, {nombre}. Esta semana elegí ==una sola prioridad== y protegela.",
  "blocks": [
    {
      "type": "video_intro",
      "duration_seconds": 62,
      "eyebrow_label": "VIDEO 1",
      "subtitle_url": "https://cdn.humangrowth.io/subtitulos/elegi-tu-foco.vtt",
      "transcript_text": "Transcripción del video."
    },
    {
      "type": "text_context",
      "eyebrow": "LA SITUACIÓN",
      "body": ">> Hacés mucho y ==avanzás poco==.\n\nNo es falta de esfuerzo: es falta de foco.",
      "template": "editorial",
      "tone": "cream"
    },
    {
      "type": "text_solution",
      "eyebrow": "PROBÁ ESTO",
      "body": "Antes de empezar el día:",
      "checklist_items": [
        { "title": "Elegí una prioridad", "detail": "Una sola." },
        { "title": "Bloqueá una hora" }
      ],
      "template": "steps",
      "tone": "charcoal"
    },
    {
      "type": "reflection_write",
      "prompt": "¿Qué vas a dejar para mañana?",
      "min_chars": 30,
      "max_chars": 500
    }
  ]
}
```
