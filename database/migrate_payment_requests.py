"""Create the payment request table.

Run with: python -m database.migrate_payment_requests
"""

from sqlalchemy import create_engine

from back import models
from database.config import settings
from database.database import Base


engine = create_engine(settings.DATABASE_URL)

Base.metadata.create_all(
    bind=engine,
    tables=[models.PaymentRequest.__table__],
)

print("Migración de solicitudes de pago finalizada.")
