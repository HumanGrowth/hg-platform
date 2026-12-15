# Railway

Tres servicios, los tres con el build de `apps/backend/Dockerfile`. Solo cambia el start command:

| Servicio | Start command | Sirve HTTP |
|---|---|---|
| `hg-backend` | `uvicorn hg.main:app --host 0.0.0.0 --port $PORT` | Sí (`GET /health` → 200) |
| `hg-worker` | `celery -A hg.celery_app worker --loglevel=info --concurrency=2 --without-gossip --without-mingle` | No |
| `hg-beat` | `celery -A hg.celery_app beat --loglevel=info -s /tmp/celerybeat-schedule` | No |

Variables (configurar en Railway, **no commit**): ver `.env.example`. La configuración se hace en el panel: no hay
`railway.toml`/`railway.json` en el repo.

## Por qué esos flags

- `--concurrency=2`: sin el flag, Celery abre un proceso por CPU **del host**, no del plan. Medido en reposo con la
  imagen del backend: 148 MB con 2 procesos, 442 MB con 8 y 1,58 GB con 32.
- `--without-gossip --without-mingle`: coordinación entre varios workers; con uno solo es tráfico extra en Redis.
- `-s /tmp/celerybeat-schedule`: el contenedor corre como usuario `hg` y `/app` es de root. Sin el flag, beat termina al
  arrancar con `Permission denied: 'celerybeat-schedule'`. El archivo se pierde en cada deploy; no afecta, porque el
  schedule sale del código.
- **Un solo `hg-beat`** (1 réplica): dos publican cada tarea dos veces.

## Qué revisar en el panel

- [ ] **Start commands** de worker y beat iguales a la tabla.
- [ ] **Restart policy** de worker y beat: que reinicie siempre (`Always`). Con `On Failure` hay un máximo de
      reintentos; si se agota, el servicio queda caído.
- [ ] **Healthcheck path vacío** en worker y beat: no abren ningún puerto, así que un healthcheck HTTP falla siempre.
      En `hg-backend` sí va `/health`.
- [ ] **`CELERY_BROKER_URL` y `CELERY_RESULT_BACKEND` por la red privada** (host `*.railway.internal`), en los tres
      servicios. Si el host es el proxy público (`*.proxy.rlwy.net`), cambiarlo: suma un intermediario que puede cortar
      o dejar muda una conexión.
- [ ] **Memoria** de `hg-worker` y de Redis en las horas previas a una caída.

## Si worker o beat se caen

Buscar en los logs de los 15 minutos previos:

| Log | Qué indica |
|---|---|
| `Connection to broker lost`, `Timeout reading from socket` | Se cortó Redis. El proceso debería reconectar solo |
| `Error 111` (connection refused) repetido | Redis caído: mirar el servicio de Redis |
| `Killed`, `exit 137`, `WorkerLostError` | Sin memoria: mirar el gráfico de memoria y `--concurrency` |
| `Permission denied: 'celerybeat-schedule'` | Falta `-s /tmp/celerybeat-schedule` |
| Nada, y el proceso sigue vivo sin procesar | Conexión muerta sin detectar. Lo cubre el keepalive de `hg/celery_app.py` (~90 s) |
