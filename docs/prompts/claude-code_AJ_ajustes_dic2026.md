# Prompt para Claude Code — AJ: ajustes de plataforma dic-2026 (ejecución sin supervisión)

> Pegá todo lo que sigue en Claude Code, parado en la raíz de `hg-platform`.
> Modelo y esfuerzo sugeridos: Opus, `/effort high`. Modo: sin supervisión (auto). Este prompt está escrito para correr **de principio a fin sin preguntar**: todas las decisiones de producto están cerradas en §2. Lo que no esté cubierto se resuelve con el default indicado y se reporta; nunca se frena el run por una duda de producto.
> Fuente: notas de Andy (11-dic-2026), plan `HG_Plan_Ajustes_Plataforma_Dic2026_v2` y `HG_Decisiones_Vigentes` (filas del 11-dic-2026) en el proyecto de claude.ai.

---

## ⚙️ Resume protocol — leer ANTES de tocar código

Tu trabajo SIEMPRE debe ser recuperable tras una compactación de contexto. Antes de empezar y después de cada `/compact`:

1. **Releé este prompt entero** (vive en `docs/prompts/claude-code_AJ_ajustes_dic2026.md`).
2. Verificá el estado real del repo:
   ```bash
   git status
   git branch --show-current
   git log --oneline -10
   docker compose exec backend uv run alembic current
   ```
3. Releé «📌 Estado al iniciar» y la tabla de estado de §9.
4. Buscá la TASK marcada `🟧 IN PROGRESS` y reanudá desde el último criterio sin tildar. Asegurate de estar en la rama de ese bloque (§3).

## 🧱 Reglas duras de la sesión

- **Un commit por TASK**, Conventional Commits con prefijo `AJ-<bloque><n>` (`feat(AJ-C03): …`). Nunca mezcles TASKs ni refactor con cambio de comportamiento.
- **Sub-commits** `wip(AJ-XX): partial — <qué>` si una TASK supera ~25 min o ~10 archivos.
- **Editá ESTE archivo al avanzar:** `[ ]` → `[x]`, TASK `🟧 IN PROGRESS` / `✅ DONE`, tabla de §9, y commiteá ese cambio con el código.
- **No avances** a la siguiente TASK sin la actual `✅ DONE`, con la verificación de §4 pasando y commit hecho.
- **Si te bloqueás** (algo técnico que no podés resolver en ~3 intentos razonables): anotá el bloqueo debajo de la TASK con lo que probaste, marcala `⛔ BLOQUEADA`, y seguí con la siguiente TASK que no dependa de ella. Al final del bloque, el bloqueo va en el reporte.
- **No inventes decisiones de producto.** Si algo no está en §2 ni tiene default en la TASK, elegí la opción más conservadora (la que menos expone datos y menos cambia lo existente), dejala detrás de una constante o flag fácil de cambiar y listala en «Decisiones tomadas por defecto» del reporte del bloque.

## 🚫 Límites del run sin supervisión (no negociables)

1. **Nunca mergear a `main`**, nunca `git push --force` sobre una rama con PR abierto de otra persona, nunca cerrar PRs ajenos.
2. **Nunca deployar** (Vercel/Railway) ni cambiar variables de entorno de producción.
3. **Nunca escribir en la base de producción (Neon).** Solo lectura y solo si existe `NEON_READONLY_URL` en el entorno (ver AJ-B01). Ninguna migración se corre contra producción.
4. Nunca commitear `.env*`, credenciales ni `docs/dev-credentials.md`.
5. Nunca mandar correos reales: Resend en modo de prueba o mock en local.
6. No editar migraciones ya mergeadas. Una migración por bloque como máximo (invariante 4).
7. No tocar los invariantes de `CLAUDE.md` §4 salvo lo que este prompt autoriza explícitamente.

## 📌 Estado al iniciar (actualizar antes de cada run)

