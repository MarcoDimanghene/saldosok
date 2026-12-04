from decimal import Decimal
from datetime import date

from fastapi import HTTPException
from sqlalchemy import and_, func, or_
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, aliased

from back import models, schemas
from back.services.audit import record_audit_event, snapshot_fields
from back.services.invoice_balances import get_adjusted_invoice_total
from back.services.payment_totals import get_purchase_paid_total

_COLLECTION_AUDIT_FIELDS = (
    "factura_venta_id",
    "empresa_id",
    "monto",
    "fecha_cobro",
    "metodo_cobro",
    "nro_comprobante",
    "tipo_cobro",
)
_PAYMENT_AUDIT_FIELDS = (
    "factura_compra_id",
    "empresa_id",
    "monto",
    "fecha_pago",
    "metodo_pago",
    "nro_comprobante",
    "referencia_liquidacion",
    "tipo_pago",
)
_PAYMENT_REQUEST_AUDIT_FIELDS = (
    "empresa_id",
    "factura_compra_id",
    "monto_solicitado",
    "fecha_solicitud",
    "estado",
    "notas",
)

def _invoice_total(db: Session, tenant_id: int, invoice) -> Decimal:
    if (invoice.tipo_comprobante or "factura") != "factura":
        raise HTTPException(
            status_code=400,
            detail="Las notas se aplican al saldo de la factura vinculada y no admiten movimientos propios.",
        )
    return get_adjusted_invoice_total(db, tenant_id, invoice)


def _update_invoice_status(
    invoice,
    amount_paid: Decimal,
    invoice_total: Decimal,
) -> None:
    if amount_paid >= invoice_total:
        invoice.estado = "pagado"
    elif amount_paid > 0:
        invoice.estado = "parcial"
    else:
        invoice.estado = "pendiente"


def _refresh_purchase_invoice_status(db: Session, tenant_id: int, invoice_id: int):
    invoice = _get_locked_purchase_invoice(db, tenant_id, invoice_id)
    if invoice is None or (invoice.tipo_comprobante or "factura") != "factura":
        return invoice
    _update_invoice_status(
        invoice,
        _purchase_paid_total(db, tenant_id, invoice_id),
        _invoice_total(db, tenant_id, invoice),
    )
    return invoice


def _ensure_amount_within_balance(amount: Decimal, balance: Decimal, message: str) -> None:
    if amount <= 0:
        raise HTTPException(status_code=422, detail="El monto debe ser mayor que cero.")
    if balance <= 0:
        raise HTTPException(status_code=400, detail=message)
    if amount > balance:
        raise HTTPException(
            status_code=400,
            detail=f"El monto supera el saldo pendiente (${balance}).",
        )


def _get_locked_sales_invoice(db: Session, tenant_id: int, invoice_id: int):
    return (
        db.query(models.SalesInvoice)
        .filter(
            models.SalesInvoice.tenant_id == tenant_id,
            models.SalesInvoice.id == invoice_id,
        )
        .with_for_update()
        .first()
    )


def _get_locked_purchase_invoice(db: Session, tenant_id: int, invoice_id: int):
    return (
        db.query(models.PurchaseInvoice)
        .filter(
            models.PurchaseInvoice.tenant_id == tenant_id,
            models.PurchaseInvoice.id == invoice_id,
        )
        .with_for_update()
        .first()
    )


def _validate_movement_company(
    db: Session,
    tenant_id: int,
    company_id: int | None,
    required_role: str,
    enforce_role: bool = True,
) -> models.Company | None:
    if company_id is None:
        return None
    company = (
        db.query(models.Company)
        .filter(
            models.Company.id == company_id,
            models.Company.tenant_id == tenant_id,
        )
        .first()
    )
    if company is None:
        raise HTTPException(status_code=404, detail="La empresa del movimiento no existe.")
    if enforce_role and not getattr(company, required_role):
        raise HTTPException(
            status_code=400,
            detail="La empresa no está habilitada para este tipo de movimiento.",
        )
    return company


def _sales_collected_total(
    db: Session,
    tenant_id: int,
    invoice_id: int,
    excluding_collection_id: int | None = None,
) -> Decimal:
    query = db.query(
        func.coalesce(func.sum(models.SalesCollection.monto), 0)
    ).filter(
        models.SalesCollection.tenant_id == tenant_id,
        models.SalesCollection.factura_venta_id == invoice_id,
    )
    if excluding_collection_id is not None:
        query = query.filter(models.SalesCollection.id != excluding_collection_id)
    return query.scalar()


def _purchase_paid_total(
    db: Session,
    tenant_id: int,
    invoice_id: int,
    excluding_payment_id: int | None = None,
) -> Decimal:
    return get_purchase_paid_total(
        db,
        tenant_id,
        invoice_id,
        excluding_payment_id=excluding_payment_id,
    )


