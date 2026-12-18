# AJ-B — Seguimiento de managers: «equipo activo 0/#»

## Qué cambió (para Andy, en lenguaje de producto)

- **El equipo de un manager ahora son todos sus reportes directos con licencia**, también los que son managers o admins. Antes la tarjeta solo miraba colaboradores: si el reporte activo era otro manager, el equipo se veía en 0/#.
- **«Revisó» también los cuenta.** Antes, abrir la ficha de un manager a cargo no sumaba.
- **Las cuentas desactivadas ya no inflan el total.** No ocupan licencia ni pueden volver a estar activas.
- **No todo 0/# es un error.** Si nadie del equipo inició un módulo ni completó un bloque en 21 días, 0/# es correcto y se va a seguir viendo. Cuántos casos de producción son de cada tipo **no está verificado**: hace falta correr `diagnostico.sql`.

## Causas revisadas (AJ-B01)

| Causa | Resultado | Evidencia |
|---|---|---|
| (a) Reportes `manager`/`admin` fuera del equipo | **Confirmada, con un matiz · corregida** | Quedaban fuera de «activo» *y también* de «equipo» (el plan suponía que solo de «activo»). En local, una manager con un reporte manager activo hace 2 días figuraba 0/2; ahora 1/3. |
| (a) Cuentas desactivadas dentro del equipo | **Confirmada · corregida** | No estaba en el plan. Test: un equipo de 3 con una cuenta desactivada daba 1/3; ahora 1/2. |
| (b) Actividad real que no queda en `block_progress` | **Descartada** en local | Iniciar una unit ya cuenta, aunque no se complete ningún bloque. El video completa su bloque a los 10 s; quiz y reflexión, al enviarse. |
| (c) Sin actividad real en 21 días | **No verificable en producción** | Existe en el seed (reportes en 33 días o nunca). El dato es correcto; los periodos llegan en AJ-C. |
| (d) `data_access_log` no se escribe al abrir `/team/[id]` | **Descartada** en local | Abrir la ficha escribe el registro y suma a «Revisó». Ver solo el listado del equipo no suma, a propósito. |

Los tests de (a) fallaban con el código anterior; los de (b) y (d) ya pasaban, por eso se descartan.

**Uso que no cuenta como actividad:** repasar un módulo ya completado, hacer el assessment o solo entrar. Es la definición cerrada en §2.2 del plan, así que no se tocó. La consulta 4 de `diagnostico.sql` dice a cuántas personas afecta.

## Features nuevas

Ninguna. El texto de ayuda de la tarjeta aclara quiénes forman el equipo.

## Screenshots

Mismos datos en las cuatro; solo cambia el código.

| # | Archivo | Qué muestra |
|---|---|---|
| 01 | `01-seguimiento-managers-antes-desktop.png` | Marcela: activo 0/2, revisó 0/2 |
| 01 | `01-seguimiento-managers-despues-desktop.png` | Marcela: activo 1/3, revisó 1/3 |
| 01 | `01-seguimiento-managers-antes-mobile.png` | Igual en 390×844 (tabla corrida en horizontal) |
| 01 | `01-seguimiento-managers-despues-mobile.png` | Igual en 390×844 |

## Detalle técnico

- `people/org_insights.py::manager_engagement` recibe a todas las personas del alcance y arma el equipo con `manager_id` + `is_active` (mismo criterio que «licencias en uso»). Equipo, activos y revisados salen de ese conjunto.
- `people/router.py::org_insights_endpoint` resuelve el alcance una sola vez. Las demás métricas siguen siendo solo de colaboradores.
- Sin migración y sin cambio de forma en el contrato: solo comentarios en `lib/types.ts`.
- **Seed de demo:** Silvia Montero (Globex · Soporte), manager que reporta a Marcela Brenes.
- `diagnostico.sql`: cinco consultas de solo lectura, probadas contra la base local. Devuelven conteos y UUIDs truncados.

### Arreglo de los tests (commit propio, antes de AJ-B01)

- **pytest corre siempre contra `hg_test`.** `conftest.py` ignora `DATABASE_URL`, crea y migra la base si falta, y se niega a correr si el nombre no termina en `_test`. Para otro servidor está `TEST_DATABASE_URL` (ya puesta en `docker-compose.yml` para el contenedor).
- `test_matrix_includes_curated_coaching_tips_capped_and_active_only` guarda los tips de CP y los repone al terminar.
- Comprobado con `DATABASE_URL` apuntando a `hg_dev` a propósito: los 48 tips de CP siguieron ahí, en las dos bases.
- La base local también había perdido la actividad del seed (0 intentos), y por eso todos los equipos se veían en 0/#. Lo más probable es que fueran los tests, que borran units y con ellas sus intentos. **Si corriste pytest antes contra tu base local, volvé a correr `make seed-demo`.**

## Decisiones tomadas por defecto

- «Con licencia» = `is_active`, la definición que ya usa la tarjeta de licencias.
- Un manager cuyo único equipo son cuentas desactivadas pasa a «Sin equipo» y sale de la tasa.

## Bloqueos y pendientes

- **Producción sin verificar:** `NEON_READONLY_URL` no está definida. Falta correr `diagnostico.sql`.
- Al filtrar por una organización, solo se cuentan los reportes de esa organización (ya era así). La consulta 1 dice si hay equipos repartidos entre varias.
- `/team` sigue listando cuentas desactivadas, así que el manager puede ver más personas que las que cuenta RRHH. No se tocó.

## Cómo probarlo

1. `make seed-demo`.
2. Entrar como `patricia.alvarez@globex.test` (admin de RRHH) → `/admin/org` → «Seguimiento de managers»: Marcela Brenes en 1/3.
3. Entrar como `marcela.brenes@globex.test` → `/team` → abrir a una persona. «Revisó» sube en el panel de RRHH.

## Verificación

| Chequeo | Resultado |
|---|---|
| Backend · ruff, mypy | Limpios |
| Backend · pytest | 855/855 contra `hg_test` (851 + 4 nuevos) |
| Frontend · lint, typecheck, build | Limpios |
| Frontend · vitest | 798/798 |
