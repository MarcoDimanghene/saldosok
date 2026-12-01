from decimal import Decimal

from sqlalchemy import func
from sqlalchemy.orm import Session

from back import models


def get_purchase_paid_total(
    db: Session,
    tenant_id: int,
    invoice_id: int,
    excluding_payment_id: int | None = None,
) -> Decimal:
    direct_query = db.query(
        func.coalesce(func.sum(models.PurchasePayment.monto), 0)
    ).filter(
        models.PurchasePayment.tenant_id == tenant_id,
        models.PurchasePayment.factura_compra_id == invoice_id,
    )
    allocation_query = db.query(
        func.coalesce(func.sum(models.PaymentInvoiceAllocation.monto_imputado), 0)
    ).filter(
        models.PaymentInvoiceAllocation.tenant_id == tenant_id,
        models.PaymentInvoiceAllocation.factura_compra_id == invoice_id,
    )
    if excluding_payment_id is not None:
        direct_query = direct_query.filter(
            models.PurchasePayment.id != excluding_payment_id
        )
        allocation_query = allocation_query.filter(
            models.PaymentInvoiceAllocation.pago_id != excluding_payment_id
        )
    return Decimal(direct_query.scalar() or 0) + Decimal(
        allocation_query.scalar() or 0
    )


def get_purchase_paid_totals(
    db: Session,
    tenant_id: int,
    invoice_ids: list[int] | None = None,
) -> dict[int, Decimal]:
    direct_query = db.query(
        models.PurchasePayment.factura_compra_id,
        func.sum(models.PurchasePayment.monto),
    ).filter(
        models.PurchasePayment.tenant_id == tenant_id,
        models.PurchasePayment.factura_compra_id.isnot(None),
    )
    allocation_query = db.query(
        models.PaymentInvoiceAllocation.factura_compra_id,
        func.sum(models.PaymentInvoiceAllocation.monto_imputado),
    ).filter(models.PaymentInvoiceAllocation.tenant_id == tenant_id)
    if invoice_ids is not None:
        direct_query = direct_query.filter(
            models.PurchasePayment.factura_compra_id.in_(invoice_ids)
        )
        allocation_query = allocation_query.filter(
            models.PaymentInvoiceAllocation.factura_compra_id.in_(invoice_ids)
        )

    totals: dict[int, Decimal] = {}
    for invoice_id, amount in direct_query.group_by(
        models.PurchasePayment.factura_compra_id
    ).all():
        totals[invoice_id] = Decimal(amount or 0)
    for invoice_id, amount in allocation_query.group_by(
        models.PaymentInvoiceAllocation.factura_compra_id
    ).all():
        totals[invoice_id] = totals.get(invoice_id, Decimal("0.00")) + Decimal(
            amount or 0
        )
    return totals
