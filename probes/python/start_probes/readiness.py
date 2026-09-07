import time

READINESS_V1 = "life-readiness/v1"


def readiness_handler(service, read_checks, lease_seconds=30):
    """Return Framework-agnostic operational readiness state for `/ready`.

    Mirrors the Node `createReadinessHandler` API (see `@life/start-probes`).

    Returns a plain object with:
      - ``refresh()``: recompute the readiness snapshot from ``read_checks()``.
        Must be called after initialization completes (call it from a
        background ticker, or at the tail of your init sequence). Raises if
        ``read_checks()`` raises.
      - ``handler()``: serve the latest snapshot as a Flask/WSGI view returning
        ``(body, status)``. FAILS CLOSED (503) on a stale snapshot (older than
        ``lease_seconds``) or before any successful ``refresh()``.

    ATOMIC: ready is True only when every check returns True.
    FAILS CLOSED: empty checks, a thrown check, or a stale lease -> 503.
    NEVER true before initialization: before the first successful refresh the
    handler always returns 503, so the product can never advertise ready
    before init completes.

    Usage::

        from start_probes import readiness_handler

        def checks():
            return {"body_db": body_db_pool.ready, "door": door_valid}

        readiness = readiness_handler("vvault", checks, lease_seconds=30)
        app.add_url_rule("/ready", "ready", readiness.handler)

        # call periodically once init completes, e.g. every 10s:
        # readiness.refresh()

    Args:
        service (str): Product identifier.
        read_checks (callable): Returns dict subsystem -> bool. Must not raise
            on not-ready.
        lease_seconds (int): Max age (s) of a served snapshot.

    Returns:
        types.SimpleNamespace with ``handler`` and ``refresh``.
    """
    import types

    if not callable(read_checks):
        raise TypeError("start_probes: readiness_handler requires callable read_checks")
    if lease_seconds < 1:
        raise ValueError("start_probes: lease_seconds must be >= 1")

    state = {
        "snapshot": None,  # {"ready": bool, "checks": dict, "solved_at": float}
        "initialized": False,
    }

    def refresh():
        fresh = dict(read_checks())
        all_ready = bool(fresh) and all(fresh.values())
        state["initialized"] = state["initialized"] or all_ready
        state["snapshot"] = {
            "ready": all_ready and state["initialized"],
            "checks": fresh,
            "solved_at": time.time(),
        }
        return state["snapshot"]["ready"]

    def handler():
        now = time.time()
        snap = state["snapshot"]
        stale = snap is None or (now - snap["solved_at"]) > lease_seconds
        ready = snap is not None and snap["ready"] and not stale
        checks = snap["checks"] if snap is not None else {}
        body = {
            "ready": ready,
            "service": service,
            "contract": READINESS_V1,
            "checks": checks,
            "lease_seconds": lease_seconds,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        return body, 200 if ready else 503

    return types.SimpleNamespace(handler=handler, refresh=refresh)
