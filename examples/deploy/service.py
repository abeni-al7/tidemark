"""The demo order service and its worker.

VERSION=1 is the release before the deploy. VERSION=2 adds an in-process cart
cache with a 50 ms timeout that cannot keep up under load (it times out and
falls back to the database), forgets to write the audit line on checkout, and
answers 503 from order reads when the cache times out. The slower fallback
makes the payment provider time out more often, so payment retries go up.

Everything is simulated in process (sleeps stand in for the database, the
cache and the provider); the logs are real, written by the standard logging
module while the service handles real HTTP requests.
"""

import asyncio
import json
import logging
import os
import random
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

VERSION = int(os.environ.get("VERSION", "1"))
LOG_DIR = os.environ.get("LOG_DIR", ".")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "time": datetime.fromtimestamp(record.created, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "level": record.levelname.lower(),
            "msg": record.getMessage(),
        }
        entry.update(getattr(record, "fields", {}))
        return json.dumps(entry)


def make_logger(name: str, path: str, formatter: logging.Formatter) -> logging.Logger:
    handler = logging.FileHandler(path, mode="a")
    handler.setFormatter(formatter)
    logger = logging.getLogger(name)
    logger.handlers[:] = [handler]
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logger


log = make_logger("orders", os.path.join(LOG_DIR, "orders.jsonl"), JsonFormatter())
plain = logging.Formatter("%(asctime)s.%(msecs)03dZ %(levelname)s %(message)s", "%Y-%m-%dT%H:%M:%S")
plain.converter = time.gmtime
wlog = make_logger("worker", os.path.join(LOG_DIR, "worker.log"), plain)


def info(msg: str, **fields) -> None:
    log.info(msg, extra={"fields": fields})


class Cache:
    """A cart cache that slows down as more requests use it at once."""

    def __init__(self) -> None:
        self.inflight = 0

    async def get(self, key: str) -> str | None:
        self.inflight += 1
        try:
            await asyncio.sleep(0.006 + 0.03 * self.inflight * random.random())
            return None if random.random() < 0.3 else f"cached:{key}"
        finally:
            self.inflight -= 1


cache = Cache()
queue: asyncio.Queue = asyncio.Queue()


async def database(ms: float) -> None:
    await asyncio.sleep(ms / 1000 * random.uniform(0.6, 1.4))


async def load_cart(order_id: int) -> tuple[str, bool]:
    """Returns where the cart came from and whether the cache timed out."""
    if VERSION >= 2:
        try:
            hit = await asyncio.wait_for(cache.get(f"cart:{order_id}"), timeout=0.05)
            if hit:
                return "cache", False
        except TimeoutError:
            log.error("cache read timed out after 50ms", extra={"fields": {"key": f"cart:{order_id}"}})
            await database(40)
            return "database", True
    await database(18)
    return "database", False


async def charge(order_id: int, slow: bool) -> None:
    """The payment provider times out now and then, more often after a slow cart load."""
    for attempt in range(1, 4):
        await asyncio.sleep(random.uniform(0.01, 0.03))
        fails = random.random() < (0.35 if slow else 0.04)
        if not fails:
            info("payment captured", order=order_id, attempt=attempt)
            return
        log.warning("payment provider timed out, retrying", extra={"fields": {"order": order_id, "attempt": attempt}})
    log.error("payment failed after 3 attempts", extra={"fields": {"order": order_id}})
    raise HTTPException(502, "payment failed")


async def worker() -> None:
    while True:
        job = await queue.get()
        start = time.perf_counter()
        await asyncio.sleep(random.uniform(0.005, 0.03))
        wlog.info("picked job %d from queue %s", job["id"], job["queue"])
        if job["queue"] == "emails":
            wlog.info("sent receipt to %s for order %d", job["email"], job["order"])
        else:
            wlog.info("exported order %d to warehouse in %dms", job["order"], (time.perf_counter() - start) * 1000)
        if random.random() < 0.01:
            wlog.warning("job %d took longer than expected, %d jobs waiting", job["id"], queue.qsize())


@asynccontextmanager
async def lifespan(_: FastAPI):
    info("service starting", version=VERSION, pid=os.getpid())
    wlog.info("worker starting with %d slots", 4)
    tasks = [asyncio.create_task(worker()) for _ in range(4)]
    yield
    for t in tasks:
        t.cancel()
    info("service stopping", version=VERSION)
    wlog.info("worker stopped")


app = FastAPI(lifespan=lifespan)
job_ids = iter(range(10**9))


@app.middleware("http")
async def access_log(request: Request, call_next):
    start = time.perf_counter()
    request_id = uuid.uuid4().hex[:16]
    try:
        response = await call_next(request)
        status = response.status_code
    except Exception:
        status = 500
        response = JSONResponse({"error": "internal"}, status_code=500)
    route = request.scope.get("route")
    info(
        "request finished",
        method=request.method,
        route=route.path if route else request.url.path,
        status=status,
        ms=round((time.perf_counter() - start) * 1000, 1),
        request_id=request_id,
    )
    return response


@app.get("/orders/{order_id}")
async def get_order(order_id: int):
    source, timed_out = await load_cart(order_id)
    if timed_out and VERSION >= 2 and random.random() < 0.5:
        raise HTTPException(503, "cart unavailable")
    if random.random() < 0.03:
        raise HTTPException(404, "no such order")
    return {"order": order_id, "cart": source}


@app.post("/checkout/{order_id}")
async def checkout(order_id: int):
    _, timed_out = await load_cart(order_id)
    await database(10)
    await charge(order_id, slow=timed_out)
    if VERSION == 1:
        info("audit record written", order=order_id, action="checkout")
    queue.put_nowait({"id": next(job_ids), "queue": "emails", "order": order_id, "email": f"customer{order_id % 500}@example.com"})
    queue.put_nowait({"id": next(job_ids), "queue": "exports", "order": order_id})
    return {"order": order_id, "status": "paid"}


@app.get("/search")
async def search(q: str = ""):
    await database(25)
    return {"q": q, "results": random.randint(0, 40)}