def create_payment_request(
    db: Session,
    tenant_id: int,
    request: schemas.PaymentRequestCreate,
    solicitante_user_id: int | None = None,
):
    company = _validate_movement_company(
        db,
        tenant_id,
        request.empresa_id,
        "es_proveedor",
    )
    invoice = None
    if request.factura_compra_id is not None:
        invoice = _get_locked_purchase_invoice(
            db,
            tenant_id,
            request.factura_compra_id,
        )
        if invoice is None:
            raise HTTPException(status_code=404, detail="La factura no existe.")
        if invoice.proveedor_id != request.empresa_id:
            raise HTTPException(
                status_code=400,
                detail="La empresa solicitante debe coincidir con el proveedor de la factura.",
            )
        pending_balance = (
            _invoice_total(db, tenant_id, invoice)
            - _purchase_paid_total(db, tenant_id, invoice.id)
        )
        pending_requests = (
            db.query(func.sum(models.PaymentRequest.monto_solicitado))
            .filter(
                models.PaymentRequest.tenant_id == tenant_id,
                models.PaymentRequest.factura_compra_id == invoice.id,
                models.PaymentRequest.estado == "PENDIENTE",
            )
            .scalar()
            or Decimal("0.00")
        )
        _ensure_amount_within_balance(
            request.monto_solicitado,
            pending_balance - pending_requests,
            "La factura no tiene saldo disponible para nuevas solicitudes.",
        )

    payment_request = models.PaymentRequest(
        tenant_id=tenant_id,
        empresa_id=company.id,
        factura_compra_id=invoice.id if invoice is not None else None,
        monto_solicitado=request.monto_solicitado,
        fecha_solicitud=request.fecha_solicitud,
        estado="PENDIENTE",
        notas=request.notas,
    )
    db.add(payment_request)
    db.flush()
    record_audit_event(
        db,
        tenant_id,
        "created",
        "payment_request",
        payment_request.id,
        after_data=snapshot_fields(
            payment_request,
            _PAYMENT_REQUEST_AUDIT_FIELDS,
        ),
        actor_user_id=solicitante_user_id,
    )
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(payment_request)
    return payment_request


def get_payment_requests(
    db: Session,
    tenant_id: int,
    estado: schemas.PaymentRequestStatus | None = None,
    skip: int = 0,
    limit: int = 100,
):
    payment_request = models.PaymentRequest
    audit_event = aliased(models.AuditLog)
    requester = aliased(models.User)
    query = db.query(
        payment_request,
        requester.nombre,
        requester.username,
    ).outerjoin(
        audit_event,
        and_(
            audit_event.tenant_id == payment_request.tenant_id,
            audit_event.entity_type == "payment_request",
            audit_event.entity_id == payment_request.id,
            audit_event.action == "created",
        ),
    ).outerjoin(
        requester,
        requester.id == audit_event.actor_user_id,
    ).filter(
        payment_request.tenant_id == tenant_id
    )
    if estado is not None:
        query = query.filter(payment_request.estado == estado)
    rows = query.order_by(
        payment_request.fecha_solicitud.desc(),
        payment_request.id.desc(),
    ).offset(skip).limit(limit).all()

    requests = []
    for row, requester_name, requester_username in rows:
        response = schemas.PaymentRequestResponse.model_validate(row)
        response.solicitante_nombre = requester_name or requester_username
        requests.append(response)
    return requests


def execute_payment_request(
    db: Session,
    tenant_id: int,
    request_id: int,
    data: schemas.PaymentRequestExecute,
):
    payment_request = (
        db.query(models.PaymentRequest)
        .filter(
            models.PaymentRequest.tenant_id == tenant_id,
            models.PaymentRequest.id == request_id,
        )
        .with_for_update()
        .first()
    )
    if payment_request is None:
        raise HTTPException(
            status_code=404,
            detail="La solicitud de pago no existe.",
        )
    if payment_request.estado != "PENDIENTE":
        raise HTTPException(
            status_code=409,
            detail="La solicitud de pago ya fue procesada.",
        )

    company = _validate_movement_company(
        db,
        tenant_id,
        payment_request.empresa_id,
        "es_proveedor",
    )
    invoice = None
    if payment_request.factura_compra_id is not None:
        invoice = _get_locked_purchase_invoice(
            db,
            tenant_id,
            payment_request.factura_compra_id,
        )
        if invoice is None:
            raise HTTPException(status_code=404, detail="La factura no existe.")
        if invoice.proveedor_id != payment_request.empresa_id:
            raise HTTPException(
                status_code=400,
                detail="La factura ya no corresponde a la empresa solicitante.",
            )
        pending_balance = (
            _invoice_total(db, tenant_id, invoice)
            - _purchase_paid_total(db, tenant_id, invoice.id)
        )
        _ensure_amount_within_balance(
            payment_request.monto_solicitado,
            pending_balance,
            "La factura ya no tiene saldo suficiente para ejecutar esta solicitud.",
        )

    request_before = snapshot_fields(
        payment_request,
        _PAYMENT_REQUEST_AUDIT_FIELDS,
    )
    payment = models.PurchasePayment(
        tenant_id=tenant_id,
        empresa_id=company.id,
        factura_compra_id=None,
        monto=payment_request.monto_solicitado,
        fecha_pago=data.fecha_pago,
        metodo_pago=data.metodo_pago,
        nro_comprobante=data.nro_comprobante,
        notas=payment_request.notas,
        tipo_pago="pago_imputado" if invoice is not None else "pago_a_cuenta",
    )
    db.add(payment)
    db.flush()

    if invoice is not None:
        allocation = models.PaymentInvoiceAllocation(
            tenant_id=tenant_id,
            pago_id=payment.id,
            factura_compra_id=invoice.id,
            monto_imputado=payment_request.monto_solicitado,
        )
        db.add(allocation)
        db.flush()
        _refresh_purchase_invoice_status(db, tenant_id, invoice.id)
        record_audit_event(
            db,
            tenant_id,
            "created",
            "payment_allocation",
            allocation.id,
            after_data=snapshot_fields(
                allocation,
                ("pago_id", "factura_compra_id", "monto_imputado"),
            ),
        )

    payment_request.estado = "REALIZADO"
    record_audit_event(
        db,
        tenant_id,
        "created",
        "purchase_payment",
        payment.id,
        after_data=snapshot_fields(payment, _PAYMENT_AUDIT_FIELDS),
    )
    record_audit_event(
        db,
        tenant_id,
        "updated",
        "payment_request",
        payment_request.id,
        before_data=request_before,
        after_data=snapshot_fields(
            payment_request,
            _PAYMENT_REQUEST_AUDIT_FIELDS,
        ),
    )
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(payment_request)
    db.refresh(payment)
    return payment_request, payment


