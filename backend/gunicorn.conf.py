import os

bind = "0.0.0.0:8000"
worker_class = "gthread"
workers = int(os.environ.get("WEB_CONCURRENCY", "2"))
threads = int(os.environ.get("GUNICORN_THREADS", "4"))
timeout = int(os.environ.get("GUNICORN_TIMEOUT", "30"))
graceful_timeout = 20
# Above the 2 min idle time Caddy keeps upstream connections for: the default 2 s raced with the
# 2 s queue polling (Caddy reused a connection gunicorn was just closing -> 502 on POST).
keepalive = int(os.environ.get("GUNICORN_KEEPALIVE", "125"))
worker_tmp_dir = "/dev/shm"  # heartbeat files in RAM, so the container may have a read-only rootfs
errorlog = "-"
