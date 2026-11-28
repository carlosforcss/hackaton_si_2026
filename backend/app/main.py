import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app import cache, mongo
from app.database import engine
from app.errors import install_error_handlers
from app.routers import access, agent as agent_router, auth, cases, catalog, portal, public, users
from app.utils.correlation import CorrelationIdMiddleware

logger = logging.getLogger("app.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        yield
    finally:
        await engine.dispose()
        await mongo.close()
        await cache.close()


app = FastAPI(
    title="Folio API",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.add_middleware(CorrelationIdMiddleware)
install_error_handlers(app)

app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(access.router, prefix="/api")
app.include_router(catalog.router, prefix="/api")
app.include_router(cases.router, prefix="/api")
app.include_router(public.router, prefix="/api")
app.include_router(agent_router.router, prefix="/api")
app.include_router(portal.router, prefix="/api")


async def _check_postgres() -> None:
    async with engine.connect() as connection:
        await connection.execute(text("SELECT 1"))


# Orchestration probes. Liveness reports only that the process serves requests;
# readiness also proves every data source answers.
@app.get("/health/live")
async def health_live():
    return {"status": "ok"}


@app.get("/health/ready")
async def health_ready():
    names = ("postgres", "mongo", "redis")
    results = await asyncio.gather(
        _check_postgres(), mongo.ping(), cache.ping(), return_exceptions=True
    )
    checks: dict[str, str] = {}
    for name, result in zip(names, results):
        if isinstance(result, BaseException):
            logger.error("readiness check failed: %s", name, exc_info=result)
            checks[name] = "down"
        else:
            checks[name] = "ok"
    if "down" in checks.values():
        return JSONResponse({"status": "unavailable", "checks": checks}, status_code=503)
    return {"status": "ready", "checks": checks}
