# Prompt para Claude Code — UR: rediseño visual de las units (registros, apertura, cierre con Hugie y feedback de contenido)

> Pegá todo lo que sigue en Claude Code, parado en la raíz de `hg-platform`.
> Modelo y esfuerzo sugeridos: Opus, `/effort high`.
> **Prerrequisito:** `claude-code_DSV_alineacion_design_system.md` terminado y mergeado. Este prompt usa los tokens `dim-*-ink`, `text-link`, `text-accent`, `on-primary`, el anillo de foco y `radius-glass` que agrega DSV; si no existen, pará y avisá.
> Referencias (para Andy, no accesibles desde Claude Code): lienzo «Unidades HG · Nuevo estilo y dinámicas de aprendizaje» y doc «Guía de producción de unidades · JSON y plantillas v3» en claude.ai. Todo lo necesario para implementarlos está especificado acá. **El contrato del `unit.json` de §2.1 es el que ya usa el equipo de contenido: no cambies nombres de campo sin avisar.**
> Versión 2 (2-dic-2026): suma el importador (UR-08), el ADR con todas las dinámicas (UR-09) y la Fase 3 detrás de aprobación (UR-10 a UR-14).

---

## ⚙️ Resume protocol — leer ANTES de tocar código

Tu trabajo en este repo SIEMPRE debe ser recuperable tras una compactación de contexto. Antes de empezar y después de cada `/compact`:

1. **Releé este prompt entero** (vive en `docs/prompts/claude-code_UR_rediseno_units.md`).
2. Verificá el estado real del repo:
   ```bash
   git status
   git log --oneline -10
   docker compose exec backend uv run alembic current
   ```
3. Releé «📌 Estado al iniciar».
4. Buscá la TASK marcada `🟧 IN PROGRESS` y reanudá desde el último criterio sin tildar.

## 🧱 Reglas duras de la sesión

- **Un commit por TASK**, Conventional Commits con prefijo `UR-XX` (`feat(UR-02): …`). Nunca mezcles TASKs ni refactor con cambio de comportamiento.
- **Sub-commits** `wip(UR-XX): partial — <qué>` si una TASK supera ~25 min o ~10 archivos.
- **Editá ESTE archivo al avanzar:** `[ ]` → `[x]`, TASK `🟧 IN PROGRESS` / `✅ DONE`, y commiteá ese cambio con el código.
- **No avances** a la siguiente TASK sin la actual `✅ DONE`, con tests pasando y commit hecho.
- **Si te bloqueás**, anotá el bloqueo debajo de la TASK y pasá a la siguiente. **No inventes decisiones de producto**: listalas en el reporte final.
- Branch: `feat/UR-rediseno-units` (nunca `main`). Si el working tree está sucio al empezar, avisá antes de crear la rama.

## 📌 Estado al iniciar (actualizar antes de cada run)

- Último commit firme: `7a0023d` — merge de #181 (DSV en `main` por #180)
- Migraciones aplicadas (head): `<id>`
- Tests pasando: `frontend 725/725 · backend: CI de #180 en verde`
- TASKs completas en este prompt: ver tabla al final
- Decisión de Andy (2-dic-2026): las piezas del mosaico se usan al azar, sin pieza fija por dimensión
- Decisiones de producto pendientes: ver §8

---

## 1. Objetivo

Que las units dejen de verse como plantillas y se vean como piezas producidas, aplicando el design system v1 vigente («glass siempre», fondo crema con luces difusas, Anton para titulares, una palabra de acento). Alcance de este prompt:

- **Fase 1 (solo frontend):** sistema de **registros** por pantalla, rediseño de las plantillas de texto, chrome del player y pantalla de apertura.
- **Fase 2 (backend + frontend):** **cierre con Hugie** (texto preestablecido por unit) y **feedback de contenido** (dos booleanos + comentario opcional, asociado a la unit).
- **Fase 2 incluye el importador** (UR-08): que `unit.json` traiga los campos nuevos y deje de perder campos que hoy se descartan.
- **Fase 3 (dinámicas, Respiro y mini juegos):** se especifica en §6. En esta sesión solo se escribe el ADR (UR-09). **UR-10 a UR-14 no se empiezan** hasta que Andy apruebe el ADR-0019 y quede anotado en la tabla de estado de este archivo.

## 2. Contexto obligatorio (leelo antes de tocar código)

