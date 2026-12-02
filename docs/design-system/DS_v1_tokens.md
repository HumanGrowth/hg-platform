# Design system v1 · tokens y clases

Fuente: design system v1 (única referencia visual vigente). Alineación: bloque DSV, 2-dic-2026.
Los valores viven en `apps/frontend/src/app/globals.css` (`:root` y `[data-theme="dark"]`) y en
`glass.css`; las clases, en `tailwind.config.ts`. `DS_v2_delta.md` y `DS_v2_inventory.md` quedan como
historia del cambio de marca de julio: si contradicen esta tabla, vale esta tabla.

## Texto

| Token | Claro | Oscuro | Clase | Uso |
|---|---|---|---|---|
| `--text-strong` | `#1a1a1a` | `#faf3e8` | `text-fg` | Títulos y texto principal |
| `--text-body` | `#676c5d` | `#b3b0a8` | `text-fg-muted` | Lectura, metadatos, ayudas |
| `--text-subtle` | `#8e8e8e` | `#8e8e8e` | `text-fg-subtle` | **Solo** placeholder, deshabilitado y decoración |
| `--text-link` | `#3c6444` | `#a8c4a0` | `text-link` | Verde como texto, links, valores positivos |
| `--text-accent` | `#c4440a` | `#ee6420` | `text-accent` | Eyebrows de acento, acento en texto chico |
| `--on-primary` | `#ffffff` | `#ffffff` | `text-on-primary` | Texto sobre verde |

## Dimensiones

El hue es **relleno** (`bg-dimension-pN`, `border-dimension-pN`); el ink es **texto o ícono**
(`text-dimension-ink-pN`). El fondo tenue de los badges es `bg-dimension-tint-pN` (8 % del hue).

| Dimensión | Hue | Token ink | Claro | Oscuro |
|---|---|---|---|---|
| P1 Carrera | `#e8530a` | `--dim-carrera-ink` | `#c4440a` | `#ee6420` |
| P2 Propósito | `#c8a76e` | `--dim-proposito-ink` | `#7d6232` | `#c8a76e` |
| P3 Relaciones | `#4a7a54` | `--dim-relaciones-ink` | `#3c6444` | `#6fa37a` |
| P4 Salud | `#a8c4a0` | `--dim-salud-ink` | `#4f6a46` | `#a8c4a0` |
| P5 Paz interior | `#2c3e50` (oscuro `#7f9bb8`) | `--dim-paz-ink` | `#2c3e50` | `#7f9bb8` |
| P6 Estabilidad | `#e8a030` | `--dim-estabilidad-ink` | `#8f5a0c` | `#e8a030` |

## Feedback: texto, relleno y fondo

| Rol | Texto (`text-X`) claro / oscuro | Relleno | Fondo (`bg-X-bg`) claro / oscuro |
|---|---|---|---|
| success | `#3c6444` / `#a8c4a0` | `bg-success-fill` `#4a7a54` | `#e3ebdf` / `rgba(74,122,84,.22)` |
| warning | `#8f5a0c` / `#e8a030` | `bg-warning-fill` `#e8a030` | `#fbe9cc` / `rgba(232,160,48,.18)` |
| danger | `#b83a1a` / `#e58060` | `bg-danger-fill` `#b83a1a` | `#fce3dc` / `rgba(184,58,26,.22)` |
| info | `#2c3e50` / `#8fa9c4` | — | `#dce3eb` / `rgba(127,155,184,.18)` |

`danger-bg` claro era `#fadad2`; con `danger` como texto daba 4.38:1 y se aclaró para llegar a AA.

Otros tres valores se apartan del design system de origen por AA sobre tarjeta o lino (pasarlos a la
fuente): `--text-body` claro (era `#6b7061`), `--text-accent` y `--dim-carrera-ink` en oscuro (eran
`#e8530a`) e `--color-info` en oscuro (era `#7f9bb8`).

Bordes y fondos translúcidos: `border-{success,warning,danger,info}-line` (30 %), `border-primary-line`,
`bg-primary-tint`, `bg-fg-tint`, `bg-bg-veil`; `text-fg-ghost` solo en numerales decorativos.

## Tonos de marca agregados

`hg-green-300` `#6fa37a` · `hg-amber-800` `#8f5a0c` · `hg-gold-800` `#7d6232` · `hg-slate-300` `#7f9bb8` ·
`--mosaic-grout` `#f7f3e8`.

## Foco, forma y sombra

| Token | Valor | Clase |
|---|---|---|
| `--focus-ring` | `#2a2826` claro / `#faf3e8` oscuro | `focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2` |
| `--shadow-focus` | mismo anillo como `box-shadow` | `shadow-focus` |
| `--glass-radius` | 22 px | `rounded-glass` |
| `--glass-shadow` | ver `glass.css` | `shadow-glass` |
| `--glass-glow-green` / `-amber` | ver `glass.css` | `shadow-glow-green` / `shadow-glow-amber` |
| `--shadow-dock` | `0 12px 32px rgba(42,40,38,.12)` / `rgba(0,0,0,.35)` | `shadow-dock` |

## Trampas

- Los colores definidos como CSS var **no admiten opacidad** (`bg-danger/10` no genera CSS; un test lo
  bloquea). Usar el token `-bg`, `-line` o un color de marca en hex (`bg-hg-green/20`).
- `.glass-fill*` no está en un layer: su fondo **gana** sobre cualquier `bg-*`. Una superficie con color
  propio (badge, chip seleccionado) no lleva `glass-fill*`.
- `cn()` conoce los tokens propios (`text-micro`, `rounded-glass`, `shadow-glass`…) por
  `extendTailwindMerge` en `lib/utils.ts`. Un tamaño, radio o sombra nuevos se agregan también ahí.
