# AJ-A — Ajustes visuales

## Qué cambió (para Andy, en lenguaje de producto)

- **Soporte ya no está en la barra de navegación.** Se llega desde el menú de perfil (el círculo con tus iniciales, arriba a la derecha), en computadora y en celular. La barra queda con Inicio, Mi Ruta, Módulos, Plan de Acción, Eventos y el grupo de perfil.
- **Los tips para el manager se ven sin hacer clic.** En el detalle de cada persona del equipo aparece «Para apoyar a {nombre}», con el pilar en curso y hasta 4 tips en tarjetas cortas. Antes estaban en un desplegable cerrado.
- **El fact del día lo cuenta Hugie.** La tarjeta muestra el orbe de Hugie en reposo y la firma «Hugie te cuenta». El texto sigue siendo fijo; no es AI.
- **Mi Ruta muestra solo los próximos 5 hitos**, tanto en la barra de progreso como en la línea de pasos. Con más de 5 aparece «Ver todos los hitos (N)», que despliega la lista completa. El % de avance no cambia.

## Features nuevas

- Bloque «Para apoyar a {nombre}» en `/team/[id]`.
- Firma de Hugie en el fact del día.
- Botón «Ver todos los hitos» / «Ver solo los próximos 5» en Mi Ruta.

## Screenshots

Desktop 1440×900 y mobile 390×844. Las «antes» son de `main` (`adb650b`) con el seed de demo extendido (ver Detalle técnico).

| # | Archivo | Qué muestra |
|---|---|---|
| 01 | `01-inicio-nav-{antes,despues}-{desktop,mobile}.png` | Inicio con el dock: antes con el ícono de Soporte (salvavidas), después sin él |
| 02 | `02-inicio-fact-{antes,despues}-{desktop,mobile}.png` | Fact del día: antes «✦ Fact del día»; después orbe de Hugie + «Hugie te cuenta» |
| 03 | `03-menu-perfil-{antes,despues}-{desktop,mobile}.png` | Menú de perfil: Soporte sigue ahí (sin cambios) |
| 04 | `04-mi-ruta-{antes,despues}-{desktop,mobile}.png` | Mi Ruta del colaborador demo. **No muestra el recorte de hitos**: el catálogo local tiene 3 units y el usuario demo ya las completó (ver Bloqueos) |
| 05 | `05-team-tips-{antes,despues}-{desktop,mobile}.png` | `/team/[id]` del manager: matriz del pilar en curso. Antes, «▸ Tips para acompañar este pilar» cerrado |
| 06 | `06-team-tips-bloque-despues-{desktop,mobile}.png` | Después: «Para apoyar a Ana» con 4 tips (dos columnas en desktop, una en mobile) |

## Detalle técnico

- **AJ-A01** · `components/nav/items.ts` (sin `/soporte` en `SIDE_NAV_ITEMS`), `components/nav/MoreDrawer.tsx`. Tests: `items.test.ts`, `MoreDrawer.test.tsx`. `UserMenu.test.tsx` ya cubría Soporte en el menú.
- **AJ-A02** · `components/team/BehaviorMatrixCard.tsx` (`CoachingTips` sin `<details>`, prop nueva opcional `firstName`, `MAX_COACHING_TIPS = 4`), `app/(app)/team/[id]/page.tsx` (pasa el nombre de pila). Tests en `BehaviorMatrixCard.test.tsx`.
- **AJ-A03** · `components/home/FactOfTheDay.tsx` (usa `components/shared/HugieOrb.tsx`). Test nuevo `components/home/__tests__/FactOfTheDay.test.tsx`.
- **AJ-A04** · `components/path/PathRoute.tsx` (`NEXT_MILESTONES_VISIBLE = 5`, estado `showAllMilestones` en `PathRoute`, compartido por la barra y la línea). Tests en `PathRoute.test.tsx` (12 hitos → 5 → 12 → 5; el % no cambia; sin botón con ≤5).
- **Seed de demo** (`apps/backend/src/hg/scripts/seed.py`, `_seed_onboarding_results`): managers y colaboradores con actividad reciben un `DimensionResult` preliminar de Carrera y una unit asignada. Sin eso ningún usuario demo pasaba el onboarding (SessionGate → `/onboarding/welcome` o `/onboarding/modulos`), así que no había pantallas que capturar. Idempotente.
- Sin migración, sin cambios de API ni de contratos.
- Capturas: `docs/screenshots/AJ-A/_capture.mjs` con `playwright-core` + el Google Chrome del sistema (`channel: "chrome"`), sin tocar `package.json` ni descargar navegadores. Las credenciales se leen del entorno.

