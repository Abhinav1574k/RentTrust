"""Root API router aggregating versioned or modular routes."""

from fastapi import APIRouter

from app.api.routes.admin import router as admin_router
from app.api.routes.admin_verifications import router as admin_verifications_router
from app.api.routes.ai import router as ai_router
from app.api.routes.applications import router as applications_router
from app.api.routes.auth import router as auth_router
from app.api.routes.conversations import router as conversations_router
from app.api.routes.favorites import router as favorites_router
from app.api.routes.health import router as health_router
from app.api.routes.notifications import router as notifications_router
from app.api.routes.properties import router as properties_router
from app.api.routes.reports import router as reports_router
from app.api.routes.users import router as users_router
from app.api.routes.verifications import router as verifications_router
from app.api.routes.ws_messages import router as ws_messages_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(verifications_router)
api_router.include_router(admin_router)
api_router.include_router(admin_verifications_router)
api_router.include_router(properties_router)
api_router.include_router(favorites_router)
api_router.include_router(applications_router)
api_router.include_router(notifications_router)
api_router.include_router(conversations_router)
api_router.include_router(ws_messages_router)
api_router.include_router(ai_router)
api_router.include_router(reports_router)

