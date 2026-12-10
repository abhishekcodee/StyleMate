"""python -m app.cli seed | make-admin EMAIL | purge"""
import argparse

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models import AdminUser, User
from app.seed import seed
from app.services.retention import purge_expired


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("seed", help="Add plans, categories and default copy")
    sub.add_parser("purge", help="Delete expired photos, sessions and old error logs")
    sub.add_parser("make-admin", help="Give a registered user admin access").add_argument("email")
    args = parser.parse_args()
    with SessionLocal() as db:
        if args.command == "seed":
            seed(db)
            print("Reference data is in place.")
        elif args.command == "purge":
            print(f"Removed {purge_expired(db)} expired photos.")
        else:
            user = db.scalar(select(User).where(User.email == args.email.lower()))
            if not user:
                raise SystemExit("No account has that email. Register it on the website first.")
            if not user.admin:
                db.add(AdminUser(user_id=user.id))
                db.commit()
            print(f"{user.email} is an administrator.")


if __name__ == "__main__":
    main()
