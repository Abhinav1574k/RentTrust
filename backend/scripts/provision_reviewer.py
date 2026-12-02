"""Controlled CLI utility to provision or promote an authorized RentTrust reviewer/admin account.

Usage:
    cd backend
    .venv/bin/python -m scripts.provision_reviewer --email reviewer@renttrust.local --name "Lead Reviewer" --role reviewer
"""

import argparse
import asyncio
from datetime import datetime, timezone
import getpass
import sys
import uuid

from app.core.security import hash_password
from app.database import mongodb


async def provision_reviewer(email: str, full_name: str, password: str, role: str) -> None:
    normalized_email = email.strip().lower()
    await mongodb.connect()
    try:
        users = mongodb.get_collection("users")
        existing = await users.find_one({"email": normalized_email})
        now = datetime.now(timezone.utc)
        password_hash = hash_password(password)

        if existing is not None:
            await users.update_one(
                {"email": normalized_email},
                {
                    "$set": {
                        "full_name": full_name.strip(),
                        "password_hash": password_hash,
                        "role": role,
                        "account_status": "active",
                        "updated_at": now,
                    }
                },
            )
            print(f"Updated existing account '{normalized_email}' with role='{role}'.")
        else:
            doc = {
                "user_id": str(uuid.uuid4()),
                "full_name": full_name.strip(),
                "email": normalized_email,
                "password_hash": password_hash,
                "role": role,
                "phone_number": None,
                "profile_picture": None,
                "account_status": "active",
                "email_verified": True,
                "verification_status": "approved",
                "created_at": now,
                "updated_at": now,
            }
            await users.insert_one(doc)
            print(f"Provisioned new {role} account '{normalized_email}' (user_id={doc['user_id']}).")
    finally:
        await mongodb.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Provision an authorized RentTrust reviewer/admin account.")
    parser.add_argument("--email", required=True, help="Reviewer email address")
    parser.add_argument("--name", required=True, help="Full name of reviewer")
    parser.add_argument("--role", choices=["reviewer", "admin"], default="reviewer")
    parser.add_argument("--password", help="Password (prompted securely if omitted)")
    args = parser.parse_args()

    password = args.password or getpass.getpass("Enter reviewer password (min 8 chars): ")
    if len(password) < 8:
        print("Error: password must be at least 8 characters.", file=sys.stderr)
        sys.exit(1)

    asyncio.run(provision_reviewer(args.email, args.name, password, args.role))


if __name__ == "__main__":
    main()