def update_payment_date(
    db: Session,
    tenant_id: int,
    payment_id: int,
    payment_date: date,
):
    payment = (
        db.query(models.PurchasePayment)
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            models.PurchasePayment.id == payment_id,
        )
        .first()
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="El pago no existe.")

    before_data = snapshot_fields(payment, _PAYMENT_AUDIT_FIELDS)
    payment.fecha_pago = payment_date
    db.flush()
    record_audit_event(
        db,
        tenant_id,
        "updated",
        "purchase_payment",
        payment.id,
        before_data=before_data,
        after_data=snapshot_fields(payment, _PAYMENT_AUDIT_FIELDS),
    )
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(payment)
    return payment


def update_collection_date(
    db: Session,
    tenant_id: int,
    collection_id: int,
    collection_date: date,
):
    collection = (
        db.query(models.SalesCollection)
        .filter(
            models.SalesCollection.tenant_id == tenant_id,
            models.SalesCollection.id == collection_id,
        )
        .first()
    )
    if collection is None:
        raise HTTPException(status_code=404, detail="El cobro no existe.")

    before_data = snapshot_fields(collection, _COLLECTION_AUDIT_FIELDS)
    collection.fecha_cobro = collection_date
    db.flush()
    record_audit_event(
        db,
        tenant_id,
        "updated",
        "sales_collection",
        collection.id,
        before_data=before_data,
        after_data=snapshot_fields(collection, _COLLECTION_AUDIT_FIELDS),
    )
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(collection)
    return collection


def create_collection(db: Session, tenant_id: int, collection: schemas.CollectionCreate):
    invoice = None
    already_collected = Decimal("0.00")
    invoice_total = Decimal("0.00")
    if collection.invoice_id is not None:
        invoice = _get_locked_sales_invoice(db, tenant_id, collection.invoice_id)
        if not invoice:
            raise HTTPException(status_code=404, detail="La factura de venta no existe.")
        already_collected = _sales_collected_total(
            db, tenant_id, collection.invoice_id
        )
        invoice_total = _invoice_total(db, tenant_id, invoice)
        _ensure_amount_within_balance(
            collection.amount,
            invoice_total - already_collected,
            "Esta factura ya está totalmente cobrada.",
        )
    company_id = collection.company_id or (
        invoice.cliente_id if invoice is not None else None
    )
    company = _validate_movement_company(
        db,
        tenant_id,
        company_id,
        "es_cliente",
        enforce_role=collection.company_id is not None or invoice is None,
    )
    if invoice is None and company is None:
        raise HTTPException(
            status_code=400,
            detail="Indicá el cliente para registrar un cobro a cuenta.",
        )
    if invoice is not None and company_id != invoice.cliente_id:
        raise HTTPException(
            status_code=400,
            detail="El cliente del cobro debe coincidir con el de la factura.",
        )

    db_collection = models.SalesCollection(
        tenant_id=tenant_id,
        empresa_id=company.id if company is not None else None,
        factura_venta_id=collection.invoice_id,
        monto=collection.amount,
        fecha_cobro=collection.collection_date,
        metodo_cobro=collection.collection_method,
        nro_comprobante=collection.receipt_number,
        notas=collection.notes,
        tipo_cobro=(
            "cobro_factura" if invoice is not None else "cobro_a_cuenta"
        ),
    )
    db.add(db_collection)
    invoice_status_before = invoice.estado if invoice else None
    if invoice is not None:
        _update_invoice_status(
            invoice,
            already_collected + collection.amount,
            invoice_total,
        )
    db.flush()
    record_audit_event(
        db,
        tenant_id,
        "created",
        "sales_collection",
        db_collection.id,
        before_data={"invoice_status": invoice_status_before},
        after_data={
            **snapshot_fields(db_collection, _COLLECTION_AUDIT_FIELDS),
            "invoice_status": invoice.estado if invoice else None,
        },
    )
    db.commit()
    db.refresh(db_collection)
    return db_collection


def get_collections_by_invoice_id(db: Session, tenant_id: int, invoice_id: int):
    return (
        db.query(models.SalesCollection)
        .filter(
            models.SalesCollection.tenant_id == tenant_id,
            models.SalesCollection.factura_venta_id == invoice_id,
        )
        .order_by(
            models.SalesCollection.fecha_cobro.desc(),
            models.SalesCollection.id.desc(),
        )
        .all()
    )


