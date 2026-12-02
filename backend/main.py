"""FastAPI application entrypoint for RentTrust."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import api_router
from app.core.config import get_settings, validate_production_settings
from app.core.security import hash_password
from app.database import mongodb

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


async def _bootstrap_reviewer_if_configured() -> None:
    """Optionally ensure a configured reviewer account exists without hardcoding secrets."""
    settings = get_settings()
    email = settings.REVIEWER_BOOTSTRAP_EMAIL.strip().lower()
    password = settings.REVIEWER_BOOTSTRAP_PASSWORD
    if not email or not password:
        return
    users = mongodb.get_collection("users")
    existing = await users.find_one({"email": email}, {"_id": 1})
    if existing is None:
        now = datetime.now(timezone.utc)
        await users.insert_one(
            {
                "user_id": str(uuid.uuid4()),
                "full_name": settings.REVIEWER_BOOTSTRAP_NAME.strip() or "RentTrust Reviewer",
                "email": email,
                "password_hash": hash_password(password),
                "role": "reviewer",
                "phone_number": None,
                "profile_picture": None,
                "account_status": "active",
                "email_verified": True,
                "verification_status": "approved",
                "created_at": now,
                "updated_at": now,
            }
        )
        logger.info("Bootstrapped configured reviewer account '%s'.", email)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Manage startup and shutdown resources."""
    settings = get_settings()
    validate_production_settings(settings)
    await mongodb.connect()
    await _bootstrap_reviewer_if_configured()
    try:
        yield
    finally:
        await mongodb.close()


def create_application() -> FastAPI:
    """Construct and configure the FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="RentTrust backend API.",
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        openapi_url=None if settings.is_production else "/openapi.json",
        lifespan=lifespan,
    )

    @application.middleware("http")
    async def csrf_origin_check_middleware(request: Request, call_next):
        """Enforce trusted Origin on cookie-authenticated state-changing browser requests."""
        if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            origin = request.headers.get("origin")
            has_cookie = settings.COOKIE_NAME in request.cookies
            if origin and has_cookie:
                forwarded_proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
                req_scheme = forwarded_proto or request.url.scheme
                req_host = (
                    request.headers.get("x-forwarded-host", "").split(",")[0].strip()
                    or request.headers.get("host", "")
                )
                if not settings.is_trusted_origin(origin, scheme=req_scheme, host=req_host):
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Cross-site state-changing request origin rejected."},
                    )
        return await call_next(request)

    # Registered after http middlewares so CORSMiddleware is outermost in Starlette's stack
    # and attaches Access-Control-Allow-Origin headers even to middleware/route error responses.
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled server error: %s", type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected internal error occurred."},
        )

    application.include_router(api_router, prefix=settings.API_PREFIX)

    @application.get("/", tags=["Root"])
    async def root() -> dict[str, str]:
        return {
            "service": settings.APP_NAME,
            "status": "running",
            "health": f"{settings.API_PREFIX}/health",
        }

    return application


app = create_application()
