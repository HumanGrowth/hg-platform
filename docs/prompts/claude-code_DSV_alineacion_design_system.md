# Prompt para Claude Code — DSV: alinear la app con el design system v1

> Pegá todo lo que sigue en Claude Code, parado en la raíz de `hg-platform`.
> Modelo y esfuerzo sugeridos: Opus, `/effort high`.
> **Correr ANTES de `claude-code_UR_rediseno_units.md`**: UR usa los tokens que agrega este prompt.
> Base: auditoría `HG_Auditoria_DS_v1_vs_App_v1` (proyecto, 25-nov-2026). El resumen necesario está en §2.

---

## ⚙️ Resume protocol — leer ANTES de tocar código

1. **Releé este prompt entero** (vive en `docs/prompts/claude-code_DSV_alineacion_design_system.md`).
2. Verificá el estado real del repo: `git status` · `git log --oneline -10`.
3. Releé «📌 Estado al iniciar».
4. Buscá la TASK `🟧 IN PROGRESS` y reanudá desde el último criterio sin tildar.

## 🧱 Reglas duras de la sesión

- **Un commit por TASK**, Conventional Commits con prefijo `DSV-XX`. Nunca mezcles TASKs.
- **Sub-commits** `wip(DSV-XX): partial — <qué>` si una TASK supera ~25 min o ~10 archivos.
- **Editá ESTE archivo al avanzar** (`[ ]` → `[x]`, `🟧 IN PROGRESS` / `✅ DONE`) y commitealo con el código.
- **No avances** sin la TASK actual `✅ DONE`, con verificación pasando y commit hecho.
- **No inventes decisiones de producto.** Las abiertas están en §6: implementá la opción marcada «por defecto» y reportalo.
- Branch: `refactor/DSV-alineacion-design-system` (nunca `main`). Si el working tree está sucio al empezar, avisá.
- **Este bloque no cambia comportamiento**, solo estilos y tokens. Nada de backend, nada de contratos de API.

## 📌 Estado al iniciar (actualizar antes de cada run)

