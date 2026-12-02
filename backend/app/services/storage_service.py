"""Secure document upload validation and private storage abstraction."""

from abc import ABC, abstractmethod
import base64
import hashlib
import os
from pathlib import Path
import re
import time
from typing import Optional, Tuple
import uuid

from fastapi import HTTPException, UploadFile, status
import httpx

from app.core.config import get_settings

ALLOWED_MIME_TYPES = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
}

SAFE_FILENAME_CHARS = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(filename: Optional[str]) -> str:
    """Strip directory paths (POSIX & Windows) and unsafe characters from an uploaded filename."""
    normalized = (filename or "document").replace("\\", "/")
    base = os.path.basename(normalized)
    cleaned = SAFE_FILENAME_CHARS.sub("_", base).strip("._")
    return cleaned[:100] or "document"


def detect_mime_from_magic_bytes(data: bytes) -> Optional[str]:
    """Identify PDF, JPEG, or PNG purely from file header magic bytes."""
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    return None


async def validate_and_read_upload(upload: UploadFile) -> Tuple[bytes, str, str, int]:
    """Validate file size, magic bytes, and MIME type strictly on the backend."""
    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    content = await upload.read(max_bytes + 1)
    size = len(content)

    if size == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if size > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds the maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    detected_mime = detect_mime_from_magic_bytes(content)
    if detected_mime is None or detected_mime not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported file type. Only PDF, JPEG, and PNG documents are allowed.",
        )

    declared_mime = (upload.content_type or "").lower().strip()
    # Normalize image/jpg alias if sent by some clients
    if declared_mime == "image/jpg":
        declared_mime = "image/jpeg"
    if declared_mime and declared_mime != "application/octet-stream" and declared_mime != detected_mime:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file content does not match its declared file type.",
        )

    safe_name = sanitize_filename(upload.filename)
    return content, detected_mime, safe_name, size


class BaseDocumentStorage(ABC):
    """Abstract private document storage interface."""

    backend_name: str

    @abstractmethod
    async def save_document(
        self,
        *,
        verification_id: str,
        content: bytes,
        mime_type: str,
    ) -> str:
        """Persist bytes privately and return an opaque storage_identifier."""

    @abstractmethod
    async def read_document(self, *, storage_identifier: str) -> bytes:
        """Retrieve document bytes for authorized streaming."""

    @abstractmethod
    async def delete_document(self, *, storage_identifier: str) -> None:
        """Remove a stored document if removed from an unsubmitted draft."""


class LocalPrivateStorage(BaseDocumentStorage):
    """Local private filesystem storage located outside any public web root."""

    backend_name = "local_private"

    def __init__(self, base_dir: str) -> None:
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _safe_resolve(self, relative_key: str) -> Path:
        candidate = (self.base_dir / relative_key).resolve()
        if self.base_dir not in candidate.parents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid document storage identifier.",
            )
        return candidate

    async def save_document(
        self,
        *,
        verification_id: str,
        content: bytes,
        mime_type: str,
    ) -> str:
        ext = ALLOWED_MIME_TYPES[mime_type]
        safe_verification_dir = re.sub(r"[^A-Za-z0-9\-]", "", verification_id)
        if not safe_verification_dir:
            raise HTTPException(status_code=400, detail="Invalid verification identifier.")

        rel_key = f"verifications/{safe_verification_dir}/{uuid.uuid4()}{ext}"
        target_path = self._safe_resolve(rel_key)
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(content)
        return rel_key

    async def read_document(self, *, storage_identifier: str) -> bytes:
        target_path = self._safe_resolve(storage_identifier)
        if not target_path.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document content not found in private storage.",
            )
        return target_path.read_bytes()

    async def delete_document(self, *, storage_identifier: str) -> None:
        target_path = self._safe_resolve(storage_identifier)
        if target_path.is_file():
            target_path.unlink()


class CloudinaryPrivateStorage(BaseDocumentStorage):
    """Cloudinary authenticated/private storage adapter (requires Cloudinary credentials)."""

    backend_name = "cloudinary_private"

    def __init__(self, cloud_name: str, api_key: str, api_secret: str) -> None:
        self.cloud_name = cloud_name
        self.api_key = api_key
        self.api_secret = api_secret

    def _sign_params(self, params: dict[str, str]) -> str:
        sorted_items = "&".join(f"{k}={v}" for k, v in sorted(params.items()))
        return hashlib.sha1(f"{sorted_items}{self.api_secret}".encode("utf-8")).hexdigest()

    async def save_document(
        self,
        *,
        verification_id: str,
        content: bytes,
        mime_type: str,
    ) -> str:
        timestamp = str(int(time.time()))
        public_id = f"renttrust/private/{verification_id}/{uuid.uuid4()}"
        resource_type = "raw" if mime_type == "application/pdf" else "image"

        sign_payload = {
            "public_id": public_id,
            "timestamp": timestamp,
            "type": "authenticated",
        }
        signature = self._sign_params(sign_payload)
        b64_data = base64.b64encode(content).decode("ascii")
        data_uri = f"data:{mime_type};base64,{b64_data}"

        url = f"https://api.cloudinary.com/v1_1/{self.cloud_name}/{resource_type}/upload"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                url,
                data={
                    "file": data_uri,
                    "api_key": self.api_key,
                    "timestamp": timestamp,
                    "public_id": public_id,
                    "type": "authenticated",
                    "signature": signature,
                },
            )
        if resp.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to store document in private cloud storage.",
            )
        data = resp.json()
        return f"{resource_type}:{data['public_id']}:{data.get('version', '')}"

    async def read_document(self, *, storage_identifier: str) -> bytes:
        parts = storage_identifier.split(":", 2)
        if len(parts) < 2:
            raise HTTPException(status_code=400, detail="Invalid cloud storage identifier.")
        resource_type, public_id = parts[0], parts[1]
        timestamp = str(int(time.time()))
        params = {"public_id": public_id, "timestamp": timestamp, "type": "authenticated"}
        signature = self._sign_params(params)
        download_url = (
            f"https://api.cloudinary.com/v1_1/{self.cloud_name}/{resource_type}/download"
            f"?public_id={public_id}&type=authenticated&timestamp={timestamp}"
            f"&api_key={self.api_key}&signature={signature}"
        )
        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
            resp = await client.get(download_url)
        if resp.status_code != 200:
            raise HTTPException(status_code=404, detail="Document could not be retrieved.")
        return resp.content

    async def delete_document(self, *, storage_identifier: str) -> None:
        parts = storage_identifier.split(":", 2)
        if len(parts) < 2:
            return
        resource_type, public_id = parts[0], parts[1]
        timestamp = str(int(time.time()))
        params = {"public_id": public_id, "timestamp": timestamp, "type": "authenticated"}
        signature = self._sign_params(params)
        url = f"https://api.cloudinary.com/v1_1/{self.cloud_name}/{resource_type}/destroy"
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.post(
                url,
                data={
                    "public_id": public_id,
                    "type": "authenticated",
                    "timestamp": timestamp,
                    "api_key": self.api_key,
                    "signature": signature,
                },
            )


def get_document_storage() -> BaseDocumentStorage:
    """Return configured private document storage provider."""
    settings = get_settings()
    if (
        settings.DOCUMENT_STORAGE_BACKEND == "cloudinary"
        and settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    ):
        return CloudinaryPrivateStorage(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
        )
    return LocalPrivateStorage(settings.LOCAL_PRIVATE_STORAGE_DIR)