def get_account_collections(db: Session, tenant_id: int, limit: int = 100):
    return (
        db.query(models.SalesCollection)
        .filter(
            models.SalesCollection.tenant_id == tenant_id,
            models.SalesCollection.factura_venta_id.is_(None),
        )
        .order_by(
            models.SalesCollection.fecha_cobro.desc(),
            models.SalesCollection.id.desc(),
        )
        .limit(limit)
        .all()
    )


def update_collection(
    db: Session,
    tenant_id: int,
    collection_id: int,
    collection_update: schemas.CollectionCreate,
):
    db_collection = (
        db.query(models.SalesCollection)
        .filter(
            models.SalesCollection.tenant_id == tenant_id,
            models.SalesCollection.id == collection_id,
        )
        .first()
    )
    if not db_collection:
        raise HTTPException(status_code=404, detail="El cobro no existe.")

    old_invoice_id = db_collection.factura_venta_id
    requested_invoice_id = (
        collection_update.invoice_id
        if "invoice_id" in collection_update.model_fields_set
        else old_invoice_id
    )
    old_invoice = (
        _get_locked_sales_invoice(db, tenant_id, old_invoice_id)
        if old_invoice_id is not None
        else None
    )
    invoice = (
        _get_locked_sales_invoice(db, tenant_id, requested_invoice_id)
        if requested_invoice_id is not None
        else None
    )
    if old_invoice_id is not None and old_invoice is None:
        raise HTTPException(status_code=404, detail="La factura de venta no existe.")
    if requested_invoice_id is not None and invoice is None:
        raise HTTPException(status_code=404, detail="La factura de venta no existe.")
    company_id = (
        collection_update.company_id
        if "company_id" in collection_update.model_fields_set
        else invoice.cliente_id if invoice is not None
        else db_collection.empresa_id
    )
    company = _validate_movement_company(
        db,
        tenant_id,
        company_id,
        "es_cliente",
        enforce_role=(
            collection_update.company_id is not None or invoice is None
        ),
    )
    if invoice is None and company is None:
        raise HTTPException(
            status_code=400,
            detail="Indicá el cliente para registrar un cobro a cuenta.",
        )
    if invoice is not None and company_id != invoice.cliente_id:
        raise HTTPException(
            status_code=400,
            detail="El cliente del cobro debe coincidir con el de la factura.",
        )
    before_data = {
        **snapshot_fields(db_collection, _COLLECTION_AUDIT_FIELDS),
        "invoice_status": old_invoice.estado if old_invoice else None,
    }
    if invoice is not None:
        other_collections = _sales_collected_total(
            db,
            tenant_id,
            invoice.id,
            excluding_collection_id=db_collection.id,
        )
        invoice_total = _invoice_total(db, tenant_id, invoice)
        _ensure_amount_within_balance(
            collection_update.amount,
            invoice_total - other_collections,
            "Esta factura ya está totalmente cobrada.",
        )

    db_collection.factura_venta_id = requested_invoice_id
    db_collection.empresa_id = company.id if company is not None else None
    db_collection.monto = collection_update.amount
    db_collection.fecha_cobro = collection_update.collection_date
    db_collection.metodo_cobro = collection_update.collection_method
    db_collection.nro_comprobante = collection_update.receipt_number
    db_collection.notas = collection_update.notes
    db_collection.tipo_cobro = (
        "cobro_factura" if invoice is not None else "cobro_a_cuenta"
    )
    db.flush()
    for affected_id in {old_invoice_id, requested_invoice_id} - {None}:
        affected = old_invoice if affected_id == old_invoice_id else invoice
        total = _sales_collected_total(db, tenant_id, affected_id)
        _update_invoice_status(
            affected,
            total,
            _invoice_total(db, tenant_id, affected),
        )

    record_audit_event(
        db,
        tenant_id,
        "updated",
        "sales_collection",
        db_collection.id,
        before_data=before_data,
        after_data={
            **snapshot_fields(db_collection, _COLLECTION_AUDIT_FIELDS),
            "invoice_status": invoice.estado if invoice else None,
        },
    )
    db.commit()
    db.refresh(db_collection)
    return db_collection


def delete_collection(db: Session, tenant_id: int, collection_id: int):
    db_collection = (
        db.query(models.SalesCollection)
        .filter(
            models.SalesCollection.tenant_id == tenant_id,
            models.SalesCollection.id == collection_id,
        )
        .first()
    )
    if not db_collection:
        raise HTTPException(status_code=404, detail="El cobro no existe.")

    invoice = (
        _get_locked_sales_invoice(db, tenant_id, db_collection.factura_venta_id)
        if db_collection.factura_venta_id is not None
        else None
    )
    if db_collection.factura_venta_id is not None and not invoice:
        raise HTTPException(status_code=404, detail="La factura de venta no existe.")

    before_data = {
        **snapshot_fields(db_collection, _COLLECTION_AUDIT_FIELDS),
        "invoice_status": invoice.estado if invoice else None,
    }
    db.delete(db_collection)
    db.flush()
    if invoice is not None:
        _update_invoice_status(
            invoice,
            _sales_collected_total(db, tenant_id, invoice.id),
            _invoice_total(db, tenant_id, invoice),
        )
    record_audit_event(
        db,
        tenant_id,
        "deleted",
        "sales_collection",
        db_collection.id,
        before_data=before_data,
        after_data={"invoice_status": invoice.estado if invoice else None},
    )
    db.commit()
    return {"detail": "Cobro eliminado correctamente y estado de factura actualizado."}


