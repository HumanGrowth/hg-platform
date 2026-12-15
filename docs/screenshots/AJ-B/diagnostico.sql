-- AJ-B01 · Diagnóstico de «equipo activo 0/#» en Seguimiento de managers.
--
-- SOLO LECTURA. Correr con un rol que vea todas las orgs (las tablas tienen RLS):
--   psql "$NEON_READONLY_URL" -f docs/screenshots/AJ-B/diagnostico.sql
-- Devuelve conteos y UUIDs truncados: ni nombres ni emails. Ventana: 21 días.
SET default_transaction_read_only = on;
SET TIME ZONE 'UTC';

-- 0. Control: si da 0 usuarios, RLS está tapando los datos y el resto no vale.
SELECT current_user AS rol, count(*) AS usuarios_visibles FROM users;

-- 1. Por manager: lo que mostraba la tarjeta (antes) y lo que muestra ahora (después).
--    «antes» = solo colaboradores, incluidos desactivados. «después» = todo reporte con licencia.
WITH act AS (
  SELECT a.user_id,
         max(GREATEST(a.started_at, a.completed_at)) AS ult_attempt,
         max(b.submitted_at) FILTER (WHERE b.status = 'completed') AS ult_bloque
  FROM learning_unit_attempts a
  LEFT JOIN block_progress b ON b.attempt_id = a.id
  GROUP BY a.user_id
), rep AS (
  SELECT r.id, r.manager_id, r.role::text AS rol, r.is_active, r.org_id, m.org_id AS mgr_org,
         r.last_login_at, act.ult_attempt, act.ult_bloque,
         COALESCE(GREATEST(act.ult_attempt, act.ult_bloque) >= now() - interval '21 days', false) AS activo
  FROM users r
  JOIN users m ON m.id = r.manager_id AND m.role = 'manager' AND NOT m.is_invited
  LEFT JOIN act ON act.user_id = r.id
  WHERE NOT r.is_invited
)
SELECT left(manager_id::text, 8) AS manager,
       count(*) FILTER (WHERE rol = 'collaborator' AND activo) AS activos_antes,
       count(*) FILTER (WHERE rol = 'collaborator')            AS equipo_antes,
       count(*) FILTER (WHERE is_active AND activo)            AS activos_despues,
       count(*) FILTER (WHERE is_active)                       AS equipo_despues,
       count(*) FILTER (WHERE rol <> 'collaborator')           AS causa_a_otro_rol,
       count(*) FILTER (WHERE NOT is_active)                   AS causa_a_desactivados,
       count(*) FILTER (WHERE org_id <> mgr_org)               AS en_otra_org
FROM rep
GROUP BY manager_id
ORDER BY activos_antes, equipo_antes DESC;

-- 2. Reportes de los managers que se veían en 0/#: rol, último login y última actividad.
--    Login reciente sin actividad = (b) o (c). Sin login en 21 d = (c), el dato es correcto.
WITH act AS (
  SELECT a.user_id,
         max(GREATEST(a.started_at, a.completed_at)) AS ult_attempt,
         max(b.submitted_at) FILTER (WHERE b.status = 'completed') AS ult_bloque
  FROM learning_unit_attempts a
  LEFT JOIN block_progress b ON b.attempt_id = a.id
  GROUP BY a.user_id
), rep AS (
  SELECT r.id, r.manager_id, r.role::text AS rol, r.is_active, r.org_id, m.org_id AS mgr_org,
         r.last_login_at, act.ult_attempt, act.ult_bloque,
         COALESCE(GREATEST(act.ult_attempt, act.ult_bloque) >= now() - interval '21 days', false) AS activo
  FROM users r
  JOIN users m ON m.id = r.manager_id AND m.role = 'manager' AND NOT m.is_invited
  LEFT JOIN act ON act.user_id = r.id
  WHERE NOT r.is_invited
), cero AS (
  SELECT manager_id FROM rep WHERE rol = 'collaborator'
  GROUP BY manager_id HAVING count(*) FILTER (WHERE activo) = 0
)
SELECT left(rep.manager_id::text, 8) AS manager, left(rep.id::text, 8) AS reporte, rol, is_active,
       last_login_at::date AS ult_login, ult_attempt::date, ult_bloque::date, activo
FROM rep JOIN cero USING (manager_id)
ORDER BY 1, activo DESC, rol;

-- 3. Causa (b): respuestas guardadas cuyo bloque no quedó «completed». Esperado: 0 y 0.
SELECT
  (SELECT count(DISTINCT (q.attempt_id, ub.id))
     FROM quiz_responses q
     JOIN learning_unit_attempts a ON a.id = q.attempt_id
     JOIN quiz_questions qq ON qq.id = q.question_id
     JOIN unit_blocks ub ON ub.unit_id = a.unit_id AND ub.block_id = qq.quiz_block_id
     LEFT JOIN block_progress b ON b.attempt_id = a.id AND b.unit_block_id = ub.id AND b.status = 'completed'
    WHERE b.attempt_id IS NULL) AS quiz_sin_bloque,
  (SELECT count(*)
     FROM reflection_texts t
     JOIN learning_unit_attempts a ON a.id = t.attempt_id
     JOIN unit_blocks ub ON ub.unit_id = a.unit_id AND ub.block_id = t.reflection_block_id
     LEFT JOIN block_progress b ON b.attempt_id = a.id AND b.unit_block_id = ub.id AND b.status = 'completed'
    WHERE b.attempt_id IS NULL) AS reflexion_sin_bloque;

-- 4. Causa (b), uso que no cuenta como actividad: sesiones en 21 d sin avance de contenido
--    (repasos, assessment o solo entrar). `last_active_at` depende del worker de Celery.
WITH act AS (
  SELECT a.user_id,
         max(GREATEST(a.started_at, a.completed_at)) AS ult_attempt,
         max(b.submitted_at) FILTER (WHERE b.status = 'completed') AS ult_bloque
  FROM learning_unit_attempts a
  LEFT JOIN block_progress b ON b.attempt_id = a.id
  GROUP BY a.user_id
), rep AS (
  SELECT r.id, r.manager_id, r.role::text AS rol, r.is_active, r.org_id, m.org_id AS mgr_org,
         r.last_login_at, act.ult_attempt, act.ult_bloque,
         COALESCE(GREATEST(act.ult_attempt, act.ult_bloque) >= now() - interval '21 days', false) AS activo
  FROM users r
  JOIN users m ON m.id = r.manager_id AND m.role = 'manager' AND NOT m.is_invited
  LEFT JOIN act ON act.user_id = r.id
  WHERE NOT r.is_invited
)
SELECT count(*) AS reportes_sin_actividad,
       count(*) FILTER (WHERE u.last_login_at  >= now() - interval '21 days') AS con_login_reciente,
       count(*) FILTER (WHERE u.last_active_at >= now() - interval '21 days') AS con_uso_reciente
FROM rep JOIN users u ON u.id = rep.id
WHERE NOT rep.activo AND rep.is_active;

-- 5. Causa (d): consultas auditadas de managers en 21 d. `con_target` es lo que cuenta «Revisó».
--    «roster» sin target es normal (listado del equipo).
SELECT l.resource, count(*) AS filas, count(l.target_user_id) AS con_target,
       count(DISTINCT l.actor_user_id) AS managers, max(l.accessed_at)::date AS ultima
FROM data_access_log l
JOIN users m ON m.id = l.actor_user_id AND m.role = 'manager'
WHERE l.accessed_at >= now() - interval '21 days'
GROUP BY l.resource ORDER BY 1;