- `CLAUDE.md` raíz, `apps/frontend/CLAUDE.md`, `apps/backend/CLAUDE.md`. Invariantes que aplican acá: RLS en toda tabla con datos de usuario (#1), nunca `db.commit()` en handlers (#2), una migración por PR con prefijo de bloque y `downgrade` (#4), contratos sincronizados Pydantic ↔ `lib/types.ts` ↔ `lib/api.ts` (#5), solo tokens del DS, **sin confetti**, `prefers-reduced-motion`, WCAG 2.1 AA.
- Decisiones vigentes (proyecto, `HG_Decisiones_Vigentes`, 24-nov-2026):
  1. **Cada pantalla de una unit es una pieza.** Una unit puede alternar tema crema y oscuro entre pantallas; nunca se mezclan dentro de una misma pantalla.
  2. **El texto corrido va sin tarjeta** («al aire», sobre el fondo con luces). El vidrio se reserva para lo interactivo y el chrome.
  3. **Las cifras y fuentes se justifican en el JSON de cada unit.** El frontend nunca inventa datos: sin dato, no hay cifra.
  4. **Los bloques son modulares**: cantidad y orden varían por unit. Nada en el diseño puede asumir 5 bloques fijos ni un orden.
  5. **Hugie en el cierre: texto preestablecido por unit** (escrito por el equipo, sin AI). La versión personalizada queda para el punto de entrada de AI #3, detrás de flag.
  6. **Feedback de contenido: dos booleanos con íconos** («¿Se entendió?», «¿Te sirve para tu trabajo?») + comentario opcional. **Asociado solo a la unit**, para saber qué contenido es relevante y actualizarlo. Nunca visible para líderes ni RRHH.
  7. **Voz: voseo.** Sin «revolucionario», «desbloqueá tu potencial», emojis ni signos de exclamación en serie.
  8. **Dinámicas aún no soportadas van en `borrador_dinamicas.json`**, en la carpeta de la unit, nunca en `unit.json` (hoy un tipo de bloque desconocido hace fallar la unit entera). Cuando un tipo se implemente, su contenido pasa a `unit.json`.
  9. **Respiro y mini juegos** (Fase 3): siempre opcionales, sin promesas de salud ni de «agilidad mental», sin rankings (solo mejor marca propia), reloj opcional y apagado en Paz interior. Respiro no guarda más que la completitud.
  10. **Fondo de las units = `AmbientBackdrop`** (2-dic-2026): blobs difuminados + halo de cursor, el mismo efecto de `/info`. Sin marca de agua del isotipo y sin `BubbleField`. Es una excepción deliberada al DS v1 (que permite la marca de agua): en la app de aprendizaje no se usa.

### 2.1 Contrato del `unit.json` (el que usa contenido hoy)

- **Unidad:** `slug`, `title`, `dimension_code` (`CP|PR|RE|SA|PI|ES`; manda el nombre de la carpeta), `level_code`, `pillar_code`, `unit_number`, `competency_code`, `estimated_duration_seconds`, `narrative_tone`, **nuevos:** `title_emphasis`, `closing_message`, y `blocks`.
- **Bloques:** clave `type` (no `block_type`) y `required`. Tags de presentación **planos** en el bloque (`template`, `tone`, `format`, `accent`, `motif`, `emphasis_level`, `pull_quote`, `cta`), que `sanitize_presentation` agrupa. Preguntas de quiz con clave `type`. Video declarado como slot (`duration_seconds`, `eyebrow_label`, `subtitle_url`, `transcript_text`); la URL la pone el importador desde los MP4.
- **Pipeline:** `hg/scripts/sync_units_from_drive.py` → `sanitize_unit_json` → `assemble_unit_dict` → `learning_units/services.upsert_unit_from_dict` (crear) o `update_unit_in_place` (actualizar con progreso).

### 2.2 Diseño y código actual

- Design system v1 (tokens ya en `globals.css`, `glass.css`, `tailwind.config.ts`): glass-fill-strong para superficies con texto, glass-edge 1px siempre, radio 22px en superficies grandes, `shadow-glass`, blur 12/18/26 px (nunca ≥30), hover `translateY(-3px)` + glow verde. Verde es el único color de botón. Naranja solo como **una** palabra de acento en titulares ≥24px (en texto chico, `hg-orange-700`). Ámbar nunca como texto sobre crema. Íconos Lucide, trazo 1.8. Con `prefers-reduced-transparency` o `prefers-contrast: more` el vidrio cae a sólido.
- Código actual relevante:
  - `components/modulos/templates/` (`style.ts`, `parts.tsx`, `registry.ts`, `TemplatedTextBlock.tsx`, `Editorial|Stat|Quote|Tip|StepsTemplate.tsx`, `frame-context.tsx`). **Problema de base:** `style.ts` pinta la pantalla completa con `tone` = `cream | green | charcoal | dimension`, que con P1 da un fondo naranja plano. El DS v1 retiró «verde o naranja como fondo dominante».
  - `components/modulos/blocks/BlockScreenLayout.tsx` (`SocialFrame` para bloques con `presentation`; shell clásico sin ella), `TextBlockView.tsx` (look clásico de bloques **sin** `presentation`, con DOM congelado por `__tests__/lu-templates-regression.test.tsx`).
  - `BlockRenderer.tsx` (router por `block_type`), `UnitStoriesPlayer.tsx` y `UnitBackToBackPlayer.tsx` (players), `UnitOpeningScreen.tsx`, `UnitCompletionCard.tsx` (cierre; hoy contiene el `AISoonBadge` del punto de AI #3 y resuelve «siguiente módulo» con `apiGetMyPath`, que **se mantiene**).
  - `components/marketing/HugieOrb.tsx` + estilos `.hugie*` en `globals.css` (orbe oficial v2, cinco estados, ya respeta reduced motion).
  - `app/%5Fshowcase/lu-templates/page.tsx` (showcase de plantillas: actualizalo con cada cambio visual).
  - Backend: `learning_units/models.py` (`UnitBlockType`, `TextBlock.presentation` JSONB), `schemas.py` (`BlockPresentation`, lectura laxa `dict`), `router.py`, `admin_router.py`, `company/grace_policy.py`.

## 3. Paso 0 — Descubrimiento (antes de escribir código)

Resumime en pocas líneas:

- Cuál de los dos players está en uso real en `/modulos/...` (y si el otro es legado), cómo dibujan hoy el progreso y la navegación, y dónde montan `UnitOpeningScreen` y `UnitCompletionCard`.
- Qué hace `TextBlockView` que las plantillas no hacen (checklist que persiste checks, popovers de citas `[n]`, `HeroDataPoint`, `SaveTipButton`, etc.). Esto decide UR-03.
- Cómo se cargan las units desde los JSON de contenido (endpoints de `admin_router.py`, scripts, content hub) y qué schema `*Create` usan. Ahí entran los campos nuevos de la Fase 2.
- Qué campos del `unit.json` se pierden hoy en el camino de §2.1. Según la revisión de Claude (verificalo): `upsert_unit_from_dict` no pasa `narrative_tone` ni `keywords` a `LearningUnitCreate`; `_UNIT_FIELDS` de `update_unit_in_place` tampoco los incluye; `_fill_video_slot` descarta `subtitle_url` y `transcript_text`; `TextBlockCreate` no tiene `keywords` de bloque.
- Cómo se aplica hoy `data-theme` (light/dark) en `glass.css` y si un `data-theme="dark"` anidado en un contenedor funciona por subárbol (lo necesitás para el registro Pausa).
- Cómo está montado `AmbientBackdrop` en `app/(marketing)/layout.tsx` y `StandaloneShell.tsx`, qué clases `fx-*` usa de `globals.css` y qué parte se puede extraer sin tocar marketing.
- Si existen en `public/` las piezas del mosaico (`public/brand/tiles/`) y los hexágonos por dimensión, y con qué nombres.
- Si existe algún helper de PostHog ya cableado (solo para saber; no instrumentar en este prompt).

Si algo de este prompt resulta falso al leer el código, **decilo y adaptá el plan**. No lo resuelvas en silencio.

---

## 4. Fase 1 — Base visual (solo frontend)

### Especificación de los registros

Cada pantalla de una unit usa **uno** de cuatro registros. El material le dice a la persona qué hacer:

| Registro | Uso | Tema | Superficie | Tipografía |
|---|---|---|---|---|
| `aire` | Leer (contexto, editorial, pasos) | crema (default) | **sin tarjeta**: texto directo sobre el escenario | Eyebrow + titular Anton opcional + body Manrope 16–17 px, interlineado 1.55–1.6 |
| `dato` | Una cifra para recordar (evidencia con `hero_stat` o `[[stat:]]`) | crema | sin tarjeta | Cifra Anton muy grande (≈ 150 px en 405 px de ancho; usá la escala fluida `cqmin` existente) en el `-ink` de la dimensión, label Poppins 22 px, fuente al pie |
| `vidrio` | Tocar, elegir, escribir (quiz, reflexión, checklist, feedback) | crema u oscuro | `glass-fill-strong` + `glass-edge` + `shadow-glass`, radio 22 | La de cada componente |
| `pausa` | Pensar o sentir (cita, momento de cierre de una idea) | **oscuro** | sin tarjeta | Una sola idea; cita en Poppins 600 ≈ 29 px con una palabra en ámbar; atribución con un filete dorado de 28×2 px |

**Escenario común (`UnitStage`):** fondo `surface-page` del tema + **`AmbientBackdrop`**, el mismo efecto de las páginas de marketing como `/info`: tres blobs difuminados (verde arriba-izquierda, ámbar a media altura a la derecha, naranja abajo) y un halo ámbar que sigue al cursor. **Sin marca de agua del isotipo y sin `BubbleField`.** **El blob verde toma el hue de la dimensión** (`--dimension-pN`), para que cada unit tenga identidad sin volver a fondos planos. Con `prefers-reduced-transparency`, blobs fuera y fondo sólido.

**Fondo `AmbientBackdrop` (decisión de Andy, 2-dic-2026):**
- **Reutilizá `components/marketing/fx/AmbientBackdrop.tsx` y sus clases `fx-*` de `globals.css`**, no lo reescribas. Si hace falta, extraé lo común a `components/motion/` (por ejemplo, el hook del cursor) **sin cambiar cómo se ven las páginas de marketing**. No uses `BubbleField`.
- **Adaptación a `UnitStage`:** el de marketing es `fixed` y a pantalla completa; en la unit va `absolute` dentro del escenario, con `overflow: hidden` y **siempre detrás del contenido** (`z-index` por debajo de tarjetas y texto, `pointer-events: none`).
- **Tamaño:** los blobs del sitio (520–620 px, blur 80 px) están pensados para un viewport de escritorio. En la unit, escalalos al escenario (como referencia en 405×720: 240–300 px y blur ≈ 48 px) con una variante o CSS vars, no con otro componente.
- **Movimiento:** las pantallas de la unit no hacen scroll, así que el parallax por `--sy` no aplica. Reemplazalo por una **deriva lenta** de cada blob (18–26 s por ciclo, desfasados, unos 15 px). El halo sigue al cursor igual que en marketing: `pointermove` solo con mouse, interpolación ~0,08 por frame en `requestAnimationFrame`, sin re-render de React. En táctil (el caso principal) el halo no se muestra (`hover: none`).
- **Opacidad:** 0,35 en claro (la del sitio). En oscuro y en el registro pausa, 0,24. Nunca bajan el contraste del texto por debajo de AA.
- **Color:** blob A = dimensión de la unit; blob B = ámbar; blob C = naranja (la paleta de `fx-blob-*`).
- `prefers-reduced-motion`: blobs quietos y sin halo. Pestaña oculta o escenario fuera de vista: animación y `requestAnimationFrame` pausados. Solo `transform` y `opacity`.
- El canvas de diseño ya muestra el fondo así (blobs en reposo y el halo en una posición fija, porque el canvas no sigue al cursor).

**Reglas visuales comunes:**
- Un solo titular display (Anton, MAYÚSCULAS, lh 1.02, tracking -0.01em) por pantalla, como máximo.
- Una palabra de acento por titular: naranja `hg-orange` sobre crema, ámbar sobre oscuro. Sale del contenido con el marcador `==palabra==` que ya soporta `lib/markdown/markers`; si no hay marcador, no hay acento (nunca se elige automáticamente).
- Eyebrow del DS: los dos puntos de marca (verde + ámbar, 9 px, gap 5) + label Poppins 12 px 600, tracking 0.08em, en `text-link` (verde ink) o `text-body`.
- «Guardar en mi cuaderno» (`SaveTipButton`) pasa a botón de texto discreto (ícono marcador + label, color `text-link`), alineado a la derecha del pie junto a la fuente. Centrado no hace falta si respeta las tap zones del player (15 % por lado); verificalo.
- Nada de `MosaicBand`/esquinas dentro de la app: el mosaico solo como **pieza ancla** (apertura y colección).

### TASK UR-01 · `UnitStage` y registros — ✅ DONE

- [x] `components/modulos/stage/UnitStage.tsx`: props `theme: "light" | "dark"`, `dimensionCode`, `children`. Aplica `data-theme` al contenedor (si el anidado no funciona, explicá cómo lo resolviste), `AmbientBackdrop` adaptado con el blob A en la dimensión (ver «Fondo `AmbientBackdrop`»). Sin marca de agua ni `BubbleField`. Solo clases estáticas (purge de Tailwind) o CSS vars; nada de hex hardcodeado en componentes.
- [x] `components/modulos/stage/registers.ts`: tipo `UnitRegister = "aire" | "dato" | "vidrio" | "pausa"` y función pura `registerFor(block, resolvedPresentation)` (sin React, testeable).
- [x] Mapeo de compatibilidad de `presentation.tone` existente (**no se cambia el contrato del backend**): `cream` → aire/claro; `charcoal` → pausa/oscuro; `green` → oscuro con el blob verde reforzado; `dimension` → claro con el blob de la dimensión reforzado. **Ningún tono vuelve a pintar el fondo completo con un color plano.** Documentá el mapeo en un comentario de `style.ts`.
- [x] Clases CSS nuevas (si hacen falta) en `glass.css`, comentadas, con fallback de `prefers-reduced-transparency` y `prefers-contrast: more`.
- [x] Tests de `registerFor` y del mapeo de `tone`; test del fondo: el blob A usa la dimensión de la unit; con `prefers-reduced-motion` no se registra el listener de `pointermove` ni el `requestAnimationFrame`; con puntero táctil el halo no se monta; y las páginas de marketing siguen renderizando `AmbientBackdrop` igual que antes (snapshot o test de clases).

> **Notas:** el `data-theme` anidado funciona por subárbol (los tokens se redefinen por selector de atributo); las variantes `dark:` de Tailwind no, por eso dentro del escenario se usan tokens. El texto chico usa tokens propios en `.unit-stage` porque los blobs bajaban el secundario y los acentos de AA. Alpha del blob A: 40 % (55 % reforzado), opacidad 0,35 / 0,24 como pide la spec.

### TASK UR-02 · Plantillas de texto rediseñadas — ✅ DONE

Reescribí el render de las cinco plantillas sobre `UnitStage` (el registry y el auto-detect **no cambian**):

- [x] **Editorial** (`aire`): eyebrow, titular opcional, body grande, sin tarjeta.
- [x] **Stat** (`dato`): cifra Anton enorme en el `-ink` de la dimensión (`dim-*-ink`: en claro `hg-orange-700`, `hg-gold-800`, `hg-green-700`, `#4f6a46`, `hg-slate`, `hg-amber-800`; usá los tokens `dim-*-ink` que agregó DSV, nunca hex inline), label Poppins 22 px, body, filete 1px y pie con «Fuente: …» + guardar. **Sin `hero_stat` ni stat inline, no se dibuja cifra** (cae a Editorial, como hoy).
- [x] **Quote** (`pausa`, oscuro): comillas ámbar grandes (SVG, 64 px), cita Poppins 600 ~29 px, atribución con filete dorado. Bajada opcional en `text-body` del tema oscuro, sin tarjeta.
- [x] **Steps** (`aire`): pasos numerados en círculos verdes de 40 px con número Anton blanco, unidos por una línea vertical punteada salvia (2 px, guiones 4/4); título Poppins 18 px y detalle 14 px. Puede ir en una superficie de vidrio **solo si** los pasos son interactivos (checks persistentes); si es estático, sin tarjeta.
- [x] **Tip** (`aire`): hexágono de la dimensión + acción corta; si es `variant=reflection` mantiene `PracticeChecklist` (que es `vidrio`).
- [x] Respetar `EMPHASIS` fluido y el layout apaisado de `useTemplateFrame` (en desktop con sidebar no puede romperse).
- [x] Contraste AA verificado en los seis colores de dimensión y en ambos temas (dejá la tabla de ratios en el PR).
- [x] Actualizar `app/%5Fshowcase/lu-templates/page.tsx` con las cinco plantillas × claro/oscuro × las seis dimensiones.
- [x] Actualizar tests de `templates/__tests__/` (los snapshots de plantillas **taggeadas** pueden cambiar; explicá el cambio en el commit).

> **Notas:** la cifra baja de escala si el valor es largo («3 de cada 4»). Dialog pasa a portal en <body>: dentro del marco (container-type) un fixed quedaba encerrado. La banda de mosaico (motif=mosaic) ya no se dibuja. Contraste medido en stage-contrast.test.ts.

### TASK UR-03 · Units sin `presentation` (look clásico) — ✅ DONE

Hoy las units sin tags siguen por `TextBlockView` con DOM congelado por el test de regresión. Para que el rediseño llegue a **todas** las units sin romper nada:

- [x] Flag `NEXT_PUBLIC_UNITS_V3_LOOK` en `lib/flags.ts` (default `false`). Con el flag encendido, `BlockRenderer` enruta **todo** bloque de texto por `TemplatedTextBlock` usando el auto-detect; con el flag apagado, comportamiento idéntico al actual.
- [x] Antes de enrutar, cubrí en las plantillas lo que el Paso 0 encontró que `TextBlockView` hace y las plantillas no (citas `[n]`, checklist persistente, etc.). Si algo no se puede cubrir sin decisión de producto, **parás acá y lo reportás**.
- [x] El test `lu-templates-regression` se mantiene para el flag apagado; agregá un test equivalente para el flag encendido.
- [x] Documentá el flag en `apps/frontend/CLAUDE.md`.

> **Notas:** no existen popovers de citas: hoy los marcadores [n] se borran y así queda. Lo que faltaba (checks persistentes, nivel de evidencia y texto de la cita) se cubre solo para bloques sin tags.

### TASK UR-04 · Chrome del player y apertura — ✅ DONE

- [x] **Barra de progreso segmentada** arriba (un segmento por bloque, `N` variable, 4 px de alto, gap 4, radio 2; completado verde, actual verde parcial, pendiente `track`). Tappable solo hacia atrás (a segmentos completados), nunca hacia adelante. `role="progressbar"` o `img` con `aria-label="Paso X de N"`.
- [x] Botón cerrar como chip de vidrio 44 px (blur-chrome) arriba a la izquierda, eyebrow del tipo de bloque al centro.
- [x] Abajo: botón «Volver» (chip 44 px) + botón primario verde «Continuar» de 52 px, siempre visibles (los gestos quedan como aceleradores). En bloques que requieren acción (quiz, reflexión), el primario cambia de label según el estado («Enviar», «Continuar») y nunca auto-avanza.
- [x] **Apertura** (`UnitOpeningScreen`): pieza ancla del mosaico de la dimensión (96 px, radio 12, sombra cálida) + hexágono de 40 px; eyebrow «Dimensión · Nivel · Unidad N»; título Anton ~46 px con acento `==…==` si el título lo trae (Fase 2 agrega el campo; en Fase 1, sin acento); bajada body-lg; tarjeta de vidrio «En esta unidad» con duración estimada y la lista de pasos **derivada de los bloques reales** (label por `block_type`/plantilla, en grilla de 2 columnas, numerada). Botón primario «Empezar».
- [x] Mobile-first (390–430 px de ancho) y verificado en la columna de desktop con sidebar.
- [x] Tests: barra con N variable (3, 5, 9 bloques), navegación atrás permitida/adelante bloqueada, apertura con bloques en distinto orden.

> **Notas:** pieza del mosaico al azar por unit (hash del slug, estable entre servidor y cliente; decisión de Andy). Sin bajada de la unit: no hay campo con ese dato, solo se muestra la nota de «retomar» o «repasar». Los bloques opcionales con envío pendiente suman «Saltar». Quiz y reflexión van sobre vidrio solo si la unit ya tiene pantallas nuevas (algún bloque con tags, o el flag).

---

## 5. Fase 2 — Cierre con Hugie y feedback de contenido

### Modelo de datos (una sola migración, prefijo `UR-05`)

1. **`learning_units`**: dos columnas nullable que vienen del JSON de cada unit.
   - `closing_message TEXT` (≤ 400 caracteres, check constraint): despedida de Hugie. Admite el marcador `{nombre}` (se reemplaza en el frontend por el primer nombre del usuario; si no hay nombre, se elimina con su coma) y un acento `==…==`.
   - `title_emphasis TEXT` (≤ 40): fragmento del título que va en color de acento. Debe ser subcadena exacta del título (validar en el schema de creación).
2. **Tabla nueva `unit_content_feedback`** (datos de usuario ⇒ RLS):
   - `id UUID PK`, `org_id UUID NOT NULL` (**solo** para cumplir la invariante #1 de aislamiento; nunca se reporta por org), `unit_id UUID NOT NULL FK learning_units`, `respondent_hash CHAR(64) NOT NULL`, `understood BOOLEAN NULL`, `useful BOOLEAN NULL`, `comment TEXT NULL` (≤ 500, check), `created_at`, `updated_at`.
   - **Sin `user_id`.** `respondent_hash = HMAC-SHA256(settings.content_feedback_secret, f"{user_id}:{canonical_unit_id}")`, calculado en el servicio. Sirve solo para que cada persona tenga una respuesta por unit y pueda cambiarla. `UNIQUE (unit_id, respondent_hash)`.
   - Usar el `canonical_unit_id` de `completion.py` (una unit legacy y su reemplazo son la misma).
   - `ENABLE` + `FORCE ROW LEVEL SECURITY` + `tenant_isolation`; grants a `hg_app` / `hg_superadmin`; `downgrade` completo.
   - `content_feedback_secret` en `hg/config.py`, documentado en `.env.example`. Sin secreto configurado, el endpoint responde 503 controlado (nunca usar un default fijo en producción).

### TASK UR-05 · Backend: migración, contrato y endpoints — ✅ DONE

- [x] Migración `UR-05` según el modelo de arriba.
- [x] Schemas: `closing_message` y `title_emphasis` en el `Create` y en `LearningUnitDetail` (lectura); `ContentFeedbackIn { understood: bool | None, useful: bool | None, comment: str | None }` y `ContentFeedbackOut` (lo mismo + `updated_at`).
- [x] `PUT /api/v1/me/units/{unit_id}/content-feedback`: upsert por `(unit_id, respondent_hash)`. Requiere que el usuario tenga un intento **completado** de esa unit (si no, 409). `comment` se recorta y vacío → `null`. `db.flush()`, nunca `commit`.
- [x] `GET /api/v1/me/units/{unit_id}/content-feedback`: la respuesta propia (vía hash) para precargar los botones si vuelve a la pantalla; 204/`null` si no hay.
- [x] `GET /api/v1/admin/learning-units/content-feedback` (solo superadmin, `get_db_as_superadmin` + `require_role`): por unit → `unit_id`, título, código, `responses`, `understood_yes`, `understood_no`, `useful_yes`, `useful_no`, y los comentarios (texto + fecha, **sin org ni hash**). Filtros: dimensión, nivel, rango de fechas. Orden por defecto: peor `% useful` primero.
- [x] Clasificar las rutas en `company/grace_policy.py` (`PUT` probablemente en `GRACE_DENY_REVIEWED`, ya que en gracia no se consume contenido; `GET` propio en `GRACE_ALLOW`; justificá en comentario) y que `test_grace_policy_covers_all_routes` pase.
- [x] Tests (`tests/test_unit_content_feedback.py`): upsert idempotente, cambiar la respuesta, sin intento completado → 409, aislamiento RLS entre orgs, el agregado no expone org ni hash, comentario > 500 → 422, legacy y reemplazo cuentan como la misma unit, test de integración con el rol restringido (landmine del `commit()`).
- [x] `lib/types.ts` + `lib/api.ts` (`apiGetContentFeedback`, `apiPutContentFeedback`, `apiAdminContentFeedbackSummary`) sincronizados en el mismo commit.

> **Notas:** PUT en GRACE_DENY_REVIEWED (en gracia no se consume contenido) y GET propio en GRACE_ALLOW. Si la unit se reemplaza después de responder, la respuesta vieja se encuentra por el hash de la unit anterior y se muda a la vigente al editarla.

### TASK UR-06 · Frontend: cierre con Hugie y feedback — ✅ DONE

Rediseño de `UnitCompletionCard` (escenario claro, registro `aire` + una superficie de `vidrio` para el feedback):

- [x] Barra de progreso completa arriba, eyebrow «Listo».
- [x] **Hugie:** `HugieOrb` en estado `celebrando`, 72 px, con `label="Hugie, celebrando"`; a su lado «Hugie» (Poppins 16) y eyebrow «Unidad N completa · Dimensión» en `text-link`. Si el orbe se usa fuera de marketing, movelo a `components/shared/` (o `components/hugie/`) **sin romper** los imports de marketing; los estilos `.hugie*` ya están en `globals.css`.
- [x] **Mensaje de Hugie** = `unit.closing_message` con `{nombre}` reemplazado y acento `==…==` en `hg-orange-700`, Poppins 500 17 px, lh 1.45, sin tarjeta. Si la unit no trae mensaje, usar un fallback genérico de `lib/locales` (es/en, voseo, sin prometer nada personalizado). El texto **no se genera con AI**.
- [x] Mantener el `AISoonBadge` del punto de AI #3 como línea discreta («Síntesis personalizada · Próximamente») debajo del mensaje, sin competir con él.
- [x] **Feedback** en superficie de vidrio (padding 14×16, radio 22), con el título eyebrow «Ayudanos a mejorar esta unidad»:
  - Dos filas, cada una `role="group"` con `aria-labelledby`: pregunta a la izquierda (Poppins 15 px) y dos botones circulares de 48 px a la derecha: pulgar arriba (`aria-label="Sí"`) y pulgar abajo (`aria-label="No"`) de Lucide (`ThumbsUp`, `ThumbsDown`, 20 px, trazo 1.8), con `aria-pressed`.
  - Estados: sin elegir = inset `glass-inset-fill` + borde `glass-inset-edge` + ícono `text-body`; **sí elegido** = `hg-green-100` + borde `hg-green` 1.5 px + ícono `hg-green-700`; **no elegido** = `hg-linen` + borde `hg-olive-gray` + ícono `text-strong`. **Nunca rojo ni naranja**: decir que algo no sirvió no es un error.
  - Filete de 1 px entre las dos preguntas.
  - Tocar el botón ya elegido lo deselecciona (`null`).
  - El campo **«¿Qué le faltó? (opcional)»** (input con `label`, placeholder «Un ejemplo más cercano a mi equipo…», máx. 500) aparece **solo** si alguna respuesta es `false`, con transición calmada (o sin transición con reduced motion).
  - Guardado: cada toque hace `PUT` con debounce (~600 ms) y el comentario al perder foco; estado optimista, error discreto con reintento, sin toasts por cada toque. Si falla, la pantalla sigue funcionando.
  - Debajo de la tarjeta: «Anónimo: se guarda solo por unidad para mejorar el contenido.» (12 px, `text-body`).
- [x] **Nada es obligatorio:** el primario «Siguiente unidad» (resuelto con `apiGetMyPath` como hoy) funciona sin responder. Si no hay siguiente, «Volver a mi ruta».
- [x] Se elimina del cierre el resumen del quiz y la lista de pasos completados (el mensaje de Hugie ocupa ese lugar). Si eso rompe algo que otra pantalla espera, reportalo.
- [x] Sin confetti. El único movimiento es el del orbe (respeta reduced motion).
- [x] Copy en `lib/locales/es.ts` y `en.ts` con la misma forma.
- [x] Tests (Vitest/RTL): render con y sin `closing_message`, reemplazo de `{nombre}`, toggle sí/no/deselección, el campo aparece solo con un «no», debounce + un solo `PUT`, error de red no bloquea «Siguiente unidad», accesibilidad (roles, labels, `aria-pressed`).

> **Notas:** el acento del mensaje usa text-accent (token del escenario) y no hg-orange-700: a 17 px sobre los blobs no llegaba a AA. HugieOrb vive en components/shared; ningún resumen del quiz se usaba en otra pantalla. El preview del mentor no pide feedback.

### TASK UR-07 · Admin: título con acento, mensaje de cierre y resumen de feedback — ✅ DONE

- [x] En la edición de units del admin (el que encontraste en el Paso 0), editar `closing_message` y `title_emphasis` desde el formulario, con validación y vista previa del reemplazo de `{nombre}`. (La entrada por `unit.json` es UR-08.)
- [x] Vista superadmin «Feedback de contenido» (en el content hub de admin): tabla por unit con respuestas, % se entendió, % útil, cantidad de comentarios; detalle con los comentarios. Gráficos, si hay, con `role="img"` + tabla sr-only, nunca solo color.
- [x] Sin datos de org ni de personas en ninguna parte de la vista.
- [x] Apertura de la unit: usar `title_emphasis` para el acento del título (cierra el pendiente de UR-04).

> **Notas:** el admin no tenía formulario de edición de units: se creó /admin/contenido (solo superadmin, en el menú de escritorio y móvil) con el resumen de feedback y la edición de los dos textos.

### TASK UR-08 · Importador: campos nuevos y campos perdidos — ✅ DONE

Sin migración nueva (las columnas de unit las crea UR-05; `narrative_tone` y `keywords` ya existen).

- [x] `upsert_unit_from_dict` y `update_unit_in_place` (`_UNIT_FIELDS`) pasan `title_emphasis`, `closing_message`, `narrative_tone` y `keywords` de unidad. Un `title_emphasis` que no es subcadena exacta del título se descarta con warning (no tira la unit); un `closing_message` > 400 se descarta con warning.
- [x] `_fill_video_slot` y `build_video_blocks` conservan `subtitle_url` y `transcript_text` si vienen en el slot.
- [x] Tipo de bloque desconocido: hoy `UnitDictError` hace fallar la unit. Cambiar a: **error claro** que nombre el `type`, la posición y diga «si es una dinámica propuesta, va en `borrador_dinamicas.json`». No se saltea en silencio (la unit quedaría distinta de lo que el equipo escribió). Si preferís saltear con warning, proponelo en el reporte; no lo hagas.
- [x] `sync_units_from_drive` ignora explícitamente `borrador_dinamicas.json` (no lo confunde con el `unit.json` ni con el Doc).
- [x] `docs/learning-units/unit-json-contract.md`: contrato completo de §2.1 con un ejemplo válido, la lista de campos que se ignoran y la convención de `borrador_dinamicas.json`. Enlazarlo desde `bulk-import-from-drive.md` y `create-unit-via-api.md`.
- [x] Tests en `tests/test_sync_units_from_drive.py` (o el archivo existente): campos nuevos llegan a la DB en alta y en actualización; `title_emphasis` inválido se descarta; subtítulos se conservan; tipo desconocido da el error con posición; `borrador_dinamicas.json` se ignora.

> **Notas:** el tipo desconocido falla antes de subir videos o tocar la base, también en --dry-run. Se corrigieron dos pérdidas más: los subtítulos no llegaban al actualizar y, en carpetas locales legacy, borrador_dinamicas.json podía tomarse como la unit.

---

## 6. Fase 3 — Dinámicas, Respiro y mini juegos

### TASK UR-09 · ADR-0019 registros y dinámicas de units — ✅ DONE

Escribí `docs/adrs/ADR-0019-registros-y-dinamicas-de-units.md` (plantilla `docs/ADR-template.md`; 0017 está reservado). Documenta lo hecho en Fase 1–2 (registros, feedback de contenido sin `user_id`, importador) y **propone** el modelo de la Fase 3.

**Tipos de bloque nuevos.** Los nombres y campos son los que ya usa el equipo de contenido en `borrador_dinamicas.json`: no los cambies sin anotarlo como decisión.

| `type` | Qué hace | Campos de contenido | Respuesta que se guarda |
|---|---|---|---|
| `commitment` | «Si pasa esto, hago esto» | `if_options` (2–4), `then_options` (2–4), `allow_custom` | El par elegido, en el plan de acción (`saved_tips`, `source="commitment"`) |
| `predict_reveal` | Predecir un porcentaje y ver el dato real | `question`, `value` (0–100), `explanation`, `citation` | La predicción (no se califica) |
| `scenario` | Situación y consecuencia probable de cada opción | `situation`, `character`, `options[{text, consequence}]` (2–4) | Opción elegida |
| `sort_cards` | Clasificar tarjetas en dos grupos | `labels` (2), `cards[{text, answer, explanation}]` (3–8) | Respuestas (se califica, como `true_false`) |
| `reframe` | Marcar palabras que cierran y reescribir | `sentence`, `flagged_words`, `tags`, `example` | Palabras marcadas + texto (privado, como la reflexión) |
| `dialogue` | Conversación simulada con guion fijo, sin AI | `character`, `turns[{line, replies[{text, reaction, note}]}]` (≤ 4 turnos) | Respuestas elegidas |
| `perspective` | El caso desde el otro lado | `message`, `from`, `emotions` (4–6), `max_pick`, `lesson` | Emociones elegidas |
| `spectrum` | Ubicarse entre dos extremos y ver la vez anterior | `question`, `left`, `right`, `note` | Valor 0–100 con fecha; **historial privado** |
| `teach_back` | Explicar la idea en una frase | `prompt`, `max_chars` (140), `key_ideas` (2–3), `model_answer` | Texto (privado); ideas detectadas por coincidencia de palabras, sin AI |
| `respiro` | Pausa guiada; `kind`: `breath` (`pattern`: `box`, `double_sigh`, `slow`; `cycles` 2–6), `contemplation` (`question`, `seconds` 30–120, `audio_url`), `grounding` (`steps`), `rehearsal` (`steps[{title, prompt}]`) | según `kind` | Solo completitud. Nunca `required` |
| `game` | Mini juego; `mechanic`: `sort` (`categories` 2–4, `cards[{text, answer, explanation}]`), `associate` (`rounds[{clues, answer, accept_variants, hint}]` o `pairs[{left, right}]`), `allocate` (`total`, `options`, `reference` con fuente); `title`, `timed` | según `mechanic` | Mejor marca propia por juego |

**Decisión de arquitectura a evaluar en el ADR (recomendación de Claude):** en vez de una tabla por tipo (el patrón actual de `BLOCK_TYPE_TO_MODEL`, que serían 11 tablas y 11 migraciones), **una tabla `interactive_blocks`** con `type` + `config JSONB` validado en la escritura por una unión discriminada de Pydantic por tipo, y **una tabla `interactive_block_responses`** (`org_id`, `user_id`, `unit_block_id`, `payload JSONB`, timestamps, RLS) solo para los tipos que guardan algo. Comparala con la alternativa de una tabla por tipo (más restricciones en la DB, más migraciones y código repetido) y dejá la decisión abierta para Andy.

El ADR también fija:
- Cómo un tipo pasa de `borrador_dinamicas.json` a `unit.json` (cuando el tipo se implementa, el equipo lo mueve; opcional: script que fusiona por `insert_after_position`).
- Privacidad: `spectrum`, `reframe` y `teach_back` son privados de la persona (igual que la reflexión); nada de esto llega a líderes, RRHH ni a Hugie sin una decisión aparte. Respiro no guarda respuestas. Mejor marca de juegos: solo la ve la persona.
- Fuera de alcance, con decisiones abiertas: revisión del compromiso a los 7 días (cruza con el tope semanal de ADR-0018), «cómo respondieron otros» en escenarios (agregado anónimo, mínimo 30 respuestas, criterio legal), colección del mosaico en el perfil (excepción del DS), registro de ánimo en Respiro (dato sensible: no se implementa).

- [x] ADR escrito con contexto, opciones, decisión propuesta y consecuencias.
- [x] Sin código de Fase 3 en esta TASK.

> **Notas:** ADR-0019 en estado propuesto. La compuerta sigue cerrada: UR-10 a UR-14 no se empiezan hasta que Andy lo apruebe.

### ⛔ Compuerta

UR-10 a UR-14 **no se empiezan** hasta que en la tabla de estado de este archivo diga `ADR-0019 aprobado por Andy (fecha)`. Si no lo dice, terminá en UR-09 y reportá.

Orden pensado por valor y costo: primero la base y Respiro (una plantilla, barata, encaja con Salud y Paz interior), después la mecánica `sort` (cubre tres juegos y `sort_cards`), después las dinámicas de una pantalla y al final las de más contenido.

### TASK UR-10 · Base de bloques interactivos — ⬜ TODO (requiere ADR aprobado)
- [ ] Migración con el modelo que haya aprobado Andy en el ADR, RLS en las respuestas, `downgrade` completo.
- [ ] Schemas por tipo (Create/Read), validación estricta en la escritura; `types.ts` + `api.ts` sincronizados.
- [ ] Importador: acepta los tipos implementados en `unit.json` (con los tags de bloque planos como el resto) y cuenta para la validación de publish igual que un quiz o reflexión solo si el ADR lo decide.
- [ ] `BlockRenderer` enruta por `type` a un componente por tipo; un tipo desconocido muestra un estado de error discreto, nunca rompe el player.
- [ ] Completitud de bloque igual que los bloques actuales (`useAutoCompleteBlock` o equivalente).

### TASK UR-11 · Respiro — ⬜ TODO (requiere ADR aprobado)
- [ ] Registro pausa (tema oscuro, `UnitStage`), botón «Saltar» de 44 px siempre visible arriba a la derecha.
- [ ] `breath`: orbe que escala con el patrón (caja 4·4·4·4 = 16 s por ciclo; suspiro doble = dos inhalaciones cortas + exhalación larga; lenta ≈ 5,5 respiraciones por minuto), texto de fase en `aria-live="polite"`, contador de ciclos, nota fija «Si te mareás, volvé a tu ritmo normal».
- [ ] `contemplation`: anillo de progreso de `seconds`, pregunta en Poppins con acento `==…==` en ámbar, audio opcional con controles accesibles.
- [ ] `grounding`: pasos 5-4-3-2-1 que avanzan al tocar; `rehearsal`: línea de tiempo de 2–3 pasos con temporizador suave.
- [ ] Con `prefers-reduced-motion`: sin animación, la fase se muestra como texto y cuenta regresiva.
- [ ] Sin copy de salud: el texto lo pone el contenido; la plataforma solo agrega la nota de mareo.

### TASK UR-12 · Mini juegos: mecánica `sort` (+ `sort_cards`) — ⬜ TODO (requiere ADR aprobado)
- [ ] Componente de juego con cabecera: hexágono de la dimensión, «Mini juego · Dimensión», título, reloj opcional (apagable, oculto en P5) y «Tu mejor marca».
- [ ] Tarjeta actual + botones de categoría (grilla 2×2 si hay 4); feedback con la `explanation` tras cada respuesta; resumen al final sin comparación con otras personas.
- [ ] `sort_cards` reutiliza la misma mecánica con dos categorías y calificación.
- [ ] Gesto de deslizar como acelerador, nunca como única forma: botones siempre.
- [ ] Mejor marca guardada por persona y juego (privada).

### TASK UR-13 · Dinámicas de una pantalla — ⬜ TODO (requiere ADR aprobado)
- [ ] `commitment` (guarda en el plan de acción existente, sin duplicar el modelo de `saved_tips`), `predict_reveal` (deslizador accesible con teclado, revela dato + fuente), `scenario` (opción elegida + consecuencia; sin nota), `perspective` (selección hasta `max_pick` + lección), `spectrum` (deslizador + marca fantasma con la respuesta anterior y su fecha; nota «Solo lo ves vos»).

### TASK UR-14 · Dinámicas de más contenido y mecánicas restantes — ⬜ TODO (requiere ADR aprobado)
- [ ] `dialogue` (burbujas, respuestas como botones, reacción + nota por respuesta, máximo 4 turnos), `reframe` (palabras tocables con `aria-pressed` + texto propio), `teach_back` (contador de caracteres, chips de ideas detectadas por coincidencia normalizada sin acentos, `model_answer` al pedirla).
- [ ] Mecánicas `associate` (palabra puente con `accept_variants` normalizadas; pares tipo memoria con alternativa accesible sin memoria visual) y `allocate` (+/− de 44 px, suma visible, comparación con `reference` y su fuente).

## 7. Calidad y convenciones

- Solo tokens del DS; nada de hex en componentes. Mobile-first. `prefers-reduced-motion`, `prefers-reduced-transparency` y `prefers-contrast: more` respetados.
- Accesibilidad AA: foco visible (anillo `focus-ring` 2 px + offset 2), targets ≥ 44 px, botones reales, `aria-label` en íconos solos, contraste verificado contra el fondo más «ruidoso» del escenario.
- Performance: máximo 3–4 superficies con `backdrop-filter` por pantalla; nunca animar el radio del blur.
- No tocar archivos no relacionados. No commitear `.env*`.
- Actualizar `docs/ARCHITECTURE.md`, `apps/frontend/CLAUDE.md` (registros, flag, cierre) y `apps/backend/CLAUDE.md` (tabla nueva y endpoints) en el mismo PR.

Commits sugeridos:

1. `feat(UR-01): UnitStage y registros de pantalla`
2. `feat(UR-02): plantillas de texto sobre el escenario glass`
3. `feat(UR-03): flag UNITS_V3_LOOK para units sin presentation`
4. `feat(UR-04): barra segmentada, chrome del player y apertura`
5. `feat(UR-05): closing_message, title_emphasis y unit_content_feedback`
6. `feat(UR-06): cierre con Hugie y feedback de contenido`
7. `feat(UR-07): admin de mensaje de cierre y resumen de feedback`
8. `fix(UR-08): importador con campos nuevos y sin pérdidas`
9. `docs(UR-09): ADR-0019 registros y dinámicas de units`
10. Fase 3 (solo con ADR aprobado): `feat(UR-10)` … `feat(UR-14)`, un commit por TASK

## 8. Decisiones abiertas (no las resuelvas: reportalas)

1. `respondent_hash` sin `user_id` es la opción por defecto de este prompt. Andy puede preferir guardar sin ninguna identificación (más anónimo, pero permite votos duplicados). Si al implementar ves un problema con el hash, decilo.
2. El comentario libre puede contener nombres: ¿se agrega una línea de aviso bajo el campo o una revisión antes de mostrarlo al equipo de contenido?
3. Si el flag `UNITS_V3_LOOK` se enciende para todas las orgs a la vez o por org.
4. Criterio legal sobre `org_id` en la tabla de feedback (se usa solo para RLS, nunca para reportar).
5. Tipo de bloque desconocido en el importador: error claro (por defecto) o saltear con warning.
6. Modelo de datos de Fase 3: tabla genérica con `config JSONB` (recomendado) o una tabla por tipo.
7. Si las dinámicas nuevas cuentan para el requisito de publish «al menos un quiz o reflexión obligatorios».
8. Guardar el historial de `spectrum` (dato personal privado) y la mejor marca de juegos.
9. Voz para el audio de `contemplation`.

## 9. Verificación (todo debe pasar antes de dar por terminado)

```bash
cd apps/backend  && make migrate && uv run ruff check src tests && uv run mypy src && uv run pytest
cd apps/frontend && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Si un test ya fallaba antes del cambio, decilo explícitamente; no lo arregles en silencio.

## 10. Al terminar, devolveme

1. Hallazgos del Paso 0 (player en uso, qué cubría `TextBlockView`, cómo entra el JSON de las units y qué campos se perdían).
2. Archivos tocados y commits por TASK.
3. Resultado de cada comando de verificación.
4. Capturas o descripción del showcase `/_showcase/lu-templates` en claro y oscuro.
5. Tabla de contraste AA por dimensión y tema.
6. Contradicciones, deuda y decisiones abiertas (§8 más las que encuentres).

## Estado de TASKs

| TASK | Estado |
|---|---|
| UR-01 UnitStage y registros | ✅ |
| UR-02 Plantillas de texto | ✅ |
| UR-03 Flag para units sin presentation | ✅ |
| UR-04 Chrome del player y apertura | ✅ |
| UR-05 Backend de cierre y feedback | ✅ |
| UR-06 Cierre con Hugie y feedback | ✅ |
| UR-07 Admin | ✅ |
| UR-08 Importador | ✅ |
| UR-09 ADR-0019 | ✅ |
| ADR-0019 aprobado por Andy | ✅ (fecha: 2026-12-03) |
| UR-10 Base de bloques interactivos | ⬜ |
| UR-11 Respiro | ⬜ |
| UR-12 Mini juegos `sort` | ⬜ |
| UR-13 Dinámicas de una pantalla | ⬜ |
| UR-14 Dinámicas de más contenido | ⬜ |
