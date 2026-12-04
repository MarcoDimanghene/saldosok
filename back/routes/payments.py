from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from back import models
from back.crud import payments as crud_payments
from database.database import get_db
from database.security import (
    get_current_purchase_user,
    get_current_sales_user,
    get_current_tenant_admin_or_analyst,
)
import back.schemas as schemas
from typing import List

router = APIRouter(
  prefix="/payments",
  tags=["payments"],
)


@router.post(
    "/requests",
    response_model=schemas.PaymentRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_payment_request(
    request: schemas.PaymentRequestCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_purchase_user),
):
    return crud_payments.create_payment_request(
        db=db,
        tenant_id=current_user.tenant_id,
        request=request,
        solicitante_user_id=current_user.id,
    )


@router.get(
    "/requests",
    response_model=List[schemas.PaymentRequestResponse],
)
def list_payment_requests(
    estado: schemas.PaymentRequestStatus | None = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_tenant_admin_or_analyst),
):
    return crud_payments.get_payment_requests(
        db=db,
        tenant_id=current_user.tenant_id,
        estado=estado,
        skip=skip,
        limit=limit,
    )


@router.post(
    "/requests/{request_id}/execute",
    response_model=schemas.PaymentRequestExecutionResponse,
)
def execute_payment_request(
    request_id: int,
    data: schemas.PaymentRequestExecute,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_tenant_admin_or_analyst),
):
    payment_request, payment = crud_payments.execute_payment_request(
        db=db,
        tenant_id=current_user.tenant_id,
        request_id=request_id,
        data=data,
    )
    return {"solicitud": payment_request, "pago": payment}


#=====================================================================
# 1. ENDPOINTS PARA COBROS (Sales Collections)
#=====================================================================
@router.post("/collection", response_model=schemas.CollectionResponse,status_code=status.HTTP_201_CREATED)
def create_new_collection(collection: schemas.CollectionCreate, db: Session=Depends(get_db), current_user: models.User = Depends(get_current_sales_user)):
  """
    Registra un nuevo cobro para una factura de venta y actualiza su 'status'.
  """
  return crud_payments.create_collection(db=db, tenant_id=current_user.tenant_id, collection=collection)
@router.get("/collection/invoice/{invoice_id}", response_model=List[schemas.CollectionResponse])
def list_collections_by_invoice(invoice_id: int, db: Session= Depends(get_db), current_user: models.User = Depends(get_current_sales_user)):
  """
    Trae la lista de todos los cobros aplicados a una factura de venta específica.
  """
  return crud_payments.get_collections_by_invoice_id(db=db, tenant_id=current_user.tenant_id, invoice_id=invoice_id)


@router.get("/collection/account", response_model=List[schemas.CollectionResponse])
def list_account_collections(
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_sales_user),
):
    return crud_payments.get_account_collections(
        db=db,
        tenant_id=current_user.tenant_id,
        limit=limit,
    )
@router.put("/collection/{collection_id}", response_model=schemas.CollectionResponse)
def update_existing_collection(collection_id: int, collection_update: schemas.CollectionCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_sales_user)):
    """
    Modifica un cobro existente y recalcula el 'status' de la factura de venta.
    """
    return crud_payments.update_collection(db=db, tenant_id=current_user.tenant_id, collection_id=collection_id, collection_update=collection_update)


@router.patch(
    "/collection/{collection_id}/date",
    response_model=schemas.CollectionResponse,
)
def update_collection_date(
    collection_id: int,
    data: schemas.CollectionDateUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_sales_user),
):
    return crud_payments.update_collection_date(
        db=db,
        tenant_id=current_user.tenant_id,
        collection_id=collection_id,
        collection_date=data.fecha_cobro,
    )


@router.delete("/collection/{collection_id}", status_code=status.HTTP_200_OK)
def delete_existing_collection(collection_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_sales_user)):
    """
    Elimina un cobro y recalcula el 'status' de la factura de venta.
    """
    return crud_payments.delete_collection(db=db, tenant_id=current_user.tenant_id, collection_id=collection_id)
#=====================================================================
# 2. ENDPOINTS PARA PAGOS (Purchase Payments)
#=====================================================================
@router.post("/payment", response_model=schemas.PaymentResponse, status_code=status.HTTP_201_CREATED)
def create_new_payment(payment: schemas.PaymentCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_purchase_user)):
    """
    Registra un nuevo pago para una factura de compra y actualiza su 'status'.
    """
    return crud_payments.create_payment(db=db, tenant_id=current_user.tenant_id, payment=payment)


@router.get("/payment/invoice/{invoice_id}", response_model=List[schemas.PaymentResponse])
def list_payments_by_invoice(invoice_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_purchase_user)):
    """
    Trae la lista de todos los pagos aplicados a una factura de compra específica.
    """
    return crud_payments.get_payments_by_invoice_id(db=db, tenant_id=current_user.tenant_id, invoice_id=invoice_id)


@router.get("/payment/account", response_model=List[schemas.PaymentResponse])
def list_account_payments(
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_purchase_user),
):
    return crud_payments.get_account_payments(
        db=db,
        tenant_id=current_user.tenant_id,
        limit=limit,
    )


@router.put("/payment/{payment_id}", response_model=schemas.PaymentResponse)
def update_existing_payment(payment_id: int, payment_update: schemas.PaymentCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_purchase_user)):
    """
    Modifica un pago existente y recalcula el 'status' de la factura de compra.
    """
    return crud_payments.update_payment(db=db, tenant_id=current_user.tenant_id, payment_id=payment_id, payment_update=payment_update)


@router.patch(
    "/payment/{payment_id}/date",
    response_model=schemas.PaymentResponse,
)
def update_payment_date(
    payment_id: int,
    data: schemas.PaymentDateUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_purchase_user),
):
    return crud_payments.update_payment_date(
        db=db,
        tenant_id=current_user.tenant_id,
        payment_id=payment_id,
        payment_date=data.fecha_pago,
    )


@router.delete("/payment/{payment_id}", status_code=status.HTTP_200_OK)
def delete_existing_payment(payment_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_purchase_user)):
    """
    Elimina un pago y recalcula el 'status' de la factura de compra.
    """
    return crud_payments.delete_payment(db=db, tenant_id=current_user.tenant_id, payment_id=payment_id)


@router.get(
    "/payment/{payment_id}/allocations",
    response_model=List[schemas.PaymentAllocationResponse],
)
def list_payment_allocations(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_purchase_user),
):
    return crud_payments.get_payment_allocations(
        db=db,
        tenant_id=current_user.tenant_id,
        payment_id=payment_id,
    )


@router.put(
    "/payment/{payment_id}/allocations",
    response_model=List[schemas.PaymentAllocationResponse],
)
def replace_payment_allocations(
    payment_id: int,
    data: schemas.PaymentAllocationsReplace,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_purchase_user),
):
    """Reemplaza las imputaciones; cada línea usa una factura existente o nueva."""
    return crud_payments.replace_payment_allocations(
        db=db,
        tenant_id=current_user.tenant_id,
        payment_id=payment_id,
        data=data,
    )


@router.delete(
    "/payment/{payment_id}/allocations/{allocation_id}",
    status_code=status.HTTP_200_OK,
)
def delete_payment_allocation(
    payment_id: int,
    allocation_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_purchase_user),
):
    return crud_payments.delete_payment_allocation(
        db=db,
        tenant_id=current_user.tenant_id,
        payment_id=payment_id,
        allocation_id=allocation_id,
    )
