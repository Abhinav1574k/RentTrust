"""Application settings loaded from environment variables."""

from functools import lru_cache
import logging
from pathlib import Path
from typing import List, Literal, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = str(Path(__file__).resolve().parents[2] / ".env")
logger = logging.getLogger(__name__)


class Settings(BaseSettings):
    """Centralized configuration for the RentTrust FastAPI backend."""

    APP_NAME: str = "RentTrust API"
    APP_ENV: str = "development"
    APP_VERSION: str = "0.4.0"
    API_PREFIX: str = "/api"

    HOST: str = "0.0.0.0"
    PORT: int = 8000

    MONGODB_URI: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "renttrust"
    MONGODB_CONNECT_TIMEOUT_MS: int = 5000

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    COOKIE_NAME: str = "renttrust_access_token"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    COOKIE_DOMAIN: Optional[str] = None

    DOCUMENT_STORAGE_BACKEND: str = "local_private"
    LOCAL_PRIVATE_STORAGE_DIR: str = "./private_storage"
    MAX_UPLOAD_SIZE_MB: int = 5

    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    REVIEWER_BOOTSTRAP_EMAIL: str = ""
    REVIEWER_BOOTSTRAP_PASSWORD: str = ""
    REVIEWER_BOOTSTRAP_NAME: str = "RentTrust Reviewer"

    # Phase 4: Property image storage & publication policy
    PROPERTY_IMAGE_STORAGE_BACKEND: str = "local_public"
    LOCAL_PROPERTY_IMAGE_DIR: str = "./property_images"
    MAX_IMAGE_SIZE_MB: int = 5
    MAX_PROPERTY_IMAGES: int = 8
    REQUIRE_VERIFIED_OWNER_TO_PUBLISH: bool = True
    REQUIRE_VERIFIED_PROPERTY_TO_PUBLISH: bool = True

    # Phase 8: Gemini AI Integration
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_TIMEOUT_SECONDS: int = 20
    AI_RATE_LIMIT_MAX_REQUESTS: int = 15
    AI_RATE_LIMIT_WINDOW_SECONDS: int = 60

    model_config = SettingsConfigDict(
        env_file=_BACKEND_ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        """Return True when running in production environment mode."""
        return self.APP_ENV.strip().lower() == "production"

    @property
    def cors_origins_list(self) -> List[str]:
        """Return parsed list of allowed CORS origins without trailing slashes."""
        return [origin.strip().rstrip("/") for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    def is_trusted_origin(self, origin: Optional[str], *, scheme: str = "https", host: str = "") -> bool:
        """Check if a browser Origin header belongs to configured frontend origins or current host."""
        if not origin:
            return True
        normalized = origin.strip().rstrip("/")
        allowed = set(self.cors_origins_list)
        if host:
            allowed.add(f"{scheme}://{host}".rstrip("/"))
        return normalized in allowed


def validate_production_settings(settings: Settings) -> None:
    """Validate security-critical settings when running in APP_ENV=production."""
    if not settings.is_production:
        return

    if (
        not settings.JWT_SECRET_KEY
        or "change-this" in settings.JWT_SECRET_KEY.lower()
        or len(settings.JWT_SECRET_KEY) < 32
    ):
        raise RuntimeError(
            "Production startup blocked: JWT_SECRET_KEY must be a strong secret of at least 32 characters."
        )

    if settings.COOKIE_SAMESITE == "none" and not settings.COOKIE_SECURE:
        raise RuntimeError(
            "Production startup blocked: COOKIE_SECURE=true is required when COOKIE_SAMESITE=none."
        )

    if "*" in settings.cors_origins_list:
        raise RuntimeError(
            "Production startup blocked: CORS_ORIGINS cannot contain '*' when credentialed cookies are enabled."
        )

    if not settings.COOKIE_SECURE:
        logger.warning("APP_ENV=production with COOKIE_SECURE=false; enable COOKIE_SECURE=true behind HTTPS.")

    if "localhost" in settings.MONGODB_URI or "127.0.0.1" in settings.MONGODB_URI:
        logger.warning("APP_ENV=production is pointing at a local MongoDB URI instead of MongoDB Atlas.")

    if settings.DOCUMENT_STORAGE_BACKEND != "cloudinary":
        logger.warning(
            "APP_ENV=production is using local_private verification document storage; configure Cloudinary "
            "or a mounted persistent disk for durable storage across deployments."
        )

    if settings.PROPERTY_IMAGE_STORAGE_BACKEND != "cloudinary":
        logger.warning(
            "APP_ENV=production is using local_public property image storage; configure Cloudinary "
            "or a mounted persistent disk for durable storage across deployments."
        )


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