- Último commit firme: `a97ca62` (main, merge PR #179)
- Tests frontend pasando: `616/619` (3 fallos previos en `lib/__tests__/validation.test.ts`, ajenos a este bloque)
- TASKs completas: ver tabla final

---

## 1. Objetivo

Que el frontend use exactamente los tokens, tipografías y reglas del **design system v1** (la única referencia visual vigente: «glass siempre», crema/oscuro, verde como único color de acción, naranja solo para una palabra de acento y riesgo, Anton/Poppins/Manrope). Corrige deuda visual y fallas de contraste AA antes del rediseño de units.

**Fuera de alcance** (lo hace el prompt UR): `components/modulos/templates/*`, `BlockScreenLayout` (incluido el `MosaicBand` dentro de units), `UnitOpeningScreen`, `UnitCompletionCard`, chrome del player. Si un cambio de tokens de este prompt afecta esos archivos, que compilen y pasen tests, sin rediseñarlos.

## 2. Referencia: valores del design system v1

**Tokens que faltan y hay que agregar** (CSS vars en `globals.css` para `:root` y `[data-theme="dark"]`, más su mapeo en `tailwind.config.ts`):

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--hg-green-300` | `#6fa37a` | = | Verde como texto sobre oscuro |
| `--hg-amber-800` | `#8f5a0c` | = | Ámbar como texto sobre claro |
| `--hg-gold-800` | `#7d6232` | = | Oro como texto sobre claro |
| `--hg-slate-300` | `#7f9bb8` | = | Pizarra sobre oscuro |
| `--text-link` | `#3c6444` | `#a8c4a0` | Verde como texto, links, valores positivos |
| `--text-accent` | `#c4440a` | `#e8530a` | Eyebrows de acento y acento en texto chico |
| `--text-subtle` | `#8e8e8e` | `#8e8e8e` | **Solo** placeholder y deshabilitado |
| `--on-primary` | `#ffffff` | `#ffffff` | Texto sobre verde |
| `--danger-fill` | `#b83a1a` | `#b83a1a` | Botón destructivo con texto blanco |
| `--dim-carrera-ink` | `#c4440a` | `#e8530a` | Carrera como texto/ícono |
| `--dim-proposito-ink` | `#7d6232` | `#c8a76e` | Propósito |
| `--dim-relaciones-ink` | `#3c6444` | `#6fa37a` | Relaciones |
| `--dim-salud-ink` | `#4f6a46` | `#a8c4a0` | Salud |
| `--dim-paz-ink` | `#2c3e50` | `#7f9bb8` | Paz interior |
| `--dim-estabilidad-ink` | `#8f5a0c` | `#e8a030` | Estabilidad |
| `--mosaic-grout` | `#f7f3e8` | = | Junta del mosaico |
| `--shadow-dock` | `0 12px 32px rgba(42,40,38,.12)` | `0 12px 32px rgba(0,0,0,.35)` | Dock y píldora |

En Tailwind: colores `hg-green.300`, `hg-amber.800`, `hg-gold.800`, `hg-slate.300`; `text-link`, `text-accent`, `on-primary`, `danger-fill`; `dimension-ink.p1..p6` (o `dim-ink-*`, elegí un nombre y documentalo); `borderRadius.glass = 22px`; `boxShadow.glass`, `glow-green`, `glow-amber`, `dock` apuntando a las variables existentes de `glass.css`.

**Valores a corregir:**

| Token | Hoy | Design system |
|---|---|---|
| `--focus-ring` | `var(--hg-amber)` | `#2a2826` en claro, `#faf3e8` en oscuro; anillo sólido 2 px con offset 2 px |
| `shadow-focus` (Tailwind) | halo ámbar | reemplazar por el anillo de arriba |
| `--color-success` como **texto** | `#4a7a54` | `#3c6444` claro / `#a8c4a0` oscuro (el relleno verde sigue siendo `--hg-green`) |
| `--color-warning` como **texto** | `#e8a030` | `#8f5a0c` claro / `#e8a030` oscuro |
| `--color-danger` oscuro | sin variante | `#e58060`; `--color-danger-bg` oscuro `rgba(184,58,26,.22)` |
| `--color-info` oscuro | sin variante | `#7f9bb8`; bg `rgba(127,155,184,.18)` |
| `--color-success-bg` / `--color-warning-bg` oscuro | sin variante | `rgba(74,122,84,.22)` / `rgba(232,160,48,.18)` |
| `--dimension-p5` oscuro | `#2c3e50` | `#7f9bb8` |

Separá con cuidado **relleno** y **texto**: hoy `success`/`warning` se usan para ambos. Si hace falta, creá `--color-success-fill`/`--color-warning-fill` para los rellenos y dejá `--color-success`/`--color-warning` como texto. Revisá cada uso antes de cambiar.

**Tipografía:** Anton (display, MAYÚSCULAS, lh 1.02, tracking -0.01em) · Poppins (`heading`: títulos, botones, navegación, eyebrows, labels) · Manrope (`body`: lectura y tablas, con `font-variant-numeric: tabular-nums` para cifras). **Retiradas:** Roboto, Raleway, Roboto Mono, JetBrains Mono. Escala mínima: caption 12 px. Eyebrow: Poppins 12/600, tracking 0.08em, MAYÚSCULAS, en `text-body` o `text-accent`.

**Color:** verde es el único color de botón y de relleno de progreso. Naranja: una palabra de acento en titulares ≥ 24 px, riesgo y alertas; en texto chico, `text-accent`. Ámbar: resaltados y logros, **nunca texto sobre crema**. Estado seleccionado: `hg-green-100` + `hg-green-700`. Vidrio: blur 12/18/26 px, nunca ≥ 30.

## 3. Paso 0 — Descubrimiento

- Corré estas búsquedas sobre **todo** `apps/frontend/src` (la auditoría no pudo leer 37 archivos profundos: `app/(admin)/admin/*`, `components/modulos/blocks/quiz/*`, rutas dinámicas de `(app)` y `(onboarding)`) y guardá los conteos iniciales en el PR:
  ```bash
  cd apps/frontend/src
  rg -c '#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b' --glob '!**/__tests__/**' --glob '!app/globals.css' --glob '!app/glass.css' | sort -t: -k2 -nr
  rg -c 'rgba?\(\s*\d+\s*,' --glob '!**/__tests__/**' --glob '!app/*.css'
  rg -c '(bg|text|border|ring|fill|stroke)-\[#'
  rg -c 'font-mono|font-data|Roboto|JetBrains'
  rg -c 'text-fg-subtle|text-hg-gray\b'
  rg -c 'text-warning|text-hg-amber\b|text-secondary\b'
  rg -c 'text-dimension-p[1-6]|text-hg-orange\b'
  rg -c 'text-\[(9|10|11)px\]'
  rg -c 'ring-hg-amber|shadow-focus|ring-border-focus'
  rg -n '[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]'
  ```
- Confirmá qué componentes consumen `dimensionStyle().text` y `DIMENSIONS_META` (`lib/dimension-styles.ts`).
- Revisá `app/%5Fkit/page.tsx`: es la vitrina de componentes; la vas a usar para verificar visualmente.

## 4. TASKs

### DSV-01 · Tokens — ✅ DONE
- [x] Agregar los tokens faltantes de §2 en `globals.css` (claro y oscuro) y su mapeo en `tailwind.config.ts`.
- [x] Corregir los valores de §2 (foco, success/warning como texto, danger/info/bg en oscuro, `dimension-p5` en oscuro), separando relleno y texto donde haga falta.
- [x] `borderRadius.glass`, `boxShadow.glass|glow-green|glow-amber|dock`.
- [x] Comentario en `globals.css` que indique que la fuente es el design system v1 y la fecha.
- [x] `docs/design-system/DS_v1_tokens.md` (o actualizar el delta existente en `docs/design-system/`) con la tabla final de tokens y el mapeo a clases.

### DSV-02 · Componentes base (`components/ui/*`) — ✅ DONE
- [x] **Button:** label en Poppins (`font-heading`) 600; anillo de foco del design system (`focus-visible:ring-2 ring-[color:var(--focus-ring)] ring-offset-2`); `primary` = `bg-primary text-on-primary`; `destructive` = `bg-danger-fill text-white`; tamaños según §6 decisión 2 (por defecto: `md` = 44 px, `lg` = 48 px, `sm` = 36 px solo para contextos de escritorio denso).
- [x] **Eyebrow:** Poppins 12/600, tracking `meta`, MAYÚSCULAS; `accent` → `text-accent` (no `text-hg-orange`).
- [x] **CardTitle** y título de **Dialog**: Poppins 600 (`font-heading`). Overlay del Dialog con token (crear `--overlay-scrim`: `rgba(42,40,38,.45)` claro / `rgba(0,0,0,.6)` oscuro) en vez del `rgba` suelto.
- [x] **Badge:** `earned` → `bg-hg-orange-700 text-white`; variantes `dimension-p1..p6` → fondo tenue de la dimensión + texto `dim-*-ink`, sin hex arbitrarios; `success`/`warning`/`info`/`danger` con los tokens de texto corregidos. Verificá ≥ 4.5:1 en claro y oscuro.
- [x] **Chip** seleccionado: `bg-hg-green-100 text-hg-green-700 border-hg-green` (claro) y su par oscuro.
- [x] **Progress:** relleno por defecto `bg-primary`.
- [x] **Switch, Tabs, Input, Select, Dialog close, info-tip:** mismo anillo de foco; reemplazar `ring-hg-amber` en todo `components/` y `app/`.
- [x] Actualizar `app/%5Fkit/page.tsx` para mostrar cada variante en claro y oscuro.

### DSV-03 · Dimensión como texto — ✅ DONE
- [x] `lib/dimension-styles.ts`: `DimensionStyle.text` pasa a usar `dim-*-ink` (los rellenos `bg`/`border`/`glow` no cambian). Agregá `ink` si conviene separar.
- [x] Reemplazar `text-dimension-pN` usado como texto por la clase ink en todo el código (no tocar rellenos de gráficos, puntos ni radar).
- [x] Test unitario de `dimension-styles` que verifique que las 6 dimensiones exponen clase ink.

### DSV-04 · Tipografía — ✅ DONE
- [x] Sacar Roboto y JetBrains Mono de `app/layout.tsx` y de `tailwind.config.ts` (`fontFamily.data`, `fontFamily.mono`).
- [x] Reemplazar `font-mono`/`font-data` por `font-sans tabular-nums` (o una utilidad `.num` en `globals.css` si se repite mucho). Prioridad: `OrgInsightWidgets`, `OrgDashboard`, `GlassCommandPalette`, `OrgComparison`, `CompanyStatusDialog`, `TeamPerformersList`, `TeamMemberCard`, `TraditionalForm`, `DimensionStateCard`, `VideoPlayer`, `ProgressRingsByPath`. Si algún lugar necesita monoespaciado real (códigos, IDs), usá `ui-monospace` del sistema, no una fuente cargada, y anotalo.
- [x] Títulos que hoy usan `font-sans` con peso semibold/bold y tamaño ≥ 20 px → `font-heading`.
- [x] `text-[10px]`/`text-[11px]` → `text-micro` (12 px). Excepción permitida: etiquetas de ejes de gráficos, si 12 px rompe el layout; documentá cada excepción en un comentario.

### DSV-05 · Contraste y color — ✅ DONE
- [x] `text-fg-subtle`/`text-hg-gray` usados como **texto de lectura** (metadatos, ayudas, fechas) → `text-fg-muted`. Quedan solo en placeholder, deshabilitado y decoración. Revisá uno por uno (≈ 70).
- [x] `text-warning`/`text-hg-amber` sobre fondo claro → token de texto corregido (`text-warning` ya corregido en DSV-01) o `text-hg-amber-800`. `QuizBlockView` línea ~181 (eyebrow del quiz): ícono y texto en `text-accent` o `text-fg-muted`, no ámbar.
- [x] `text-hg-orange` en texto < 24 px → `text-accent`. Se mantiene `text-hg-orange` solo en palabras de acento de titulares ≥ 24 px.
- [x] Naranja como progreso o selección: `DimensionCatalog` (~314, ~376) y `PathRoute` (~167) → verde.
- [x] `bg-dimension-p1` en `StreakHeatmap` y `widget-utils` es relleno de datos: **no tocar**.

### DSV-06 · Valores sueltos — ⬜ TODO
- [ ] Un solo origen para los colores de dimensión en JS: si un componente necesita el hex (SVG, canvas, gráficos de Recharts, badge kit), que lo lea de **un** módulo (`lib/brand-colors.ts`) que espeje los tokens. Eliminar `components/marketing/fx/dim-colors.ts` y los duplicados en `growth-paths.ts`, `radar-model.ts`, `Radar.tsx`, `ProgressRingsByPath.tsx`, `badge-kit/dimension-adapter.ts`, `Footer.tsx`, `not-found.tsx`.
- [ ] `lib/locales/es.ts` y `en.ts`: sacar `roleColor` (hex dentro del copy) y resolver el color en el componente desde tokens.
- [ ] Colores arbitrarios de Tailwind (`badge.tsx`, `PathCard` `text-[#B3B0A8]`, `DeviceFrames`) → tokens. `DeviceFrames` puede conservar los grises del marco del dispositivo si no existen como token; agrupalos en constantes con comentario.
- [ ] `rgba` inline (`SpatialCanvas`, `Quote`, `HomeCTAFinal`, `OnboardingTour`, `GlassCommandPalette`, layout de admin) → variables existentes (`--glass-ambient-*`, `--glass-glow-*`, `--overlay-scrim`) o nuevas variables documentadas.
- [ ] Estilos inline con color (`MentorStrip`, `Footer`, `Radar`, `not-found`) → clases o variables.

### DSV-07 · Vidrio, radios, copy y alias — ⬜ TODO
- [ ] `GlassTileBackdrop`: blur 38 → 26 px (`--glass-blur-deep`).
- [ ] Radios fuera de escala en componentes de app (`GlassCommandPalette` 13/9 px) → `md`/`sm`. Los marcos de dispositivo del marketing pueden quedar.
- [ ] Emojis y glifos: «🎉» en `ProgressionSection` y `team/page.tsx` → sin emoji (el copy se sostiene solo); «⚠» en `DimensionStatesGrid` → `AlertTriangle` de Lucide; «✓» en `VideoBlockView` → `Check` de Lucide. Ambos con `aria-hidden` y el texto visible.
- [ ] Terminología: según §6 decisión 4 (por defecto «insignias» en toda la UI en español; en inglés «badges»). Solo copy, no nombres de código.
- [ ] Alias legados (`var(--fg)`, `var(--bg)`, etc.) en `ReflectionBlockView`, `Nav` → tokens nuevos. (`BlockScreenLayout` queda para UR.) Si ya no quedan usos, eliminar los alias de `globals.css` (cierra DS-07) y documentarlo.

### DSV-08 · Barandas automáticas — ⬜ TODO
- [ ] Test Vitest `src/test/design-tokens.test.ts` que recorra `src/**/*.{ts,tsx}` (excluyendo tests, `globals.css`, `glass.css`, `lib/brand-colors.ts` y una lista blanca comentada) y falle si encuentra hex, `rgba(` con valores literales o colores arbitrarios de Tailwind. Mensaje de error con archivo y línea.
- [ ] Test de contraste: calcular en Vitest los ratios de los pares de tokens críticos (texto sobre crema, sobre `glass-fill-strong` claro, sobre `surface-page` oscuro; badges; botón primario; eyebrow de acento; cada `dim-*-ink`) y exigir ≥ 4.5:1 (≥ 3:1 solo para texto ≥ 24 px y controles). Los valores salen de un objeto exportado por `lib/brand-colors.ts` que debe coincidir con `globals.css` (un test compara ambos).
- [ ] Test que falle si `font-mono`, `font-data`, `Roboto` o `JetBrains` vuelven a aparecer.
- [ ] Documentar las barandas en `apps/frontend/CLAUDE.md` (§ Diseño y accesibilidad).

## 5. Calidad y verificación

- Sin cambios de comportamiento ni de layout más allá de lo necesario. Si un reemplazo cambia el tamaño de algo de forma visible (botones a 44 px), revisá las pantallas afectadas en móvil (390 px) y escritorio, y reportá dónde tuviste que ajustar.
- Accesibilidad: foco visible en todos los interactivos, objetivos ≥ 44 px en táctil, contraste AA verificado por el test de DSV-08.
- Actualizar `apps/frontend/CLAUDE.md` y `docs/ARCHITECTURE.md` si mencionan fuentes o tokens que cambiaron.

```bash
cd apps/frontend && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Si un test ya fallaba antes, decilo explícitamente; no lo arregles en silencio. Los snapshots que cambien por estilos se actualizan en el commit de la TASK que los cambia, explicado en el mensaje.

Commits sugeridos: `refactor(DSV-01): tokens del design system v1` · `refactor(DSV-02): componentes base` · `refactor(DSV-03): dimensión como texto con ink` · `refactor(DSV-04): tipografía sin Roboto ni JetBrains Mono` · `fix(DSV-05): contraste AA y naranja fuera de regla` · `refactor(DSV-06): un solo origen para colores en JS` · `chore(DSV-07): vidrio, radios, emojis y alias` · `test(DSV-08): barandas de tokens y contraste`.

## 6. Decisiones abiertas (implementá la opción por defecto y reportala)

1. **Roboto y JetBrains Mono fuera de los tableros.** Por defecto: sí, Manrope con cifras tabulares (lo exige el design system).
2. **Altura de botones.** Por defecto: `md` 44 px, `lg` 48 px, `sm` 36 px solo en escritorio denso (admin). Alternativa: todo ≥ 44 px.
3. **Anillo de foco** carbón en claro y crema en oscuro (por defecto: sí, es el valor del design system).
4. **«Insignias»** como término único en español (por defecto: sí).

## 7. Al terminar, devolveme

1. Conteos de §3 antes y después.
2. Archivos tocados y commits por TASK.
3. Resultado de cada comando de verificación.
4. Excepciones que dejaste (lista blanca del test, tamaños < 12 px en gráficos, grises de `DeviceFrames`) con su motivo.
5. Pantallas donde el cambio de tamaño de botones obligó a ajustar layout.
6. Contradicciones o dudas sobre el design system que encontraste.

## Estado de TASKs

| TASK | Estado |
|---|---|
| DSV-01 Tokens | ✅ |
| DSV-02 Componentes base | ✅ |
| DSV-03 Dimensión como texto | ✅ |
| DSV-04 Tipografía | ✅ |
| DSV-05 Contraste y color | ✅ |
| DSV-06 Valores sueltos | ⬜ |
| DSV-07 Vidrio, radios, copy y alias | ⬜ |
| DSV-08 Barandas automáticas | ⬜ |
