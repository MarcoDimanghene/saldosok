from pydantic import BaseModel, ConfigDict, Field, model_validator
from datetime import datetime, date
from typing import Literal, Optional
from decimal import Decimal
from back.schemas.invoices import PurchaseInvoiceCreate


# =====================================================================
# 1. COBROS DE VENTAS (Sales Collections)
# =====================================================================
class CollectionBase(BaseModel):
    invoice_id: Optional[int] = None        # Mapea a 'factura_venta_id'
    company_id: Optional[int] = None
    amount: Decimal = Field(..., gt=0, max_digits=15, decimal_places=2)  # Mapea a 'monto'
    collection_date: date                   # Mapea a 'fecha_cobro'
    collection_method: Optional[str] = "Transferencia"  # Mapea a 'metodo_cobro'
    receipt_number: Optional[str] = None    # Mapea a 'nro_comprobante'
    notes: Optional[str] = None             # Mapea a 'notas'

class CollectionCreate(CollectionBase):
    pass

class CollectionResponse(BaseModel):
    id: int
    factura_venta_id: Optional[int] = None
    empresa_id: Optional[int] = None
    monto: Decimal
    fecha_cobro: Optional[date] = None
    metodo_cobro: Optional[str] = None
    nro_comprobante: Optional[str] = None
    notas: Optional[str] = None
    tipo_cobro: str
    fecha_creacion: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# =====================================================================
# 2. PAGOS DE COMPRAS (Purchase Payments)
# =====================================================================
class PaymentBase(BaseModel):
    invoice_id: Optional[int] = None        # Mapea a 'factura_compra_id'
    company_id: Optional[int] = None
    amount: Decimal = Field(..., gt=0, max_digits=15, decimal_places=2)  # Mapea a 'monto'
    payment_date: date                      # Mapea a 'fecha_pago'
    payment_method: Optional[str] = "Transferencia"  # Mapea a 'metodo_pago'
    receipt_number: Optional[str] = None    # Mapea a 'nro_comprobante'
    notes: Optional[str] = None             # Mapea a 'notas'
    liquidation_reference: Optional[str] = Field(None, max_length=100)

class PaymentCreate(PaymentBase):
    pass

class PaymentResponse(BaseModel):
    id: int
    factura_compra_id: Optional[int] = None
    empresa_id: Optional[int] = None
    monto: Decimal
    fecha_pago: Optional[date] = None
    metodo_pago: Optional[str] = None
    nro_comprobante: Optional[str] = None
    notas: Optional[str] = None
    referencia_liquidacion: Optional[str] = None
    tipo_pago: str
    monto_imputado: Decimal = Decimal("0.00")
    monto_disponible: Decimal = Decimal("0.00")
    fecha_creacion: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class PaymentAllocationCreate(BaseModel):
    invoice_id: Optional[int] = None
    new_invoice: Optional[PurchaseInvoiceCreate] = None
    amount: Decimal = Field(..., gt=0, max_digits=15, decimal_places=2)

    @model_validator(mode="after")
    def require_existing_or_new_invoice(self):
        if (self.invoice_id is None) == (self.new_invoice is None):
            raise ValueError("Indicá una factura existente o los datos de una factura nueva.")
        return self


class PaymentAllocationsReplace(BaseModel):
    allocations: list[PaymentAllocationCreate]


class PaymentAllocationResponse(BaseModel):
    id: int
    pago_id: int
    factura_compra_id: int
    monto_imputado: Decimal

    model_config = ConfigDict(from_attributes=True)


PaymentRequestStatus = Literal["PENDIENTE", "REALIZADO", "CANCELADO"]


class PaymentRequestCreate(BaseModel):
    empresa_id: int
    factura_compra_id: Optional[int] = None
    monto_solicitado: Decimal = Field(
        ...,
        gt=0,
        max_digits=15,
        decimal_places=2,
    )
    fecha_solicitud: date = Field(default_factory=date.today)
    notas: Optional[str] = None


class PaymentRequestResponse(BaseModel):
    id: int
    tenant_id: int
    empresa_id: int
    factura_compra_id: Optional[int] = None
    monto_solicitado: Decimal
    fecha_solicitud: date
    estado: PaymentRequestStatus
    notas: Optional[str] = None
    solicitante_nombre: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class PaymentRequestExecute(BaseModel):
    fecha_pago: date
    metodo_pago: str = "Transferencia"
    nro_comprobante: Optional[str] = None


class PaymentRequestExecutionResponse(BaseModel):
    solicitud: PaymentRequestResponse
    pago: PaymentResponse


class PaymentDateUpdate(BaseModel):
    fecha_pago: date


class CollectionDateUpdate(BaseModel):
    fecha_cobro: date