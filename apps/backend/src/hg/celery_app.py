"""Celery application — broker, result backend and task autodiscovery."""
from __future__ import annotations

import socket

from celery import Celery
from celery.schedules import crontab

from hg.config import get_settings

settings = get_settings()

# Conexión a Redis (broker y result backend). Sin timeouts, una conexión medio
# abierta (el otro extremo desaparece sin cerrar el socket) deja al proceso
# colgado sin error ni log. `SOCKET_TIMEOUT` tiene que ser mayor que el BRPOP de
# kombu (1 s); si no, un worker ocioso reconectaría todo el tiempo.
REDIS_SOCKET_TIMEOUT_SECONDS = 15
REDIS_CONNECT_TIMEOUT_SECONDS = 5
REDIS_HEALTH_CHECK_SECONDS = 30

# El worker espera mensajes en el event loop, donde `socket_timeout` no aplica:
# lo único que detecta ahí una conexión muerta es el keepalive de TCP, y el
# default de Linux recién prueba a las 2 h. Así son ~90 s (60 + 3 x 10).
# `hasattr`: macOS no expone TCP_KEEPIDLE.
REDIS_KEEPALIVE_OPTIONS = {
    getattr(socket, name): value
    for name, value in (("TCP_KEEPIDLE", 60), ("TCP_KEEPINTVL", 10), ("TCP_KEEPCNT", 3))
    if hasattr(socket, name)
}

celery_app = Celery(
    "hg",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
    include=[
        "hg.modules.identity.tasks",
        "hg.modules.notifications.tasks",
        "hg.modules.learning.tasks",
        "hg.modules.analytics.tasks",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="America/Costa_Rica",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=300,
    worker_max_tasks_per_child=200,
    # ── Resiliencia ante cortes del broker ──
    broker_connection_retry_on_startup=True,
    # None = reintentar sin límite. Con el default (100), el proceso termina si Redis no vuelve en ~46 min.
    broker_connection_max_retries=None,
    broker_transport_options={
        "socket_keepalive": True,
        "socket_keepalive_options": REDIS_KEEPALIVE_OPTIONS,
        "socket_timeout": REDIS_SOCKET_TIMEOUT_SECONDS,
        "socket_connect_timeout": REDIS_CONNECT_TIMEOUT_SECONDS,
        "health_check_interval": REDIS_HEALTH_CHECK_SECONDS,
        "retry_on_timeout": True,
    },
    # El result backend no lee opciones de socket de
    # `result_backend_transport_options`: usa estos settings `redis_*`.
    redis_socket_keepalive=True,
    redis_socket_timeout=REDIS_SOCKET_TIMEOUT_SECONDS,
    redis_socket_connect_timeout=REDIS_CONNECT_TIMEOUT_SECONDS,
    redis_backend_health_check_interval=REDIS_HEALTH_CHECK_SECONDS,
    redis_retry_on_timeout=True,
    # Solo afecta a tasks con `acks_late` (hoy ninguna): las cancela al perder la
    # conexión, porque el broker las va a reentregar.
    worker_cancel_long_running_tasks_on_connection_loss=True,
    # Requiere un proceso `celery beat` corriendo aparte del worker (ver
    # docker-compose.yml servicio `beat`; en Railway necesita su propio
    # servicio con el comando de beat — no lo levanta el worker solo).
    beat_schedule={
        "send-engagement-reminders-daily": {
            "task": "notifications.send_engagement_reminders",
            # 09:00 hora Costa Rica — mañana, antes de que arranque el día.
            "schedule": crontab(hour=9, minute=0),
        },
        # "Te llegará un correo cuando tu organización te asigne módulos".
        "send-content-unlocked": {
            "task": "notifications.send_content_unlocked",
            "schedule": crontab(minute="*/15"),
        },
        # Resumen semanal del líder (ADR-0018): lunes 08:00 hora Costa Rica.
        "send-leader-weekly-digest": {
            "task": "notifications.send_leader_weekly_digest",
            "schedule": crontab(day_of_week="mon", hour=8, minute=0),
        },
    },
)
