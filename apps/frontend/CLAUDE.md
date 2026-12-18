# CLAUDE.md — apps/frontend

Complementa el `CLAUDE.md` raíz (invariantes, dirección V2 y reglas de AI viven allá).

## Stack

Next.js 14 App Router · React 18 · TypeScript estricto · Tailwind · Zustand · react-hook-form + zod ·
axios · TanStack Query · Recharts · framer-motion · hls.js · lucide-react · Vitest + Testing Library.

## Rutas y acceso

- Route groups: `(marketing)` público · `(auth)` · `(app)` colaborador/manager · `(admin)` ·
  `(onboarding)`. Conviven rutas en inglés de V1 (`/home`, `/path`, `/radar`, `/team`, `/profile`) y
  en español más nuevas (`/modulos`, `/plan-accion`, `/dimensiones/[code]`, `/perfil`); antes de
  crear o renombrar una ruta, confirmar cuál está en uso real.
- `middleware.ts` solo gatea por presencia de cookie. El acceso por rol se hace por página con
  `SuperadminGate`, `OrgAdminGate` o `CompanyAdminGate`; la autorización real está en el backend.
- Superadmin "ver como org/empresa": `lib/acting-org.ts` y `lib/acting-company.ts` (solo lectura).

## Datos y auth

- Access token en memoria (`lib/auth-store.ts`); refresh token en cookie httpOnly `hg_refresh`
  gestionada solo por las rutas `app/api/auth/*` (`lib/server-api.ts`). Nunca guardar tokens en
  `localStorage`.
- Toda llamada al backend pasa por `lib/api.ts`; los tipos del contrato viven en `lib/types.ts` y
  deben coincidir con los schemas Pydantic (no usar `packages/shared-types`).
- `/perfil/editar` (NT-02): datos personales + `NotificationPreferencesSection` (un solo PUT, `null` = nunca
  decidió, se muestra activo con nota) + `PasswordSection` (cambio con contraseña actual vía
  `apiChangePassword`; al éxito el backend cierra todas las sesiones, así que se hace logout local y se
  redirige a `/login`; alternativa por link con `apiForgotPassword`). Switch accesible en `components/ui/switch.tsx`.
- Descargas con auth (CSV): `fetch` + Bearer + blob, no link directo.

## Contenido y dominio

- Nombres, códigos y estilos de las 6 dimensiones: `lib/dimensions.ts` y `lib/dimension-styles.ts`.
  Nunca hardcodear nombres de pilar ni colores.
- Agrupar por `pillar_number`, ordenar por `level_code`, `unit_number` (invariante 6 del raíz).
- Copy de UI en `lib/locales/es.ts` (canónico) y `en.ts` con la misma forma; acceso con `t()` /
  `getCopy()` de `lib/i18n.ts`. Cambiar una clave exige cambiarla en ambos.
- `NEXT_PUBLIC_UNITS_V3_LOOK` (`unitsV3Look()`, default `false`): encendido, los bloques de texto SIN
  `presentation` también van por las plantillas (`TemplatedTextBlock`); apagado, `TextBlockView` con DOM
  congelado por `lu-templates-regression`. Es build-time y global, no por org.
- Flags de build: funciones en `lib/flags.ts` que leen `NEXT_PUBLIC_*` (testeables en vitest).
- Plantillas de texto en `components/modulos/templates/` (`TEXT_TEMPLATES` en `registry.ts`): editorial, stat,
  quote, tip, steps, contrast, recap y model. Las tres últimas leen sus campos de `presentation` y, si falta uno
  obligatorio (`hasTemplateFields`), caen a editorial con el `body`. Campos y límites: `docs/learning-units/unit-json-contract.md`.

## Diseño y accesibilidad

- Solo tokens del design system (`globals.css`, `glass.css`, `tailwind.config.ts`); nada de hex
  hardcodeado. Componentes base en `components/ui/`, glass en `components/glass/`.
- Tabla de tokens y clases (texto, ink de dimensión, relleno vs. texto, foco): `docs/design-system/DS_v1_tokens.md`.
  Dimensión como texto = `text-dimension-ink-pN`; `bg-dimension-pN` es solo relleno. Verde como texto =
  `text-link`; acento en texto chico = `text-accent`; `text-fg-subtle` solo en placeholder y deshabilitado.