def create_payment(db: Session, tenant_id: int, payment: schemas.PaymentCreate):
    invoice = None
    already_paid = Decimal("0.00")
    invoice_total = Decimal("0.00")
    if payment.invoice_id is not None:
        invoice = _get_locked_purchase_invoice(db, tenant_id, payment.invoice_id)
        if not invoice:
            raise HTTPException(status_code=404, detail="La factura no existe.")
        already_paid = _purchase_paid_total(db, tenant_id, payment.invoice_id)
        invoice_total = _invoice_total(db, tenant_id, invoice)
        _ensure_amount_within_balance(
            payment.amount,
            invoice_total - already_paid,
            "Esta factura ya está totalmente pagada.",
        )
    company_id = payment.company_id or (
        invoice.proveedor_id if invoice is not None else None
    )
    company = _validate_movement_company(
        db,
        tenant_id,
        company_id,
        "es_proveedor",
        enforce_role=payment.company_id is not None or invoice is None,
    )
    if invoice is None and company is None:
        raise HTTPException(
            status_code=400,
            detail="Indicá el prestador/proveedor para registrar un pago a cuenta.",
        )
    if invoice is not None and company_id != invoice.proveedor_id:
        raise HTTPException(
            status_code=400,
            detail="El prestador/proveedor del pago debe coincidir con el de la factura.",
        )

    db_payment = models.PurchasePayment(
        tenant_id=tenant_id,
        empresa_id=company.id if company is not None else None,
        factura_compra_id=payment.invoice_id,
        monto=payment.amount,
        fecha_pago=payment.payment_date,
        metodo_pago=payment.payment_method,
        nro_comprobante=payment.receipt_number,
        notas=payment.notes,
        referencia_liquidacion=payment.liquidation_reference,
        tipo_pago=(
            "pago_planilla"
            if payment.liquidation_reference
            else "pago_factura" if invoice is not None
            else "pago_a_cuenta"
        ),
    )
    db.add(db_payment)
    invoice_status_before = invoice.estado if invoice else None
    if invoice is not None:
        _update_invoice_status(
            invoice,
            already_paid + payment.amount,
            invoice_total,
        )
    db.flush()
    record_audit_event(
        db,
        tenant_id,
        "created",
        "purchase_payment",
        db_payment.id,
        before_data={"invoice_status": invoice_status_before},
        after_data={
            **snapshot_fields(db_payment, _PAYMENT_AUDIT_FIELDS),
            "invoice_status": invoice.estado if invoice else None,
        },
    )
    db.commit()
    db.refresh(db_payment)
    return db_payment


def get_payments_by_invoice_id(db: Session, tenant_id: int, invoice_id: int):
    return (
        db.query(models.PurchasePayment)
        .outerjoin(
            models.PaymentInvoiceAllocation,
            models.PaymentInvoiceAllocation.pago_id == models.PurchasePayment.id,
        )
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            or_(
                models.PurchasePayment.factura_compra_id == invoice_id,
                models.PaymentInvoiceAllocation.factura_compra_id == invoice_id,
            ),
        )
        .distinct()
        .order_by(
            models.PurchasePayment.fecha_pago.desc(),
            models.PurchasePayment.id.desc(),
        )
        .all()
    )


def get_account_payments(db: Session, tenant_id: int, limit: int = 100):
    allocations_by_payment = (
        db.query(
            models.PaymentInvoiceAllocation.pago_id.label("pago_id"),
            func.sum(
                models.PaymentInvoiceAllocation.monto_imputado
            ).label("monto_imputado"),
        )
        .filter(models.PaymentInvoiceAllocation.tenant_id == tenant_id)
        .group_by(models.PaymentInvoiceAllocation.pago_id)
        .subquery()
    )
    return (
        db.query(models.PurchasePayment)
        .outerjoin(
            allocations_by_payment,
            allocations_by_payment.c.pago_id == models.PurchasePayment.id,
        )
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            models.PurchasePayment.factura_compra_id.is_(None),
            models.PurchasePayment.monto
            > func.coalesce(allocations_by_payment.c.monto_imputado, 0),
        )
        .order_by(
            models.PurchasePayment.fecha_pago.desc(),
            models.PurchasePayment.id.desc(),
        )
        .limit(limit)
        .all()
    )


