import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Depends
from fastapi.responses import Response
from app.database import engine, Base
from app.auth import router as auth_router, get_current_user
import app.models
from app.tasks import archive_expired_open_tasks, router as tasks_router
from app.users import router as users_router
from fastapi.middleware.cors import CORSMiddleware
from app.chat import router as chat_router, project_router
from app.ideas import router as ideas_router
from app.notifications import router as notifications_router
from fastapi.staticfiles import StaticFiles


logger = logging.getLogger(__name__)

class PublicStaticFiles(StaticFiles):
    async def get_response(self, path, scope):
        normalized_path = "/".join(
            part for part in path.replace("\\", "/").split("/") if part not in {"", "."}
        ).casefold()
        if normalized_path == "uploads/chat" or normalized_path.startswith("uploads/chat/"):
            return Response(status_code=404)
        return await super().get_response(path, scope)


async def _archive_expired_tasks_periodically() -> None:
    while True:
        try:
            closed_count = await asyncio.to_thread(archive_expired_open_tasks)
            if closed_count:
                logger.info("Archived %s expired open task(s)", closed_count)
        except Exception:
            logger.exception("Could not archive expired open tasks")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    cleanup_task = asyncio.create_task(_archive_expired_tasks_periodically())
    try:
        yield
    finally:
        cleanup_task.cancel()
        try:
            await cleanup_task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="Startup Hybrid API", version="1.0.0", lifespan=lifespan)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
app.mount("/static", PublicStaticFiles(directory=STATIC_DIR), name="static")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],  # адрес фронта
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)
app.include_router(tasks_router)
app.include_router(users_router)
app.include_router(chat_router)
app.include_router(project_router)
app.include_router(ideas_router)
app.include_router(notifications_router)

@app.get("/health")
async def health():
    return {"status": "ok"}

@app.get("/db-check")
async def db_check(current_user=Depends(get_current_user)):
    from sqlalchemy import text
    from app.database import engine
    with engine.connect() as conn:
        result = conn.execute(text("SELECT 1"))
        val = result.scalar()
    return {"database": "connected", "select": val}
