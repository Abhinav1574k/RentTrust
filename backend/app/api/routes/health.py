"""Health-check endpoints."""

from fastapi import APIRouter

from app.core.config import get_settings
from app.database import mongodb
from app.schemas.health import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Service and database health check")
async def health_check() -> HealthResponse:
    """Return service health and MongoDB connectivity status."""
    settings = get_settings()
    db_connected = await mongodb.ping()

    return HealthResponse(
        status="ok" if db_connected else "degraded",
        service=settings.APP_NAME,
        environment=settings.APP_ENV,
        version=settings.APP_VERSION,
        database="connected" if db_connected else "disconnected",
    )

