"""Async MongoDB connection manager using PyMongo AsyncMongoClient."""

import logging
from typing import Optional

from pymongo import AsyncMongoClient
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class MongoDBManager:
    """Clean async MongoDB lifecycle and database access wrapper."""

    def __init__(self) -> None:
        self._client: Optional[AsyncMongoClient] = None
        self._database: Optional[AsyncDatabase] = None

    async def connect(self) -> None:
        """Initialize the AsyncMongoClient and verify connectivity."""
        settings = get_settings()
        if self._client is not None:
            return

        self._client = AsyncMongoClient(
            settings.MONGODB_URI,
            serverSelectionTimeoutMS=settings.MONGODB_CONNECT_TIMEOUT_MS,
            connectTimeoutMS=settings.MONGODB_CONNECT_TIMEOUT_MS,
        )
        self._database = self._client[settings.MONGODB_DB_NAME]

        try:
            await self._client.admin.command("ping")
            await self.ensure_indexes()
            logger.info("Connected to MongoDB database '%s'.", settings.MONGODB_DB_NAME)
        except PyMongoError as exc:
            logger.warning("MongoDB ping/index setup failed during startup: %s", type(exc).__name__)

    async def ensure_indexes(self) -> None:
        """Create required MongoDB indexes for users and revoked tokens."""
        if self._database is None:
            return

        users = self._database["users"]
        await users.create_index("email", unique=True, name="uq_users_email")
        await users.create_index("user_id", unique=True, name="uq_users_user_id")

        revoked_tokens = self._database["revoked_tokens"]
        await revoked_tokens.create_index("jti", unique=True, name="uq_revoked_tokens_jti")
        await revoked_tokens.create_index(
            "expires_at",
            expireAfterSeconds=0,
            name="ttl_revoked_tokens_expires_at",
        )

        verifications = self._database["verifications"]
        await verifications.create_index("verification_id", unique=True, name="uq_verifications_id")
        await verifications.create_index(
            [("user_id", 1), ("verification_type", 1)],
            unique=True,
            name="uq_verifications_user_type",
        )
        await verifications.create_index("status", name="idx_verifications_status")
        await verifications.create_index(
            [("verification_type", 1), ("status", 1), ("updated_at", -1)],
            name="idx_verifications_queue",
        )

        verification_docs = self._database["verification_documents"]
        await verification_docs.create_index("document_id", unique=True, name="uq_vdocs_id")
        await verification_docs.create_index("verification_id", name="idx_vdocs_verification_id")
        await verification_docs.create_index("user_id", name="idx_vdocs_user_id")

        property_verifications = self._database["property_verifications"]
        await property_verifications.create_index(
            "property_verification_id",
            unique=True,
            name="uq_prop_verifications_id",
        )
        await property_verifications.create_index("owner_user_id", name="idx_prop_verifications_owner")
        await property_verifications.create_index("property_id", name="idx_prop_verifications_property")
        await property_verifications.create_index("status", name="idx_prop_verifications_status")

        notifications = self._database["verification_notifications"]
        await notifications.create_index("notification_id", unique=True, name="uq_vnotif_id")
        await notifications.create_index(
            [("user_id", 1), ("created_at", -1)],
            name="idx_vnotif_user_created",
        )

        properties = self._database["properties"]
        await properties.create_index("property_id", unique=True, name="uq_properties_id")
        await properties.create_index(
            [("owner_id", 1), ("updated_at", -1)],
            name="idx_properties_owner_updated",
        )
        await properties.create_index(
            [("listing_status", 1), ("city", 1), ("property_type", 1)],
            name="idx_properties_discovery",
        )
        await properties.create_index(
            [("listing_status", 1), ("publication_status", 1), ("rent_amount", 1), ("created_at", -1)],
            name="idx_properties_public_sort",
        )
        await properties.create_index("property_verification_id", name="idx_properties_verification_id")

        favorites = self._database["favorites"]
        await favorites.create_index(
            [("user_id", 1), ("property_id", 1)],
            unique=True,
            name="uq_favorites_user_property",
        )
        await favorites.create_index(
            [("user_id", 1), ("created_at", -1)],
            name="idx_favorites_user_created",
        )

        applications = self._database["applications"]
        await applications.create_index("application_id", unique=True, name="uq_applications_id")
        await applications.create_index(
            [("property_id", 1), ("tenant_id", 1)],
            unique=True,
            partialFilterExpression={"is_active": True},
            name="uq_applications_active_property_tenant",
        )
        await applications.create_index(
            [("tenant_id", 1), ("updated_at", -1)],
            name="idx_applications_tenant_updated",
        )
        await applications.create_index(
            [("owner_id", 1), ("updated_at", -1)],
            name="idx_applications_owner_updated",
        )
        await applications.create_index(
            [("property_id", 1), ("status", 1)],
            name="idx_applications_property_status",
        )

        app_notifications = self._database["application_notifications"]
        await app_notifications.create_index("notification_id", unique=True, name="uq_anotif_id")
        await app_notifications.create_index(
            [("user_id", 1), ("created_at", -1)],
            name="idx_anotif_user_created",
        )
        await app_notifications.create_index(
            [("user_id", 1), ("read", 1), ("created_at", -1)],
            name="idx_anotif_user_read_created",
        )
        await app_notifications.create_index(
            [("user_id", 1), ("conversation_id", 1), ("read", 1)],
            name="idx_anotif_user_conv_read",
        )

        conversations = self._database["conversations"]
        await conversations.create_index("conversation_id", unique=True, name="uq_conversations_id")
        await conversations.create_index(
            [("property_id", 1), ("tenant_id", 1), ("owner_id", 1)],
            unique=True,
            name="uq_conversations_prop_tenant_owner",
        )
        await conversations.create_index(
            [("participant_ids", 1), ("updated_at", -1)],
            name="idx_conversations_participants_updated",
        )
        await conversations.create_index(
            [("tenant_id", 1), ("updated_at", -1)],
            name="idx_conversations_tenant_updated",
        )
        await conversations.create_index(
            [("owner_id", 1), ("updated_at", -1)],
            name="idx_conversations_owner_updated",
        )

        messages = self._database["messages"]
        await messages.create_index("message_id", unique=True, name="uq_messages_id")
        await messages.create_index(
            [("conversation_id", 1), ("created_at", -1), ("_id", -1)],
            name="idx_messages_conv_created",
        )
        await messages.create_index(
            [("conversation_id", 1), ("receiver_id", 1), ("read_at", 1)],
            name="idx_messages_conv_unread",
        )
        await messages.create_index(
            [("conversation_id", 1), ("sender_id", 1), ("client_message_id", 1)],
            unique=True,
            partialFilterExpression={"client_message_id": {"$type": "string"}},
            name="uq_messages_conv_sender_client_id",
        )

        # Phase 9: Admin user management, moderation, reports, audit logs & notifications
        await users.create_index(
            [("role", 1), ("account_status", 1), ("created_at", -1)],
            name="idx_users_role_status_created",
        )
        await users.create_index([("created_at", -1)], name="idx_users_created")

        await properties.create_index(
            [("moderation_status", 1), ("listing_status", 1), ("updated_at", -1)],
            name="idx_properties_moderation",
        )

        reports = self._database["reports"]
        await reports.create_index("report_id", unique=True, name="uq_reports_id")
        await reports.create_index(
            [("reporter_id", 1), ("created_at", -1)],
            name="idx_reports_reporter_created",
        )
        await reports.create_index(
            [("status", 1), ("priority", 1), ("created_at", -1)],
            name="idx_reports_queue",
        )
        await reports.create_index(
            [("target_type", 1), ("target_id", 1), ("status", 1)],
            name="idx_reports_target_status",
        )
        await reports.create_index(
            [("reporter_id", 1), ("target_type", 1), ("target_id", 1)],
            unique=True,
            partialFilterExpression={
                "is_active": True,
                "target_id": {"$type": "string"},
            },
            name="uq_reports_active_reporter_target",
        )

        audit_logs = self._database["admin_audit_logs"]
        await audit_logs.create_index("event_id", unique=True, name="uq_audit_event_id")
        await audit_logs.create_index([("timestamp", -1)], name="idx_audit_timestamp")
        await audit_logs.create_index(
            [("action_type", 1), ("timestamp", -1)],
            name="idx_audit_action_timestamp",
        )
        await audit_logs.create_index(
            [("target_type", 1), ("target_id", 1), ("timestamp", -1)],
            name="idx_audit_target_timestamp",
        )

        admin_notifications = self._database["admin_notifications"]
        await admin_notifications.create_index("notification_id", unique=True, name="uq_admin_notif_id")
        await admin_notifications.create_index(
            [("created_at", -1)],
            name="idx_admin_notif_created",
        )
        await admin_notifications.create_index(
            [("event_type", 1), ("target_id", 1), ("created_at", -1)],
            name="idx_admin_notif_dedup",
        )

    async def close(self) -> None:
        """Close the MongoDB client connection cleanly."""
        if self._client is not None:
            await self._client.close()
            self._client = None
            self._database = None
            logger.info("Closed MongoDB connection.")

    async def ping(self) -> bool:
        """Check whether MongoDB responds to a ping command."""
        if self._client is None:
            return False
        try:
            await self._client.admin.command("ping")
            return True
        except PyMongoError:
            return False

    def get_database(self) -> AsyncDatabase:
        """Return the active AsyncDatabase instance."""
        if self._database is None:
            raise RuntimeError("MongoDB database is not initialized. Call connect() first.")
        return self._database

    def get_collection(self, name: str) -> AsyncCollection:
        """Return an AsyncCollection from the active database."""
        return self.get_database()[name]


mongodb = MongoDBManager()

