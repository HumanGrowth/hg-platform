"""Config de Celery: resiliencia ante cortes de Redis y beat_schedule intacto.

No abre conexiones: comprueba que las opciones llegan a los objetos que las usan
(kombu ignora en silencio una transport option mal escrita).
"""
from __future__ import annotations

import socket

from celery.schedules import crontab
from kombu.transport.redis import Channel

from hg.celery_app import celery_app


def test_beat_schedule_unchanged() -> None:
    assert celery_app.conf.beat_schedule == {
        "send-engagement-reminders-daily": {
            "task": "notifications.send_engagement_reminders",
            "schedule": crontab(hour=9, minute=0),
        },
        "send-content-unlocked": {
            "task": "notifications.send_content_unlocked",
            "schedule": crontab(minute="*/15"),
        },
        "send-leader-weekly-digest": {
            "task": "notifications.send_leader_weekly_digest",
            "schedule": crontab(day_of_week="mon", hour=8, minute=0),
        },
    }


def test_scheduled_tasks_are_registered() -> None:
    celery_app.loader.import_default_modules()
    for entry in celery_app.conf.beat_schedule.values():
        assert entry["task"] in celery_app.tasks


def test_broker_reconnects_without_limit() -> None:
    conf = celery_app.conf
    assert conf.broker_connection_retry_on_startup is True
    assert conf.broker_connection_max_retries is None
    assert conf.worker_cancel_long_running_tasks_on_connection_loss is True


def test_broker_transport_options_exist_in_installed_kombu() -> None:
    options = celery_app.conf.broker_transport_options
    assert options["socket_keepalive"] is True
    assert options["socket_keepalive_options"][socket.TCP_KEEPCNT] == 3
    assert options["health_check_interval"] == 30
    assert options["retry_on_timeout"] is True
    assert set(options) <= set(Channel.from_transport_options)
    # Por debajo del BRPOP (1 s) un worker ocioso reconectaría en bucle.
    assert options["socket_timeout"] > 1
    assert options["socket_connect_timeout"] > 0


def test_result_backend_receives_socket_options() -> None:
    params = celery_app.backend.connparams
    assert params["socket_keepalive"] is True
    assert params["health_check_interval"] == 30
    assert params["retry_on_timeout"] is True
    assert params["socket_timeout"] == 15
    assert params["socket_connect_timeout"] == 5