def update_payment(
    db: Session,
    tenant_id: int,
    payment_id: int,
    payment_update: schemas.PaymentCreate,
):
    db_payment = (
        db.query(models.PurchasePayment)
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            models.PurchasePayment.id == payment_id,
        )
        .first()
    )
    if not db_payment:
        raise HTTPException(status_code=404, detail="El pago no existe.")

    old_invoice_id = db_payment.factura_compra_id
    requested_invoice_id = (
        payment_update.invoice_id
        if "invoice_id" in payment_update.model_fields_set
        else old_invoice_id
    )
    allocated_total = sum(
        (Decimal(row.monto_imputado) for row in db_payment.imputaciones),
        Decimal("0.00"),
    )
    if allocated_total > payment_update.amount:
        raise HTTPException(
            status_code=400,
            detail="El monto del pago no puede ser menor que las imputaciones existentes.",
        )
    if db_payment.imputaciones and requested_invoice_id is not None:
        raise HTTPException(
            status_code=400,
            detail="Un pago imputado a varias facturas no puede vincularse a una factura directa.",
        )
    old_invoice = (
        _get_locked_purchase_invoice(db, tenant_id, old_invoice_id)
        if old_invoice_id is not None
        else None
    )
    invoice = (
        _get_locked_purchase_invoice(db, tenant_id, requested_invoice_id)
        if requested_invoice_id is not None
        else None
    )
    if old_invoice_id is not None and old_invoice is None:
        raise HTTPException(status_code=404, detail="La factura no existe.")
    if requested_invoice_id is not None and invoice is None:
        raise HTTPException(status_code=404, detail="La factura no existe.")
    company_id = (
        payment_update.company_id
        if "company_id" in payment_update.model_fields_set
        else invoice.proveedor_id if invoice is not None
        else db_payment.empresa_id
    )
    company = _validate_movement_company(
        db,
        tenant_id,
        company_id,
        "es_proveedor",
        enforce_role=payment_update.company_id is not None or invoice is None,
    )
    if requested_invoice_id is None and company is None:
        raise HTTPException(
            status_code=400,
            detail="Indicá el prestador/proveedor para registrar un pago a cuenta.",
        )
    if invoice is not None and company_id != invoice.proveedor_id:
        raise HTTPException(
            status_code=400,
            detail="El prestador/proveedor del pago debe coincidir con el de la factura.",
        )

    before_data = {
        **snapshot_fields(db_payment, _PAYMENT_AUDIT_FIELDS),
        "invoice_status": old_invoice.estado if old_invoice else None,
    }
    if invoice is not None:
        other_payments = _purchase_paid_total(
            db,
            tenant_id,
            invoice.id,
            excluding_payment_id=db_payment.id,
        )
        invoice_total = _invoice_total(db, tenant_id, invoice)
        _ensure_amount_within_balance(
            payment_update.amount,
            invoice_total - other_payments,
            "Esta factura ya está totalmente pagada.",
        )

    db_payment.factura_compra_id = requested_invoice_id
    db_payment.empresa_id = company.id if company is not None else None
    db_payment.monto = payment_update.amount
    db_payment.fecha_pago = payment_update.payment_date
    db_payment.metodo_pago = payment_update.payment_method
    db_payment.nro_comprobante = payment_update.receipt_number
    db_payment.notas = payment_update.notes
    db_payment.referencia_liquidacion = payment_update.liquidation_reference
    db_payment.tipo_pago = (
        "pago_planilla"
        if payment_update.liquidation_reference
        else "pago_imputado" if db_payment.imputaciones
        else "pago_factura" if invoice is not None
        else "pago_a_cuenta"
    )
    affected_invoice_ids = {
        old_invoice_id,
        requested_invoice_id,
        *(row.factura_compra_id for row in db_payment.imputaciones),
    } - {None}
    db.flush()
    for affected_id in affected_invoice_ids:
        _refresh_purchase_invoice_status(db, tenant_id, affected_id)

    record_audit_event(
        db,
        tenant_id,
        "updated",
        "purchase_payment",
        db_payment.id,
        before_data=before_data,
        after_data={
            **snapshot_fields(db_payment, _PAYMENT_AUDIT_FIELDS),
            "invoice_status": invoice.estado if invoice else None,
        },
    )
    db.commit()
    db.refresh(db_payment)
    return db_payment


def delete_payment(db: Session, tenant_id: int, payment_id: int):
    db_payment = (
        db.query(models.PurchasePayment)
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            models.PurchasePayment.id == payment_id,
        )
        .first()
    )
    if not db_payment:
        raise HTTPException(status_code=404, detail="El pago no existe.")

    invoice_ids = {
        db_payment.factura_compra_id,
        *(row.factura_compra_id for row in db_payment.imputaciones),
    } - {None}
    invoices = {
        invoice_id: _get_locked_purchase_invoice(db, tenant_id, invoice_id)
        for invoice_id in invoice_ids
    }
    if any(invoice is None for invoice in invoices.values()):
        raise HTTPException(status_code=404, detail="La factura no existe.")

    before_data = {
        **snapshot_fields(db_payment, _PAYMENT_AUDIT_FIELDS),
        "invoice_status": {
            invoice_id: invoice.estado for invoice_id, invoice in invoices.items()
        },
    }
    db.delete(db_payment)
    db.flush()
    for invoice_id in invoice_ids:
        _refresh_purchase_invoice_status(db, tenant_id, invoice_id)
    record_audit_event(
        db,
        tenant_id,
        "deleted",
        "purchase_payment",
        db_payment.id,
        before_data=before_data,
        after_data={
            "invoice_status": {
                invoice_id: invoices[invoice_id].estado
                for invoice_id in invoice_ids
            }
        },
    )
    db.commit()
    return {"detail": "Pago eliminado correctamente y estado de factura actualizado."}


def get_payment_allocations(db: Session, tenant_id: int, payment_id: int):
    payment = (
        db.query(models.PurchasePayment)
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            models.PurchasePayment.id == payment_id,
        )
        .first()
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="El pago no existe.")
    return payment.imputaciones