- Colores en JS (SVG, Recharts, badge kit, metadata): únicamente desde `lib/brand-colors.ts`.
- Tipografía: Anton (display), Poppins (`font-heading`), Manrope (`font-sans`; cifras con `tabular-nums`). Mínimo
  12 px (`text-micro`), salvo ejes de Recharts.
- `data-theme="light|dark"` se puede anidar en un contenedor para fijar el tema de un subárbol.
- **Barandas automáticas** en `src/test/design-tokens.test.ts`: falla si aparece un hex, `rgba()` literal o color
  arbitrario de Tailwind fuera de la lista blanca, si `brand-colors.ts` se desfasa de `globals.css`, si un par
  crítico baja de AA o si vuelven `font-mono`/`font-data`/Roboto/JetBrains.
- **Sin confetti.** El éxito se marca con un glow sutil. Todo movimiento respeta
  `prefers-reduced-motion` (`lib/motion/useShouldAnimate.ts`).
- Las metáforas SVG por pilar se usan en cards, headers de dimensión y completion card, **no en el
  radar** (decisión firme).
- Pantallas de units (`components/modulos/stage/`): todo va sobre `UnitStage`, con un registro por pantalla: `aire`,
  `dato`, `vidrio` o `pausa` (`registerFor`). El texto corrido va sin tarjeta; `GLASS_SURFACE` es solo para lo que se
  toca. Dentro del escenario se usan tokens, no `dark:` (el tema se fija por subárbol). Texto chico sobre los blobs:
  `text-fg`, `text-fg-muted`, `text-link` y `text-accent` (medidos en `stage-contrast.test.ts`); el ink de dimensión,
  solo en la cifra.
- Modo inmersivo: mientras una unit está abierta, `ModuloDetailView` llama a `useImmersive()` (`lib/immersive-store.ts`) y
  `SpatialCanvas` esconde la barra de arriba y el dock. No depender de la URL: el launcher de `/modulos` abre units sin
  cambiarla. En escritorio, el video 9:16 toma la altura de la fila y la columna `VideoContextPanel` muestra capítulos
  (con salto, vía `VideoBridgeContext`) y transcripción.
- Player de units: `PlayerChrome` compartido (progreso segmentado, cerrar, «Volver», primario). Un bloque con envío lo
  publica con `useBlockAction` y el player lo dibuja abajo; nunca avanza solo. En video, 9:16 full-bleed, autoplay con
  fallback muted + hint y zonas laterales; en el resto el toque lateral es solo un acelerador.
- Dinámicas (`components/modulos/blocks/dynamics/`, ADR-0019): una vista por `block_type` en `DYNAMIC_VIEWS`, montada
  por `DynamicBlockView`. Usar `DynamicFrame` + `useSaver` (un solo primario, «Guardando…» y «Reintentar») y copy en
  `dynamics` de `lib/locales`. Un tipo desconocido o `config: null` muestra `BlockUnavailable` y no traba la unit.
- Cierre de unit (`UnitCompletionCard`): texto del equipo (`closing_message`), feedback anónimo opcional
  (`ContentFeedback`) y siguiente unidad por `apiGetMyPath`. `HugieOrb` vive en `components/shared/`.
- Gráficos (Recharts) con `role="img"`, `aria-labelledby` y tabla sr-only (`WidgetSrTable`); nunca
  depender solo del color. Objetivo WCAG 2.1 AA.

## AI en la UI

- Mientras el flag esté apagado, el lugar de la feature muestra `components/shared/AISoonBadge.tsx`.
- Al activar una feature: estado de carga, error y "sin sugerencia" diseñados; la pantalla funciona
  igual si la AI falla. Marcar visualmente que el contenido fue generado por AI y dejar que el
  usuario lo edite o descarte.

## Tests y verificación

`pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Tests junto al código en `__tests__/`
(setup en `src/test/setup.ts`). El CI no corre `pnpm test`: correrlo siempre localmente.