## Decisiones tomadas por defecto

- **Soporte sale también de la paleta ⌘K**, porque comparte la lista con el dock (`sideNavItemsForRole`). Para revertir solo eso, agregar Soporte a los comandos de `GlassCommandPalette.tsx`.
- **`MoreDrawer` también pierde Soporte**, aunque hoy es código muerto (el shell real es `SpatialCanvas`); se hizo por consistencia.
- **Texto del botón de hitos:** «Ver todos los hitos (N)» y, expandido, «Ver solo los próximos 5». Está en `MilestonesToggle` dentro de `PathRoute.tsx`.
- **Sin nombre de pila**, el título de los tips dice «Para apoyar a esta persona».

## Bloqueos y pendientes

- **Mi Ruta con 5+ hitos no se pudo mostrar en captura:** el catálogo local de units es chico (3 publicadas de CP). El comportamiento está cubierto por tests. Se puede ver en un entorno con el catálogo real.
- **Problema previo, no tocado:** en mobile (390 px) el selector de calificación de la matriz corta «Demostrando» («Demostrar»); se ve igual en el «antes» (`05-team-tips-antes-mobile.png`). Queda para un ajuste aparte.
- **Bug previo en tests:** `tests/test_behavior_matrix_endpoints.py::test_matrix_includes_curated_coaching_tips_capped_and_active_only` hace `commit` con su propia sesión y en el `finally` borra **todos** los tips de CP de la base compartida. Después de correr pytest en local, `pillar_coaching_tips` queda vacío y la matriz no muestra tips. No se corrigió acá. Para las capturas se restauraron en la base local los tips de la migración PF-03.
- **Entorno:** las imágenes Docker `hg-backend`/`hg-frontend` corren código viejo. Las capturas usan `uvicorn` y `next start` del host. Desde el host, pytest necesita `REDIS_URL=redis://localhost:6379/0`.

## Cómo probarlo

`make seed-demo`, después:

- Colaborador `diego.hernandez@acme.test` (password de Acme en `apps/backend/src/hg/scripts/seed_data/README.md`): `/home` (dock sin Soporte, fact con Hugie, menú de perfil con Soporte) y `/path`.
- Manager `carlos.rodriguez@acme.test`: `/team` → cualquier persona → bloque «Para apoyar a …» debajo de la matriz. Si no aparecen tips, revisar que `pillar_coaching_tips` tenga filas (ver Bloqueos).

## Verificación

- Frontend (estado final): `pnpm lint` ✔ · `pnpm typecheck` ✔ · `pnpm test` **798/798** (96 archivos; base 790) · `pnpm build` ✔. Lint, typecheck y tests también se corrieron en cada commit intermedio con el resto de los cambios guardados en stash: 790, 791, 794 y 798.
- Backend: `ruff check src tests` ✔ · `mypy src` ✔ · `pytest` **851/851** contra una base de test limpia (`hg_test`, migrada a head, UTC, `REDIS_URL=redis://localhost:6379/0`).
- Contra la base de dev compartida (`hg_dev`, con el seed de demo) fallan 8 tests que dependen del orden y los datos (custom paths, progression, feed hero, licencias). En `main` fallaban los mismos 7 + 1 distinto, y todos pasan sueltos o con base limpia. No es una regresión: el bloque no toca código de backend que usen los tests (solo `seed.py`, que ningún test importa).