def replace_payment_allocations(
    db: Session,
    tenant_id: int,
    payment_id: int,
    data: schemas.PaymentAllocationsReplace,
):
    payment = (
        db.query(models.PurchasePayment)
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            models.PurchasePayment.id == payment_id,
        )
        .with_for_update()
        .first()
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="El pago no existe.")

    allocations_by_invoice = {}
    new_invoice_allocations = []
    seen_new_invoices = set()
    for allocation in data.allocations:
        if allocation.invoice_id is not None:
            if allocation.invoice_id in allocations_by_invoice:
                raise HTTPException(
                    status_code=400,
                    detail="No repitas la misma factura; consolidá el monto en una imputación.",
                )
            allocations_by_invoice[allocation.invoice_id] = allocation.amount
        else:
            new_data = allocation.new_invoice
            if new_data is None or new_data.issuer_id != payment.empresa_id:
                raise HTTPException(
                    status_code=400,
                    detail="La factura nueva debe corresponder al prestador/proveedor del pago.",
                )
            if (
                (new_data.tipo_comprobante or "factura") != "factura"
                or new_data.factura_origen_id is not None
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Solo se pueden cargar facturas formales desde la imputación.",
                )
            identity = (
                new_data.issuer_id,
                new_data.letter,
                new_data.point_of_sale,
                new_data.invoice_number,
            )
            if identity in seen_new_invoices:
                raise HTTPException(
                    status_code=400,
                    detail="No repitas la misma factura nueva en las imputaciones.",
                )
            seen_new_invoices.add(identity)
            existing_invoice = (
                db.query(models.PurchaseInvoice.id)
                .filter(
                    models.PurchaseInvoice.tenant_id == tenant_id,
                    models.PurchaseInvoice.proveedor_id == new_data.issuer_id,
                    models.PurchaseInvoice.letra == new_data.letter,
                    models.PurchaseInvoice.punto_venta == new_data.point_of_sale,
                    models.PurchaseInvoice.nro_factura == new_data.invoice_number,
                )
                .first()
            )
            if existing_invoice:
                raise HTTPException(
                    status_code=400,
                    detail="Ya existe una factura de compra con ese proveedor, letra, punto de venta y número.",
                )
            supplier = _validate_movement_company(
                db,
                tenant_id,
                new_data.issuer_id,
                "es_proveedor",
            )
            if supplier is None:
                raise HTTPException(
                    status_code=404,
                    detail="El prestador/proveedor de la factura no existe.",
                )
            if new_data.receiver_id is not None:
                receiver = (
                    db.query(models.Company)
                    .filter(
                        models.Company.id == new_data.receiver_id,
                        models.Company.tenant_id == tenant_id,
                    )
                    .first()
                )
                if receiver is None:
                    raise HTTPException(
                        status_code=404,
                        detail="La empresa receptora de la factura no existe.",
                    )
            if new_data.cae and db.query(models.PurchaseInvoice.id).filter(
                models.PurchaseInvoice.tenant_id == tenant_id,
                models.PurchaseInvoice.cae == new_data.cae,
            ).first():
                raise HTTPException(
                    status_code=400,
                    detail="El CAE ya está registrado en otra compra.",
                )
            invoice = models.PurchaseInvoice(
                tenant_id=tenant_id,
                proveedor_id=supplier.id,
                receptor_id=new_data.receiver_id,
                letra=new_data.letter,
                punto_venta=new_data.point_of_sale,
                nro_factura=new_data.invoice_number,
                cae=new_data.cae,
                fecha_emision=new_data.issue_date,
                fecha_vencimiento=new_data.due_date,
                monto_total=new_data.total_amount,
                moneda=new_data.currency,
                estado="pendiente",
                factura_recibida=True,
                concepto=new_data.concept,
                tipo_comprobante="factura",
            )
            if allocation.amount > new_data.total_amount:
                raise HTTPException(
                    status_code=400,
                    detail="La imputación supera el importe de la factura nueva.",
                )
            new_invoice_allocations.append((invoice, allocation.amount))

    allocated_total = sum(
        (
            *allocations_by_invoice.values(),
            *(amount for _, amount in new_invoice_allocations),
        ),
        Decimal("0.00"),
    )
    if allocated_total > Decimal(payment.monto):
        raise HTTPException(
            status_code=400,
            detail="La suma de las imputaciones supera el monto total del pago.",
        )

    invoice_ids = sorted(allocations_by_invoice)
    invoices = {}
    for invoice_id in invoice_ids:
        invoice = _get_locked_purchase_invoice(db, tenant_id, invoice_id)
        if invoice is None:
            raise HTTPException(
                status_code=404,
                detail=f"La factura de compra {invoice_id} no existe.",
            )
        if (invoice.tipo_comprobante or "factura") != "factura":
            raise HTTPException(
                status_code=400,
                detail="Las imputaciones solo pueden asignarse a facturas formales.",
            )
        if not invoice.factura_recibida:
            raise HTTPException(
                status_code=400,
                detail="La imputación requiere que la factura formal del prestador esté cargada.",
            )
        if payment.empresa_id != invoice.proveedor_id:
            raise HTTPException(
                status_code=400,
                detail="La factura debe corresponder al prestador/proveedor del pago.",
            )
        already_paid = _purchase_paid_total(
            db,
            tenant_id,
            invoice_id,
            excluding_payment_id=payment.id,
        )
        pending_balance = _invoice_total(db, tenant_id, invoice) - already_paid
        _ensure_amount_within_balance(
            allocations_by_invoice[invoice_id],
            pending_balance,
            f"La factura {invoice_id} ya está totalmente pagada.",
        )
        invoices[invoice_id] = invoice

    for invoice, _ in new_invoice_allocations:
        db.add(invoice)
    if new_invoice_allocations:
        try:
            db.flush()
        except IntegrityError as error:
            db.rollback()
            raise HTTPException(
                status_code=400,
                detail="La factura nueva ya está registrada o no se pudo guardar.",
            ) from error
        for invoice, _ in new_invoice_allocations:
            invoice.numero_interno = (
                f"COMP-{tenant_id}-{invoice.id:06d}"
            )
            record_audit_event(
                db,
                tenant_id,
                "created",
                "purchase_invoice",
                invoice.id,
                after_data=snapshot_fields(
                    invoice,
                    (
                        "proveedor_id",
                        "receptor_id",
                        "letra",
                        "punto_venta",
                        "nro_factura",
                        "cae",
                        "fecha_emision",
                        "fecha_vencimiento",
                        "monto_total",
                        "moneda",
                        "estado",
                        "factura_recibida",
                        "concepto",
                        "tipo_comprobante",
                        "factura_origen_id",
                        "numero_interno",
                    ),
                ),
            )
        db.flush()
        for invoice, amount in new_invoice_allocations:
            invoices[invoice.id] = invoice
            allocations_by_invoice[invoice.id] = amount

    invoice_ids = sorted(allocations_by_invoice)
    previous_direct_invoice_id = payment.factura_compra_id
    previous_invoice_ids = {
        row.factura_compra_id for row in payment.imputaciones
    }
    if previous_direct_invoice_id is not None:
        previous_invoice_ids.add(previous_direct_invoice_id)
    previous_allocations = [
        {
            "factura_compra_id": row.factura_compra_id,
            "monto_imputado": str(row.monto_imputado),
        }
        for row in payment.imputaciones
    ]
    payment.imputaciones.clear()
    payment.factura_compra_id = None
    db.flush()

    for invoice_id, amount in allocations_by_invoice.items():
        db.add(
            models.PaymentInvoiceAllocation(
                tenant_id=tenant_id,
                pago_id=payment.id,
                factura_compra_id=invoice_id,
                monto_imputado=amount,
            )
        )
    db.flush()
    payment.tipo_pago = (
        "pago_planilla"
        if payment.referencia_liquidacion
        else "pago_imputado" if allocations_by_invoice
        else "pago_a_cuenta"
    )
    for invoice_id in previous_invoice_ids | set(invoice_ids):
        invoice = invoices.get(invoice_id) or _get_locked_purchase_invoice(
            db, tenant_id, invoice_id
        )
        if invoice is not None:
            _refresh_purchase_invoice_status(db, tenant_id, invoice_id)

    record_audit_event(
        db,
        tenant_id,
        "updated",
        "purchase_payment_allocations",
        payment.id,
        before_data={
            "factura_compra_id": previous_direct_invoice_id,
            "allocations": previous_allocations,
        },
        after_data={
            "factura_compra_id": payment.factura_compra_id,
            "allocations": [
                {
                    "factura_compra_id": invoice_id,
                    "monto_imputado": str(amount),
                }
                for invoice_id, amount in allocations_by_invoice.items()
            ],
        },
    )
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    db.refresh(payment)
    return payment.imputaciones


