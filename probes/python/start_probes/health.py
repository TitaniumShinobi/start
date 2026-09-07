import time

HEALTH_V1 = "life-health/v1"


def health_handler(service, start_time=None):
    """Return a Flask-compatible liveness handler for `/health`.

    Returns 200 as soon as invoked. Does NOT check external dependencies.
    Distinct from `/ready` operational readiness.

    Usage::

        from start_probes import health_handler
        app.add_url_rule("/health", "health", health_handler("cleanhouse"))

    Args:
        service (str): Product identifier.
        start_time (callable, optional): Callable returning process start epoch.

    Returns:
        callable: Flask view function returning a tuple (body, status).
    """

    if start_time is None:
        start_time = lambda: time.time() - (time.process_time() or 0)

    begun = start_time()

    def view():
        body = {
            "ok": True,
            "service": service,
            "contract": HEALTH_V1,
            "uptime_seconds": int(max(0, time.time() - begun)),
        }
        return body, 200

    return view
