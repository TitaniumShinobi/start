import time


def wait_for_dependencies(gates, timeout_ms=15000, interval_ms=500):
    """Wait until every dependency gate reports ready, or timeout.

    Args:
        gates (list[tuple[str, callable]]): (name, check_fn) where check_fn
            returns bool. Required gates are those present; if any gate is
            unready or raises by deadline, the result reports ready=False.
        timeout_ms (int): Total wait budget.
        interval_ms (int): Poll interval.

    Returns:
        dict: {"ready": bool, "unready": list[str], "failures": list[str]}
    """
    deadline = time.monotonic() + (timeout_ms / 1000.0)

    while time.monotonic() < deadline:
        unready, failures = _evaluate(gates)
        if not unready:
            return {"ready": True, "unready": [], "failures": []}
        time.sleep(interval_ms / 1000.0)

    unready, failures = _evaluate(gates)
    return {"ready": False, "unready": unready, "failures": failures}


def _evaluate(gates):
    unready = []
    failures = []
    for name, check in gates:
        try:
            ok = check()
            if not ok:
                unready.append(name)
        except Exception:  # noqa: BLE001
            failures.append(name)
            unready.append(name)
    return unready, failures