def delete_payment_allocation(
    db: Session,
    tenant_id: int,
    payment_id: int,
    allocation_id: int,
):
    payment = (
        db.query(models.PurchasePayment)
        .filter(
            models.PurchasePayment.tenant_id == tenant_id,
            models.PurchasePayment.id == payment_id,
        )
        .with_for_update()
        .first()
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="El pago no existe.")
    allocation = (
        db.query(models.PaymentInvoiceAllocation)
        .filter(
            models.PaymentInvoiceAllocation.tenant_id == tenant_id,
            models.PaymentInvoiceAllocation.pago_id == payment_id,
            models.PaymentInvoiceAllocation.id == allocation_id,
        )
        .first()
    )
    if allocation is None:
        raise HTTPException(status_code=404, detail="La imputación no existe.")

    invoice_id = allocation.factura_compra_id
    allocation_before = snapshot_fields(
        allocation,
        ("pago_id", "factura_compra_id", "monto_imputado"),
    )
    db.delete(allocation)
    db.flush()
    updated_invoice = _refresh_purchase_invoice_status(
        db, tenant_id, invoice_id
    )
    if updated_invoice is None:
        raise HTTPException(status_code=404, detail="La factura no existe.")
    remaining_allocations = (
        db.query(models.PaymentInvoiceAllocation.id)
        .filter(
            models.PaymentInvoiceAllocation.tenant_id == tenant_id,
            models.PaymentInvoiceAllocation.pago_id == payment_id,
        )
        .count()
    )
    if remaining_allocations == 0:
        payment.tipo_pago = (
            "pago_planilla" if payment.referencia_liquidacion else "pago_a_cuenta"
        )
    record_audit_event(
        db,
        tenant_id,
        "deleted",
        "payment_allocation",
        allocation_id,
        before_data=allocation_before,
        after_data={"invoice_status": updated_invoice.estado},
    )
    db.commit()
    db.refresh(payment)
    return {"detail": "Imputación eliminada y saldo de factura actualizado."}
