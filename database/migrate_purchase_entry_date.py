"""Add an editable entry date to purchase invoices.

Run with: python -m database.migrate_purchase_entry_date
"""

from sqlalchemy import create_engine, text

from database.config import settings


engine = create_engine(settings.DATABASE_URL)

with engine.begin() as connection:
    connection.execute(text(
        "ALTER TABLE facturas_compra "
        "ADD COLUMN IF NOT EXISTS fecha_ingreso DATE"
    ))
    connection.execute(text(
        """
        UPDATE facturas_compra
        SET fecha_ingreso = COALESCE(fecha_creacion::date, CURRENT_DATE)
        WHERE fecha_ingreso IS NULL
        """
    ))
    connection.execute(text(
        "ALTER TABLE facturas_compra "
        "ALTER COLUMN fecha_ingreso SET DEFAULT CURRENT_DATE"
    ))
    connection.execute(text(
        "ALTER TABLE facturas_compra "
        "ALTER COLUMN fecha_ingreso SET NOT NULL"
    ))

print("Fecha de ingreso agregada a las compras.")
