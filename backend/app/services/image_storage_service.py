"""Property image validation and storage abstraction (separate from private verification storage)."""

from abc import ABC, abstractmethod
import base64
import hashlib
from pathlib import Path
import re
import time
from typing import Optional, Tuple
import uuid

from fastapi import HTTPException, UploadFile, status
import httpx

from app.core.config import get_settings
from app.services.storage_service import sanitize_filename

ALLOWED_IMAGE_MIMES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def detect_image_mime(data: bytes) -> Optional[str]:
    """Inspect magic bytes to confirm JPEG, PNG, or WebP."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


async def validate_and_read_property_image(upload: UploadFile) -> Tuple[bytes, str, str, int]:
    """Strictly validate property image size, magic bytes, and MIME type on backend."""
    settings = get_settings()
    max_bytes = settings.MAX_IMAGE_SIZE_MB * 1024 * 1024

    content = await upload.read(max_bytes + 1)
    size = len(content)

    if size == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )

    if size > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Image exceeds maximum allowed size of {settings.MAX_IMAGE_SIZE_MB} MB.",
        )

    detected_mime = detect_image_mime(content)
    if detected_mime is None or detected_mime not in ALLOWED_IMAGE_MIMES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported image format. Only JPEG, PNG, and WebP images are allowed.",
        )

    declared = (upload.content_type or "").lower().strip()
    if declared == "image/jpg":
        declared = "image/jpeg"
    if declared and declared != "application/octet-stream" and declared != detected_mime:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image content does not match its declared MIME type.",
        )

    safe_name = sanitize_filename(upload.filename)
    return content, detected_mime, safe_name, size


class BasePropertyImageStorage(ABC):
    """Abstract storage interface for property listing photos."""

    backend_name: str

    @abstractmethod
    async def save_image(
        self,
        *,
        property_id: str,
        content: bytes,
        mime_type: str,
    ) -> Tuple[str, Optional[str]]:
        """Save property photo and return (storage_identifier, external_url_if_any)."""

    @abstractmethod
    async def read_image(self, *, storage_identifier: str) -> bytes:
        """Read image bytes for local API streaming."""

    @abstractmethod
    async def delete_image(self, *, storage_identifier: str) -> None:
        """Delete a stored property photo."""


class LocalPropertyImageStorage(BasePropertyImageStorage):
    """Local development storage for property photos, isolated from verification private_storage."""

    backend_name = "local_public"

    def __init__(self, base_dir: str) -> None:
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _safe_resolve(self, relative_key: str) -> Path:
        candidate = (self.base_dir / relative_key).resolve()
        if self.base_dir not in candidate.parents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image storage identifier.",
            )
        return candidate

    async def save_image(
        self,
        *,
        property_id: str,
        content: bytes,
        mime_type: str,
    ) -> Tuple[str, Optional[str]]:
        ext = ALLOWED_IMAGE_MIMES[mime_type]
        safe_prop_id = re.sub(r"[^A-Za-z0-9\-]", "", property_id)
        if not safe_prop_id:
            raise HTTPException(status_code=400, detail="Invalid property identifier.")

        rel_key = f"properties/{safe_prop_id}/{uuid.uuid4()}{ext}"
        target_path = self._safe_resolve(rel_key)
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(content)
        return rel_key, None

    async def read_image(self, *, storage_identifier: str) -> bytes:
        target_path = self._safe_resolve(storage_identifier)
        if not target_path.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Property image not found.",
            )
        return target_path.read_bytes()

    async def delete_image(self, *, storage_identifier: str) -> None:
        target_path = self._safe_resolve(storage_identifier)
        if target_path.is_file():
            target_path.unlink()


class CloudinaryPropertyImageStorage(BasePropertyImageStorage):
    """Public Cloudinary image storage adapter for property listing photos."""

    backend_name = "cloudinary_public"

    def __init__(self, cloud_name: str, api_key: str, api_secret: str) -> None:
        self.cloud_name = cloud_name
        self.api_key = api_key
        self.api_secret = api_secret

    def _sign_params(self, params: dict[str, str]) -> str:
        sorted_items = "&".join(f"{k}={v}" for k, v in sorted(params.items()))
        return hashlib.sha1(f"{sorted_items}{self.api_secret}".encode("utf-8")).hexdigest()

    async def save_image(
        self,
        *,
        property_id: str,
        content: bytes,
        mime_type: str,
    ) -> Tuple[str, Optional[str]]:
        timestamp = str(int(time.time()))
        public_id = f"renttrust/properties/{property_id}/{uuid.uuid4()}"
        signature = self._sign_params({"public_id": public_id, "timestamp": timestamp})
        b64_data = base64.b64encode(content).decode("ascii")
        data_uri = f"data:{mime_type};base64,{b64_data}"

        url = f"https://api.cloudinary.com/v1_1/{self.cloud_name}/image/upload"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                url,
                data={
                    "file": data_uri,
                    "api_key": self.api_key,
                    "timestamp": timestamp,
                    "public_id": public_id,
                    "signature": signature,
                },
            )
        if resp.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to upload property image to Cloudinary.",
            )
        data = resp.json()
        return data["public_id"], data.get("secure_url")

    async def read_image(self, *, storage_identifier: str) -> bytes:
        url = f"https://res.cloudinary.com/{self.cloud_name}/image/upload/{storage_identifier}"
        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
            resp = await client.get(url)
        if resp.status_code != 200:
            raise HTTPException(status_code=404, detail="Property image could not be retrieved.")
        return resp.content

    async def delete_image(self, *, storage_identifier: str) -> None:
        timestamp = str(int(time.time()))
        signature = self._sign_params({"public_id": storage_identifier, "timestamp": timestamp})
        url = f"https://api.cloudinary.com/v1_1/{self.cloud_name}/image/destroy"
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.post(
                url,
                data={
                    "public_id": storage_identifier,
                    "timestamp": timestamp,
                    "api_key": self.api_key,
                    "signature": signature,
                },
            )


def get_property_image_storage() -> BasePropertyImageStorage:
    """Return configured storage provider for property listing photos."""
    settings = get_settings()
    if (
        settings.PROPERTY_IMAGE_STORAGE_BACKEND == "cloudinary"
        and settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    ):
        return CloudinaryPropertyImageStorage(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
        )
    return LocalPropertyImageStorage(settings.LOCAL_PROPERTY_IMAGE_DIR)

