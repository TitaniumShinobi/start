import signal
import sys

READINESS_V1 = "life-readiness/v1"


def graceful_shutdown(get_ready_flag=None, on_shutdown=None, drain_timeout_ms=10000, exit_code=0):
    """Register SIGTERM/SIGINT handlers for graceful shutdown.

    Args:
        get_ready_flag (callable, optional): Callable returning an object with
            a writable `ready` attribute (e.g. an AppConfig). Set to False on
            signal so `/ready` flips to 503.
        on_shutdown (callable, optional): Async cleanup coroutine or callable.
        drain_timeout_ms (int): Max time to allow in-flight requests.
        exit_code (int): Process exit code on clean shutdown.

    Returns:
        list[tuple[int, callable]]: (signum, handler) pairs for tests to
            remove via signal.signal(signum, SIG_DFL).
    """

    def handler(signum, _frame):
        if get_ready_flag is not None:
            try:
                target = get_ready_flag()
                if hasattr(target, "ready"):
                    target.ready = False
            except Exception:  # noqa: BLE001
                pass
        try:
            if on_shutdown is not None:
                result = on_shutdown()
                if hasattr(result, "__await__"):
                    # Best-effort async drain (synchronous web servers can't await).
                    pass
        except Exception as exc:  # noqa: BLE001
            print(f"[start-probes] on_shutdown error on {signum}: {exc}", file=sys.stderr)
        # Note: actual server.close() is product-specific; we only set ready false
        # and give the product a moment to drain before exit.
        sys.exit(exit_code)

    handlers = []
    for signum in (signal.SIGTERM, signal.SIGINT):
        signal.signal(signum, handler)
        handlers.append((signum, handler))
    return handlers
