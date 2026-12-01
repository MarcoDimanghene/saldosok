"""Migrate invoice numbering, account movements, and payment allocations.

Run with: python -m database.migrate_invoice_payments
"""

from sqlalchemy import create_engine, text

from back import models
from database.config import settings
from database.database import Base


engine = create_engine(settings.DATABASE_URL)

with engine.begin() as connection:
    invalid_numbers = connection.execute(text(
        """
        SELECT 'facturas_venta' AS tabla, id, nro_factura
        FROM facturas_venta
        WHERE nro_factura::numeric <= 0
           OR length(nro_factura::text) > 8
        UNION ALL
        SELECT 'facturas_compra' AS tabla, id, nro_factura
        FROM facturas_compra
        WHERE nro_factura::numeric <= 0
           OR length(nro_factura::text) > 8
        UNION ALL
        SELECT 'facturas_venta_punto_venta' AS tabla, id, punto_venta
        FROM facturas_venta
        WHERE punto_venta::numeric < 0
           OR length(punto_venta::text) > 5
        UNION ALL
        SELECT 'facturas_compra_punto_venta' AS tabla, id, punto_venta
        FROM facturas_compra
        WHERE punto_venta::numeric < 0
           OR length(punto_venta::text) > 5
        """
    )).fetchall()
    if invalid_numbers:
        raise RuntimeError(
            "Hay números de factura o puntos de venta fuera del rango "
            f"admitido; corregilos antes de migrar: {invalid_numbers}"
        )

    duplicates = connection.execute(text(
        """
        SELECT 'facturas_venta' AS tabla, tenant_id, emisor_id, cliente_id,
               letra, punto_venta, nro_factura, COUNT(*) AS cantidad
        FROM facturas_venta
        WHERE emisor_id IS NOT NULL AND cliente_id IS NOT NULL
          AND letra IS NOT NULL AND punto_venta IS NOT NULL
          AND nro_factura IS NOT NULL
        GROUP BY tenant_id, emisor_id, cliente_id, letra, punto_venta, nro_factura
        HAVING COUNT(*) > 1
        UNION ALL
        SELECT 'facturas_compra' AS tabla, tenant_id, proveedor_id, NULL,
               letra, punto_venta, nro_factura, COUNT(*) AS cantidad
        FROM facturas_compra
        WHERE proveedor_id IS NOT NULL AND letra IS NOT NULL
          AND punto_venta IS NOT NULL AND nro_factura IS NOT NULL
        GROUP BY tenant_id, proveedor_id, letra, punto_venta, nro_factura
        HAVING COUNT(*) > 1
        """
    )).fetchall()
    if duplicates:
        raise RuntimeError(
            "Hay comprobantes duplicados existentes; corregilos antes de "
            f"crear las restricciones únicas: {duplicates}"
        )

    for table in ("facturas_venta", "facturas_compra"):
        connection.execute(text(
            f"""
            ALTER TABLE {table}
            ALTER COLUMN punto_venta TYPE VARCHAR(5)
            USING CASE
                WHEN punto_venta IS NULL THEN NULL
                ELSE lpad(
                    punto_venta::text,
                    GREATEST(4, length(punto_venta::text)),
                    '0'
                )
            END
            """
        ))
        connection.execute(text(
            f"""
            ALTER TABLE {table}
            ALTER COLUMN nro_factura TYPE VARCHAR(8)
            USING CASE
                WHEN nro_factura IS NULL THEN NULL
                ELSE lpad(nro_factura::text, 8, '0')
            END
            """
        ))

    connection.execute(text(
        """
        ALTER TABLE pagos_compras
        ALTER COLUMN factura_compra_id DROP NOT NULL
        """
    ))
    connection.execute(text(
        """
        ALTER TABLE cobros_ventas
        ALTER COLUMN factura_venta_id DROP NOT NULL
        """
    ))

    for statement in (
        "ALTER TABLE pagos_compras ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES clientes(id)",
        "ALTER TABLE pagos_compras ADD COLUMN IF NOT EXISTS referencia_liquidacion VARCHAR(100)",
        "ALTER TABLE pagos_compras ADD COLUMN IF NOT EXISTS tipo_pago VARCHAR NOT NULL DEFAULT 'pago_factura'",
        "ALTER TABLE cobros_ventas ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES clientes(id)",
        "ALTER TABLE cobros_ventas ADD COLUMN IF NOT EXISTS tipo_cobro VARCHAR NOT NULL DEFAULT 'cobro_factura'",
    ):
        connection.execute(text(statement))

    connection.execute(text(
        """
        UPDATE pagos_compras AS payment
        SET empresa_id = invoice.proveedor_id
        FROM facturas_compra AS invoice
        WHERE payment.factura_compra_id = invoice.id
          AND payment.empresa_id IS NULL
        """
    ))
    connection.execute(text(
        """
        UPDATE cobros_ventas AS collection
        SET empresa_id = invoice.cliente_id
        FROM facturas_venta AS invoice
        WHERE collection.factura_venta_id = invoice.id
          AND collection.empresa_id IS NULL
        """
    ))

    for constraint_name, statement in (
        (
            "uq_venta_comprobante",
            """
            ALTER TABLE facturas_venta ADD CONSTRAINT uq_venta_comprobante
            UNIQUE (tenant_id, emisor_id, cliente_id, letra, punto_venta, nro_factura)
            """,
        ),
        (
            "uq_compra_comprobante",
            """
            ALTER TABLE facturas_compra ADD CONSTRAINT uq_compra_comprobante
            UNIQUE (tenant_id, proveedor_id, letra, punto_venta, nro_factura)
            """,
        ),
    ):
        connection.execute(text(
            f"""
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = '{constraint_name}'
                ) THEN
                    {statement};
                END IF;
            END $$;
            """
        ))

Base.metadata.create_all(
    bind=engine,
    tables=[models.PaymentInvoiceAllocation.__table__],
)

print("Migración de comprobantes, pagos a cuenta e imputaciones finalizada.")
