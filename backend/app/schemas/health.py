"""Health-check response schema."""

from typing import Literal
from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Public service and database health status without sensitive details."""

    status: Literal["ok", "degraded"]
    service: str
    environment: str
    version: str
    database: Literal["connected", "disconnected"]

