import socket
import time


def is_port_available(port, host="127.0.0.1", timeout_ms=2000):
    """Return True if nothing is listening on (port, host)."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(timeout_ms / 1000.0)
    try:
        result = sock.connect_ex((host, port))
        return not (result == 0)
    except (socket.timeout, OSError):
        return True
    finally:
        sock.close()


def wait_for_port(port, host="127.0.0.1", timeout_ms=10000, interval_ms=250):
    """Poll until a port becomes available (no listener) or timeout."""
    deadline = time.monotonic() + (timeout_ms / 1000.0)
    while time.monotonic() < deadline:
        if is_port_available(port, host):
            return True
        time.sleep(interval_ms / 1000.0)
    return False