- Último commit firme en `main`: `adb650b` (merge de #183 `fix/UR-player-inmersivo`; la rama local estaba en `23face0`, sin commits sin pushear). Run iniciado el 11-dic-2026.
- Migraciones aplicadas (head): `ur05contentfeedback` (la base local estaba en `nt01notifprefs`; se subió a head solo en local).
- Tests pasando en `main`: frontend 790/790 (lint y typecheck limpios) · backend 851/851 con `REDIS_URL=redis://localhost:6379/0` (ruff y mypy limpios). Sin esa variable fallan 12 por Redis inalcanzable desde el host (no son regresiones).
- `gh` autenticado (cuenta `aaiello7`, scopes `repo`, `workflow`). `NEON_READONLY_URL` **no definida**: AJ-B01 va por la vía de `diagnostico.sql` + reproducción local.
- Working tree: había un `.claude/` sin trackear; no lo commitees. Este prompt estaba sin trackear y se commitea en `feat/AJ-A-visual`.
- TASKs completas: ver §9

---

## 1. Objetivo

Cerrar las notas de Andy del 11-dic-2026 en siete bloques, cada uno en su PR, con un reporte con screenshots al terminar cada uno:

| Bloque | Qué entrega |
|---|---|
| **AJ-A** | Ajustes visuales: soporte fuera del nav, tips del manager visibles, Hugie en el fact del día, próximos 5 hitos en Mi Ruta |
| **AJ-B** | Diagnóstico y corrección de "equipo activo 0/#" en el seguimiento de managers |
| **AJ-C** | Periodos dinámicos en dashboards de RRHH y manager, adopción como histórico de licencias, tarjeta de engagement |
| **AJ-D** | "Eventos" → "Material de apoyo", con contenido exclusivo por empresa |
| **AJ-E** | Histórico de feedback por usuario (manager y colaborador) |
| **AJ-F** | Respuestas de módulos: "Mis respuestas" para el colaborador y agregados por unit para manager y RRHH |
| **AJ-G** | Base bilingüe es/en: infraestructura de idioma, interfaz y emails en inglés |

## 2. Decisiones cerradas (Andy, 11-dic-2026) — no se reabren

1. **Periodos:** `7d · 30d · 3m · 6m · 1y · all` (etiquetas: «7 días», «30 días», «3 meses», «6 meses», «1 año», «Histórico»). Iguales para RRHH y manager. **Default `30d`.** Comparación contra el periodo anterior de igual largo, salvo en `all`.
2. **Persona activa** = al menos una unit iniciada (`learning_unit_attempts.started_at`) o un bloque completado (`block_progress.submitted_at` con `status = completed`) dentro del periodo. Mismo criterio en todas las tarjetas; reemplaza `ACTIVE_WINDOW_DAYS` (21 d) y las ventanas de 30 d. El semáforo de inactividad del colaborador (≤7 d / ≤21 d / >21 d) **no cambia**: es otra cosa (estado de la persona, no métrica del periodo).
3. **Adopción** = un solo histórico de licencias activadas (invitaciones aceptadas / usuarios activos contra el pool de la empresa), sin selector de periodo. La curva mensual que hoy se llama "adopción" se renombra "Actividad mensual" y sí respeta el periodo.
4. **Engagement** = personas activas en el periodo / personas con licencia (colaboradores activos no invitados del alcance), con delta contra el periodo anterior.
5. **Material de apoyo por empresa** (`company_id`). Sin empresas asignadas = global (como hoy). Gestión solo superadmin (invariante 8).
6. **Histórico de feedback:** se conserva cada evaluación. Colaborador ve el suyo; manager el de sus reportes directos; RRHH solo agregados. El historial empieza el día del deploy.
7. **Respuestas de módulos:** colaborador ve las suyas. Manager y RRHH solo agregados por unit, con mínimo de grupo. **Nunca el texto de una reflexión** ni respuestas individuales a nadie que no sea su autor.
8. **Bilingüe:** objetivo plataforma completamente es/en, sin cliente que lo pida todavía. En este run: infraestructura + interfaz + emails. El contenido (units, tips, facts, comportamientos) y el assessment **no se traducen en este run** (ver AJ-G). Español es el idioma canónico; el español existente no se reescribe.

## 3. Ramas y PRs

PRs **apilados** para que las migraciones queden en una cadena lineal de Alembic:

```
main ── feat/AJ-A-visual
          └─ feat/AJ-B-seguimiento-manager
               └─ feat/AJ-C-periodos-dashboards
                    └─ feat/AJ-D-material-de-apoyo
                         └─ feat/AJ-E-historico-feedback
                              └─ feat/AJ-F-respuestas-modulos
                                   └─ feat/AJ-G-bilingue-base
```

- Cada rama sale de la anterior. Cada PR apunta a la rama anterior (el de AJ-A apunta a `main`). En la descripción de cada PR: «Apilado sobre #<n>. Mergear en orden A→G».
- Al terminar un bloque: push de la rama y `gh pr create` con el reporte (§5) como cuerpo. **No mergear.**
- Si un bloque queda con TASKs `⛔ BLOQUEADA`, el PR igual se abre, como draft, con el bloqueo explicado.
- Si `gh` no está autenticado, dejá las ramas pusheadas y el cuerpo del PR en el README del bloque; reportalo.

## 4. Verificación obligatoria antes de cerrar cada TASK

```bash
cd apps/backend  && uv run ruff check src tests && uv run mypy src && uv run pytest
cd apps/frontend && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Si un test ya fallaba antes de tu cambio (verificalo en la rama base), decilo en el reporte; no lo "arregles" en silencio. Las TASKs solo de frontend pueden saltar `pytest` si no tocaron backend.

## 5. Reporte de cada bloque (entregable obligatorio)

Al cerrar cada bloque, antes de abrir el PR:

1. **Screenshots** en `docs/screenshots/AJ-<bloque>/` (desktop 1440×900 y mobile 390×844 para cada pantalla tocada; antes y después cuando hay cambio visual). Nombres `NN-<pantalla>-<estado>-<desktop|mobile>.png`.
   - Stack local: `docker compose up -d` + `make seed-demo`. Si hacen falta datos para que la pantalla muestre algo (feedback con historial, material exclusivo, actividad repartida en el año), extendé el seed de demo en una TASK propia del bloque, nunca a mano en la base.
   - Captura con Playwright vía `npx playwright` (sin agregarlo a `package.json`) con un script en `docs/screenshots/AJ-<bloque>/_capture.mjs` que inicia sesión con los usuarios demo (colaborador, manager, admin de RRHH, superadmin). Las credenciales se leen del entorno, nunca se escriben en el script. Si Playwright no corre, usá Chrome headless como en `docs/screenshots/motion-v2/README.md` y anotalo.
   - Las "antes" se toman en la rama base del bloque, antes del primer commit.
2. **`docs/screenshots/AJ-<bloque>/README.md`** con esta estructura (es también el cuerpo del PR):
   ```markdown
   # AJ-<bloque> — <título>
   ## Qué cambió (para Andy, en lenguaje de producto)
   ## Features nuevas
   ## Screenshots (tabla: # · archivo · qué muestra)
   ## Detalle técnico (archivos, endpoints, migración, contratos)
   ## Decisiones tomadas por defecto (si hubo)
   ## Bloqueos y pendientes
   ## Cómo probarlo (usuario demo + ruta)
   ## Verificación (resultado de §4, con conteos de tests)
   ```
3. Actualizá `docs/screenshots/AJ/README.md` (índice de todos los bloques, con link a cada README y PR).
4. Si la sesión tiene una herramienta para avisar al usuario (notificación o mensaje), mandá un resumen de 5–8 líneas del bloque con el link al PR. Si no, el README y el PR son el reporte.

Al terminar el último bloque: `docs/screenshots/AJ/RESUMEN.md` con el resumen de todo el run (qué se entregó por bloque, PRs y orden de merge, decisiones por defecto, bloqueos, y qué queda para la próxima sesión).

## 6. Contexto obligatorio (leelo antes de tocar código)

- `CLAUDE.md` raíz, `apps/backend/CLAUDE.md`, `apps/frontend/CLAUDE.md`. Invariantes que aplican: RLS en toda tabla nueva con datos de usuario (#1), nunca `db.commit()` en handlers (#2), privacidad del assessment (#3), migraciones (#4), contratos Pydantic ↔ `lib/types.ts` ↔ `lib/api.ts` en el mismo PR (#5), Eventos solo superadmin (#8).
- ADRs relevantes: 0009 (agregaciones on-demand), 0011 (widgets), 0013 (dashboard RRHH v2), 0014 (dashboard personalizable), 0019 (registros y dinámicas de units).
- Design system v1: solo tokens del DS, verde único color de botón, íconos Lucide trazo 1.8, `prefers-reduced-motion`, WCAG 2.1 AA, glass según `glass.css`.
- Voz: la app usa voseo («Mirá», «Tu ruta»). Mantenelo en los textos nuevos en español. Sin «revolucionario», «desbloqueá tu potencial», emojis ni exclamaciones en serie.

### Hallazgos de la revisión previa (verificalos; si algo es falso, decilo y adaptá)

| Tema | Dónde |
|---|---|
| Soporte en el nav | `components/nav/items.ts` (`SIDE_NAV_ITEMS`), ya presente en `components/nav/UserMenu.tsx` y `MoreDrawer.tsx` |
| Tips de manager colapsados | `CoachingTips` en `components/team/BehaviorMatrixCard.tsx` (`<details>`, «Tips para acompañar este pilar») |
| Fact del día sin Hugie | `components/home/FactOfTheDay.tsx`; orbe en `components/shared/HugieOrb.tsx` (o `components/marketing/HugieOrb.tsx`: usá el que exista y sea el oficial) |
| Todos los milestones en Mi Ruta | `components/path/PathRoute.tsx` (`markers` sobre la barra + `milestonesAfter` en la línea) |
| Seguimiento de managers | `people/org_insights.py::manager_engagement` (ventana `ACTIVE_WINDOW_DAYS`), `people/service.py::activity_by_users`, `people/router.py::org_insights_endpoint` y `_resolve_scope` (por defecto solo colaboradores) |
| Ventanas fijas | `people/service.py` (`ACTIVE_WINDOW_DAYS`, `INACTIVE_DAYS`, `ADOPTION_MONTHS`, `adoption_curve`, `monthly_watch`), `people/org_insights.py`, `people/router.py`, `people/schemas.py` (`team_adoption`, `org_adoption`, `previous`) |
| Eventos globales | `learning/models.py::Event` (tabla `events`, sin `org_id`/`company_id`/RLS), `community_events/service.py` (`career_path_id IS NULL`) |
| Feedback que se pisa | `feedback/models.py`: `behavior_evaluations` `UNIQUE(user_id, behavior_id)`; `pillar_feedback` `UNIQUE(user_id, dimension_code, pillar_code)`; endpoints en `feedback/router.py` |
| Respuestas guardadas | `learning_units/models.py`: `quiz_responses`, `reflection_texts`; `interactive_block_responses` (ADR-0019) puede existir o no según el estado de UR-10+ |
| i18n | `lib/i18n.ts` (stub) + `lib/locales/es.ts`/`en.ts` (~825 líneas, usado en ~15 archivos de marketing); la app tiene el español escrito directo en ~360 `.tsx`; `users` no tiene idioma |

## 7. Paso 0 — Descubrimiento (sin escribir código; anotalo en §9 «Notas de descubrimiento»)

- Cuál es la pantalla real del dashboard de RRHH (`/admin/org`, `OrgDashboard.tsx`, `OrgInsightWidgets.tsx`) y del manager (`/team`, `TeamWidgetsSection.tsx`), y qué endpoints consume cada tarjeta.
- Lista de cada métrica con su ventana actual (tabla: tarjeta · endpoint · función · ventana).
- Si el `UserMenu` se ve en mobile (barra superior). Decide si `MoreDrawer` conserva Soporte (AJ-A01).
- Cómo se escribe `data_access_log` al abrir `/team/[id]` (de eso depende "con seguimiento").
- Si existe `interactive_block_responses` y qué tipos de bloque guardan respuesta hoy.
- Cómo arma los correos el módulo `notifications` (plantillas, idioma).
- Usuarios demo disponibles por rol después de `make seed-demo`.

---

## 8. TASKs

### Bloque AJ-A · Ajustes visuales (rama `feat/AJ-A-visual`, solo frontend, sin migración)

**AJ-A00 — Screenshots "antes"** `✅ DONE`
- [x] Capturas antes de: Inicio (fact del día), Mi Ruta, `/team/[id]` (matriz con tips), nav desktop y menú de perfil.
- [x] (agregado) Seed de demo con evaluación inicial y una unit asignada para managers y colaboradores con actividad: sin eso ningún usuario demo pasaba el onboarding y no había pantallas que capturar.

**AJ-A01 — Soporte fuera de la barra de navegación** `✅ DONE`
- [x] Quitar `/soporte` de `SIDE_NAV_ITEMS`. Verificar que siga en `UserMenu` (ícono `LifeBuoy` + «Soporte»). Sale también del dock de `SpatialCanvas` y de la paleta ⌘K, que usan la misma lista.
- [x] Mobile: el `UserMenu` es accesible en mobile (barra superior de `SpatialCanvas`) → quitado también de `MoreDrawer` (código muerto hoy, por consistencia).
- [x] El nav del modo admin (`AdminBottomNav`, `/admin/soporte`) no se toca.
- [x] Tests de nav actualizados.

**AJ-A02 — Tips del manager visibles** `✅ DONE`
- [x] Reemplazar el `<details>` de `CoachingTips` por un bloque siempre visible: título «Para apoyar a {nombre}» (nombre de pila del colaborador) y subtítulo con el pilar; tips como lista de tarjetas cortas (superficie glass del DS, ícono Lucide `HandHeart` o similar).
- [x] Hasta 4 tips (como hoy). Sin tips, no se renderiza nada.
- [x] Legible en mobile 390 px sin scroll horizontal (una columna en mobile, dos desde `sm`). Contraste AA: texto `text-fg` sobre `glass-inset`, ícono `text-link`.

**AJ-A03 — Hugie en el fact del día** `✅ DONE`
- [x] `FactOfTheDay` muestra el `HugieOrb` (estado en reposo, tamaño chico) y la firma «Hugie te cuenta» o equivalente en voseo, visualmente como un mensaje "de parte de Hugie". (Orbe `bare` de 44 px + «Hugie te cuenta» con «Fact del día» como eyebrow.)
- [x] El texto sigue siendo fijo (sin AI). Respeta `prefers-reduced-motion` (el orbe queda quieto por CSS en `globals.css`).
- [x] No mostrar `AISoonBadge` acá (no es un punto de AI).

**AJ-A04 — Mi Ruta: solo los próximos 5 hitos** `✅ DONE`
- [x] En `PathRoute`, mostrar solo los 5 milestones siguientes no alcanzados, tanto en las marcas de la barra como en la línea de pasos. Constante `NEXT_MILESTONES_VISIBLE = 5`.
- [x] Botón «Ver todos los hitos (N)» que expande la lista completa (estado local, sin persistir); expandido dice «Ver solo los próximos 5». Solo aparece con más de 5 hitos.
- [x] Los hitos alcanzados siguen contando en el % de progreso (el % sale de `completed_this_level`, que no cambia al recortar).
- [x] Test: con 12 milestones pendientes se ven 5; al expandir, 12.

**AJ-A05 — Reporte del bloque y PR** `✅ DONE`
- [x] §5 completo (`docs/screenshots/AJ-A/README.md`). PR contra `main`.

### Bloque AJ-B · Seguimiento de managers: "equipo activo 0/#" (rama `feat/AJ-B-seguimiento-manager`)

**AJ-B01 — Diagnóstico** `✅`
- [x] Si existe `NEON_READONLY_URL`: con `psql` en modo de solo lectura (`SET default_transaction_read_only = on`), para los managers con `team_active = 0` y `team_size > 0`, listar sus reportes con rol, `last_login_at`, último `learning_unit_attempts.started_at/completed_at` y último `block_progress.submitted_at`. **No guardes nombres ni emails en el repo:** en el reporte, solo conteos y UUIDs truncados.
- [x] Si no existe: escribir esas consultas en `docs/screenshots/AJ-B/diagnostico.sql` para que Andy las corra, y diagnosticar reproduciendo en local con el seed.
- [x] Revisar las causas probables y marcar cuál se confirma: (a) los reportes con rol `manager`/`admin` quedan fuera de `collaborators` pero sí en `team_size`; (b) actividad real que no queda en `block_progress` (por ejemplo, ver un video sin que el bloque quede `completed`); (c) sin actividad real en 21 d (el dato es correcto; lo resuelve AJ-C); (d) `data_access_log` no se escribe al abrir `/team/[id]`.

**AJ-B02 — Corrección** `✅`
- [x] Corregir las causas (a), (b) y (d) que se confirmen. Para (a): `team_size` y `team_active` deben contar el mismo conjunto de personas (reportes directos con licencia, sin importar el rol). Default si hay duda: contar a todos los reportes directos.
- [x] Test de regresión por cada causa corregida.
- [x] Si la causa es solo (c), no cambiar código y documentarlo.

**AJ-B03 — Reporte del bloque y PR** `✅`
- [x] §5 completo, con la tabla de causas (confirmada / descartada / no verificable). Screenshots de la tarjeta de seguimiento antes y después con datos de seed.

### Bloque AJ-C · Periodos, adopción y engagement (rama `feat/AJ-C-periodos-dashboards`)

**AJ-C01 — ADR-0020 «Periodos y definición de actividad en dashboards»** `⬜`
- [ ] Estado: «Aceptado (decisiones de producto de Andy, 11-dic-2026); detalle técnico a revisar en el PR». Recoge §2.1–2.4, la tabla de métricas del Paso 0, y qué tarjetas respetan el periodo y cuáles no.
- [ ] Actualiza `CLAUDE.md` (lista de ADRs) y `docs/ARCHITECTURE.md` si describen ventanas.

**AJ-C02 — Helper de periodos en backend** `⬜`
- [ ] `people/periods.py`: `Period` (enum `7d|30d|3m|6m|1y|all`), `resolve_period(period, now) -> PeriodRange(start, end, prev_start, prev_end)`; `all` → `start = None` y sin periodo anterior. Meses calendario para 3m/6m/1y (relativedelta o equivalente sin dependencia nueva si es posible).
- [ ] Definición única `active_user_ids(db, user_ids, start, end)` con el criterio de §2.2.
- [ ] Tests unitarios de borde (fin de mes, año bisiesto, `all`).

**AJ-C03 — Endpoints con `period`** `⬜`
- [ ] Parámetro `period` (default `30d`) en `/admin/org/insights`, en el endpoint del dashboard de RRHH y en los widgets del equipo del manager. Valor inválido → 422.
- [ ] Reemplazar `ACTIVE_WINDOW_DAYS` y las ventanas de 30 d por el periodo en las métricas de periodo. `manager_engagement` usa el periodo (y su `window_days` pasa a `period`).
- [ ] `previous` se calcula con el periodo anterior; `null` en `all`.
- [ ] Series: con `7d`/`30d` por día; `3m`/`6m` por semana; `1y`/`all` por mes. Tipos actualizados.
- [ ] Contratos sincronizados en `lib/types.ts` y `lib/api.ts` (invariante 5).

**AJ-C04 — Adopción histórica y Engagement** `⬜`
- [ ] **Adopción:** licencias activadas acumuladas (por mes desde el alta de la empresa) y total actual contra el pool. Sin `period`.
- [ ] La curva actual `adoption_curve` se expone como «Actividad mensual» y respeta el periodo.
- [ ] **Engagement:** `active / licensed` en el periodo, con delta contra el anterior (sin delta en `all`).
- [ ] Tests con datos sembrados que cubran los 6 periodos.

**AJ-C05 — Rendimiento** `⬜`
- [ ] Medir `1y` y `all` con el seed ampliado (≥ 300 usuarios, ≥ 50k `block_progress`). Si una respuesta pasa de ~500 ms, agregar índice `(attempt_id, status, submitted_at)` en `block_progress` (migración `AJ-C05`, con `downgrade`). Sin caché nueva.
- [ ] Anotar tiempos antes/después en el reporte.

**AJ-C06 — `PeriodSelector` y dashboards** `⬜`
- [ ] Componente compartido `components/widgets/PeriodSelector.tsx`: control segmentado estilo bolsa de valores con las 6 opciones, accesible por teclado (radiogroup), estado en la URL (`?period=30d`).
- [ ] Integrado en el dashboard de RRHH (`/admin/org`) y en `/team`. Las tarjetas que no dependen del periodo (Adopción) lo indican con una etiqueta discreta «Histórico».
- [ ] Nueva tarjeta **Engagement** (personas activas / con licencia, % y delta) en ambos dashboards. En el del manager, con mínimo de grupo de 3 (decisión 19-nov): con menos de 3 reportes, se muestra «Equipo muy chico para mostrar este dato».
- [ ] Skeletons y estados vacíos. Tests de componente.

**AJ-C07 — Seed y reporte** `⬜`
- [ ] Seed de demo con actividad repartida en 14 meses para que los 6 periodos se vean distintos.
- [ ] §5 completo: screenshots de cada periodo en RRHH (desktop) y al menos 7d/1y/Histórico en manager (desktop y mobile).

### Bloque AJ-D · Material de apoyo por empresa (rama `feat/AJ-D-material-de-apoyo`)

**AJ-D01 — Migración y modelo** `⬜`
- [ ] Migración `AJ-D01`: tabla `event_company_visibility(event_id FK events ON DELETE CASCADE, company_id FK companies ON DELETE CASCADE, created_at)`, PK compuesta, índice por `company_id`. Sin datos de usuario ⇒ sin RLS, pero grants de lectura a `hg_app` y escritura a `hg_superadmin` según el patrón de `events`. Con `downgrade`.
- [ ] Sin filas para un evento = global.

**AJ-D02 — Filtro en el servicio** `⬜`
- [ ] `community_events/service.py`: el listado y el detalle para usuarios de app devuelven globales + exclusivos de `current_user.company_id`. Detalle de un evento exclusivo de otra empresa → 404 (no 403, para no revelar que existe).
- [ ] Superadmin ve todo, con la lista de empresas de cada pieza.
- [ ] **Tests de aislamiento:** empresa A no ve el exclusivo de B, ni en listado ni por slug; global lo ven ambas; usuario sin `company_id` ve solo globales.

**AJ-D03 — Admin** `⬜`
- [ ] En el formulario de eventos del superadmin: selector múltiple de empresas («Visible para: Todas las empresas / Solo estas empresas»). Lista de admin con la etiqueta «Exclusivo de: …».
- [ ] Schemas `CommunityEventCreate/Update/Out` con `company_ids: list[UUID]` (vacía = global). Contratos sincronizados.

**AJ-D04 — Renombre a "Material de apoyo" y filtros** `⬜`
- [ ] Nav (`items.ts`, `MoreDrawer`), títulos, metadata y breadcrumbs: «Material de apoyo». Ícono Lucide `Library` o `BookOpen`.
- [ ] Ruta nueva `/material-de-apoyo` (y `/material-de-apoyo/[slug]`); `/eventos` y `/eventos/[slug]` redirigen (308) para no romper links ni correos ya enviados. Los endpoints de API no se renombran.
- [ ] Filtros por tipo en la página: Todos · Videos · Webinars · Eventos · Materiales (mapeo desde `EventType`). Estado del filtro en la URL.
- [ ] Badge «Exclusivo para tu empresa» en las piezas exclusivas.

**AJ-D05 — Seed y reporte** `⬜`
- [ ] Seed: 2 empresas demo con al menos una pieza exclusiva cada una.
- [ ] §5 completo: vista de colaborador de cada empresa (mostrando la diferencia), filtros, admin con selector.

### Bloque AJ-E · Histórico de feedback (rama `feat/AJ-E-historico-feedback`)

**AJ-E01 — ADR-0021 «Histórico de feedback»** `⬜`
- [ ] Aceptado (decisiones de Andy, 11-dic-2026). Modelo: las tablas actuales quedan como estado vigente; se agregan tablas append-only. Permisos de lectura por rol según §2.6. Límite: historial desde el deploy.

**AJ-E02 — Migración** `⬜`
- [ ] Migración `AJ-E02`: `behavior_evaluation_history` (`id`, `org_id`, `user_id`, `behavior_id`, `rating`, `evaluated_by_user_id`, `evaluated_at`) y `pillar_feedback_history` (mismos campos que `pillar_feedback` + `evaluated_by_user_id`, `evaluated_at`). `org_id` + `ENABLE`/`FORCE ROW LEVEL SECURITY` + política `tenant_isolation` + grants a `hg_app`/`hg_superadmin` en la misma migración. Append-only: sin `UPDATE`/`DELETE` para `hg_app`. Índices por `(user_id, evaluated_at)`.
- [ ] Backfill: una fila por cada evaluación vigente actual (con su `created_at`/`updated_at` como `evaluated_at`), para que el historial no arranque vacío.

**AJ-E03 — Escritura y lectura** `⬜`
- [ ] Los `PUT` de `behavior-evaluations` y `pillar-feedback` escriben la fila de historial en la misma transacción (`flush`, nunca `commit` intermedio). Solo si el valor cambió respecto del vigente.
- [ ] `GET /admin/users/{id}/feedback-history` (manager solo de sus reportes directos; admin de RRHH → 403 para el detalle individual) y `GET /me/feedback-history`. Paginado, filtrable por dimensión/pilar.
- [ ] Tests de permisos: manager de otro equipo → 403/404; RRHH → sin detalle; colaborador → solo lo suyo.

**AJ-E04 — UI** `⬜`
- [ ] `/team/[id]`: sección «Historial de feedback» con línea de tiempo por pilar (fecha, quién evaluó, cambio de estado de cada comportamiento, por ejemplo «En desarrollo → Demostrando»).
- [ ] Colaborador: la misma línea de tiempo en su Perfil (o en Mi Ruta junto al feedback vigente; elegí el lugar donde hoy se muestra el feedback vigente y anotalo).
- [ ] Estado vacío explícito: «El historial empieza el <fecha del deploy>».

**AJ-E05 — Seed y reporte** `⬜`
- [ ] Seed con 3–4 evaluaciones sucesivas para un colaborador demo.
- [ ] §5 completo: vista del manager y del colaborador.

### Bloque AJ-F · Respuestas de módulos (rama `feat/AJ-F-respuestas-modulos`, sin migración salvo que el Paso 0 muestre que falta un índice)

**AJ-F01 — «Mis respuestas» para el colaborador** `⬜`
- [ ] `GET /me/unit-responses` (paginado) y `GET /me/units/{unit_id}/responses`: reflexiones (texto), resultados de quiz por pregunta y respuestas de bloques interactivos si existen. Solo del propio usuario.
- [ ] UI: pestaña o sección «Mis respuestas» en Plan de Acción, agrupada por unit con fecha y link a la unit. También accesible desde la tarjeta de cierre de una unit completada («Ver mis respuestas»).

**AJ-F02 — Agregados por unit para manager y RRHH** `⬜`
- [ ] Endpoint de agregados por unit en el periodo de AJ-C: personas que completaron, % de acierto promedio del quiz, % de personas que escribieron reflexión. **Nunca texto ni respuestas individuales.**
- [ ] Mínimo de grupo: reutilizar la constante que usa `assessment_overview`; debajo del mínimo, la fila muestra «Grupo muy chico».
- [ ] Tarjeta «Módulos: comprensión y reflexión» en el dashboard de RRHH y en `/team`, con el `PeriodSelector`.
- [ ] Tests: un manager no puede pedir respuestas de una persona por ningún endpoint; el texto de reflexión no aparece en ninguna respuesta de API de manager o RRHH (test que busca el texto sembrado).

**AJ-F03 — Reporte** `⬜`
- [ ] §5 completo.

### Bloque AJ-G · Base bilingüe es/en (rama `feat/AJ-G-bilingue-base`)

Alcance de este run: **infraestructura + interfaz + emails**. Fuera de alcance: traducir contenido de units, tips, facts, comportamientos y assessment (ver AJ-G06).

**AJ-G01 — ADR-0022 «Internacionalización es/en»** `⬜`
- [ ] Decidir entre extender el stub (`lib/i18n.ts`) y adoptar `next-intl`. **Default autorizado:** `next-intl` en modo **sin prefijo de idioma en la URL** (idioma por cookie + preferencia del usuario), porque con ~360 archivos hacen falta plurales, formateo de fechas y números, y soporte de server components. Si el Paso 0 muestra que el stub alcanza sin costo, quedate con el stub y justificalo.
- [ ] Resolución del idioma: `users.locale` → idioma por defecto de la empresa → `Accept-Language` → `es`.
- [ ] Propuesta (sin implementar) del modelo de contenido bilingüe para units y assessment, con sus riesgos (validez de instrumentos).

**AJ-G02 — Migración e idioma del usuario** `⬜`
- [ ] Migración `AJ-G02`: `users.locale` (`es|en`, nullable) y `companies.default_locale` (`es|en`, default `es`). Con `downgrade`.
- [ ] Selector de idioma en Perfil (Preferencias); `PATCH /me` acepta `locale`. Cookie sincronizada al iniciar sesión.

**AJ-G03 — Infraestructura de i18n en el frontend** `⬜`
- [ ] Mensajes en `apps/frontend/messages/es.json` y `en.json` (o la estructura que fije el ADR), migrando el contenido del stub sin perder textos de marketing.
- [ ] Formateo de fechas, números y porcentajes por idioma (dashboards incluidos).
- [ ] Script `pnpm i18n:check`: falla si una clave existe en `es` y no en `en`, y lista strings en español escritos directo en `.tsx` de las áreas ya migradas (para que no vuelvan a aparecer).

**AJ-G04 — Extracción de la interfaz por área** `⬜`
Un commit por área, en este orden: shell y nav → Inicio → Mi Ruta → Módulos y player (solo chrome, no contenido) → Plan de Acción → Material de apoyo → Perfil → Mi equipo → onboarding y auth → Modo admin.
- [ ] Cada área: strings a mensajes, `en` traducido (inglés natural, tono cercano, sin jerga motivacional; los nombres de las 6 dimensiones según `lib/dimensions.ts`, agregando su versión en inglés allí).
- [ ] Toda traducción generada queda listada en `docs/i18n/en-needs-review.md` (clave · español · inglés) para revisión humana.
- [ ] Tests de snapshot de texto actualizados sin cambiar el español.
- [ ] Si el bloque se extiende demasiado, cerrá las áreas completas que tengas, anotá las restantes en §9 y abrí el PR igual: las áreas pendientes siguen en español, que es el fallback.

**AJ-G05 — Emails** `⬜`
- [ ] Plantillas de correo del módulo `notifications` (e invitaciones) en es/en según el idioma del destinatario. Asuntos incluidos. Tests de render en ambos idiomas.

**AJ-G06 — Contenido y assessment (solo documentación)** `⬜`
- [ ] En el ADR-0022 y en el reporte: qué haría falta para el contenido en inglés (modelo, importador desde Drive, revisión editorial) y para el assessment (versiones validadas por instrumento). **No traducir contenido ni ítems en este run.**
- [ ] Mientras tanto, con idioma `en` el contenido se muestra en español con una etiqueta discreta «Content available in Spanish».

**AJ-G07 — Reporte** `⬜`
- [ ] §5 completo: cada área migrada en es y en (desktop), selector de idioma, un correo renderizado en ambos idiomas.
- [ ] `docs/screenshots/AJ/RESUMEN.md` del run completo (§5).

---

## 9. Estado

| Bloque | Estado | Rama | PR | Notas |
|---|---|---|---|---|
| AJ-A | ✅ | `feat/AJ-A-visual` | #184 | A00–A05; mergeado a `main` el 14-dic-2026 |
| AJ-B | ✅ | `feat/AJ-B-seguimiento-manager` | #186 | Sale de `main` y apunta a `main` (A ya mergeado). Falta correr `diagnostico.sql` en producción |
| AJ-C | ⬜ | `feat/AJ-C-periodos-dashboards` | — | |
| AJ-D | ⬜ | `feat/AJ-D-material-de-apoyo` | — | |
| AJ-E | ⬜ | `feat/AJ-E-historico-feedback` | — | |
| AJ-F | ⬜ | `feat/AJ-F-respuestas-modulos` | — | |
| AJ-G | ⬜ | `feat/AJ-G-bilingue-base` | — | |

### Notas de descubrimiento (Paso 0)

**Para AJ-A (verificado):**
- El shell real de la app es `components/glass/SpatialCanvas.tsx` (`AppShell` lo usa siempre). `SideNav`, `TopBar`, `BottomNav` y `MoreDrawer` son **código muerto** (no alcanzables desde la UI). El dock de `SpatialCanvas` y la paleta ⌘K (`GlassCommandPalette`) salen de `sideNavItemsForRole`, igual en desktop y mobile. Corrige el hallazgo de la revisión previa: el "mobile" real no es `MoreDrawer`, es el mismo dock.
- `UserMenu` está en la barra superior de `SpatialCanvas`, visible en desktop y mobile (se oculta solo con una unit abierta, igual que el dock). Por eso Soporte sale también de `MoreDrawer`.
- `HugieOrb` oficial: `components/shared/HugieOrb.tsx` (no existe `components/marketing/HugieOrb.tsx`).
- `/me/path` devuelve en `milestones` solo hitos **pendientes**, ordenados por posición en la secuencia: "los próximos 5" = los primeros 5.
- Usuarios demo tras `make seed-demo` (ver `apps/backend/src/hg/scripts/seed_data/README.md`): superadmin `superadmin@humangrowth.io`; admin de RRHH `maria.fernandez@acme.test` / `patricia.alvarez@globex.test`; managers `carlos.rodriguez@acme.test` (IT, 5 reportes) y otros; colaboradores `nombre.apellido@acme.test` (ej. `diego.hernandez@acme.test`).
- El catálogo local de units es chico (3 units publicadas de CP tras `seed_learning_units`), así que Mi Ruta casi no muestra hitos con datos de seed.

**Hallazgos de entorno (no son del producto):**
- Bug previo en tests: `tests/test_behavior_matrix_endpoints.py::test_matrix_includes_curated_coaching_tips_capped_and_active_only` usa su propia sesión con `commit` y en el `finally` **borra todos los tips de CP** de la base compartida `hg_dev`. Después de correr pytest, `pillar_coaching_tips` queda vacío en local. **Corregido en AJ-B:** pytest corre siempre contra `hg_test` y el test repone el catálogo.
- Docker Desktop tenía las imágenes `hg-backend`/`hg-frontend` de producción (código viejo): las capturas usan backend (`uvicorn`) y frontend (`next start`) del host.

### Decisiones tomadas por defecto en el run

- AJ-A · Soporte sale también de la paleta ⌘K (comparte lista con el dock). Revertir: agregarlo como comando en `GlassCommandPalette.tsx`.
- AJ-A · `MoreDrawer` (código muerto) también pierde Soporte, por consistencia.
- AJ-A · Botón de hitos: «Ver todos los hitos (N)» / «Ver solo los próximos 5» (`MilestonesToggle` en `PathRoute.tsx`).
- AJ-B · «Con licencia» = `is_active`; las cuentas desactivadas no cuentan en el equipo. Revertir: quitar `p.is_active` en `manager_engagement`.
- AJ-A · Sin nombre de pila, «Para apoyar a esta persona» (`CoachingTips` en `BehaviorMatrixCard.tsx`).
