"""Records Tidemark's example logs: runs the demo service on version 1, then on
version 2, each under the same load, and writes their logs side by side and as
one file with the deploy in the middle.

    uv run python record.py ../../web/src/examples
"""

import asyncio
import os
import random
import shutil
import subprocess
import sys
import tempfile
import time

import httpx

PORT = 9201
SECONDS = int(os.environ.get("SECONDS_PER_VERSION", "60"))


async def load(seconds: int) -> None:
    async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{PORT}", timeout=10) as client:
        stop = time.monotonic() + seconds

        async def user() -> None:
            while time.monotonic() < stop:
                r = random.random()
                try:
                    if r < 0.55:
                        await client.get(f"/orders/{random.randint(1, 5000)}")
                    elif r < 0.8:
                        await client.post(f"/checkout/{random.randint(1, 5000)}")
                    else:
                        await client.get("/search", params={"q": random.choice(["boots", "socks", "hat", "scarf"])})
                except httpx.HTTPError:
                    pass
                await asyncio.sleep(random.uniform(0.1, 0.4))

        await asyncio.gather(*(user() for _ in range(12)))


def run(version: int, log_dir: str) -> None:
    env = {**os.environ, "VERSION": str(version), "LOG_DIR": log_dir}
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "service:app", "--port", str(PORT), "--log-level", "warning"],
        env=env,
    )
    try:
        for _ in range(50):
            try:
                httpx.get(f"http://127.0.0.1:{PORT}/search", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.2)
        asyncio.run(load(SECONDS))
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def main(out: str) -> None:
    os.makedirs(out, exist_ok=True)
    random.seed(7)
    dirs = []
    for version in (1, 2):
        d = tempfile.mkdtemp(prefix=f"tidemark-v{version}-")
        print(f"recording version {version} for {SECONDS} s")
        run(version, d)
        dirs.append(d)
    for version, d in zip((1, 2), dirs):
        shutil.copy(os.path.join(d, "orders.jsonl"), os.path.join(out, f"orders-v{version}.jsonl"))
        shutil.copy(os.path.join(d, "worker.log"), os.path.join(out, f"worker-v{version}.log"))
    # The same service as one log across the deploy.
    with open(os.path.join(out, "orders-deploy.jsonl"), "w") as f:
        for d in dirs:
            with open(os.path.join(d, "orders.jsonl")) as part:
                shutil.copyfileobj(part, f)
    for d in dirs:
        shutil.rmtree(d)
    print("written to", out)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
