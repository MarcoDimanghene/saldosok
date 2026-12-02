from sqlalchemy import (
    Column,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database.database import Base
from decimal import Decimal

# ==========================================
# 1. TABLA COBROS DE VENTAS
# ==========================================
class SalesCollection(Base):
    __tablename__ = "cobros_ventas"

    id = Column(Integer, primary_key=True, index=True)
    
    # Aislamiento directo por Tenant
    tenant_id = Column(Integer, ForeignKey("organizaciones.id"), nullable=False)
    empresa_id = Column(Integer, ForeignKey("clientes.id"), nullable=True)
    
    factura_venta_id = Column(Integer, ForeignKey("facturas_venta.id"), nullable=True)
    monto = Column(Numeric(15, 2), nullable=False)
    fecha_cobro = Column(Date, server_default=func.current_date())
    metodo_cobro = Column(String) # Ej: "Transferencia", "Cheque", "Efectivo"
    nro_comprobante = Column(String)
    notas = Column(Text)
    tipo_cobro = Column(String, nullable=False, default="cobro_factura", server_default="cobro_factura")
    fecha_creacion = Column(DateTime(timezone=True), server_default=func.now())

    # Relaciones
    organizacion = relationship("Tenant")
    empresa = relationship("Company")
    factura = relationship("SalesInvoice", back_populates="cobros")


# ==========================================
# 2. TABLA PAGOS DE COMPRAS
# ==========================================
class PurchasePayment(Base):
    __tablename__ = "pagos_compras"

    id = Column(Integer, primary_key=True, index=True)
    
    # Aislamiento directo por Tenant
    tenant_id = Column(Integer, ForeignKey("organizaciones.id"), nullable=False)
    empresa_id = Column(Integer, ForeignKey("clientes.id"), nullable=True)
    
    factura_compra_id = Column(Integer, ForeignKey("facturas_compra.id"), nullable=True)
    monto = Column(Numeric(15, 2), nullable=False)
    fecha_pago = Column(Date, server_default=func.current_date())
    metodo_pago = Column(String) # Ej: "Transferencia", "Cheque", "Efectivo"
    nro_comprobante = Column(String)
    notas = Column(Text)
    referencia_liquidacion = Column(String(100))
    tipo_pago = Column(String, nullable=False, default="pago_factura", server_default="pago_factura")
    fecha_creacion = Column(DateTime(timezone=True), server_default=func.now())

    # Relaciones
    organizacion = relationship("Tenant")
    empresa = relationship("Company")
    factura = relationship("PurchaseInvoice", back_populates="pagos")
    imputaciones = relationship(
        "PaymentInvoiceAllocation",
        back_populates="pago",
        cascade="all, delete-orphan",
    )

    @property
    def monto_imputado(self):
        return sum(
            (
                row.monto_imputado or Decimal("0.00")
                for row in self.imputaciones
            ),
            Decimal("0.00"),
        )

    @property
    def monto_disponible(self):
        if self.factura_compra_id is not None:
            return Decimal("0.00")
        return max(
            Decimal(self.monto or 0) - self.monto_imputado,
            Decimal("0.00"),
        )


class PaymentInvoiceAllocation(Base):
    __tablename__ = "pago_factura"
    __table_args__ = (
        UniqueConstraint(
            "pago_id",
            "factura_compra_id",
            name="uq_pago_factura_pago_comprobante",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, ForeignKey("organizaciones.id"), nullable=False)
    pago_id = Column(Integer, ForeignKey("pagos_compras.id"), nullable=False)
    factura_compra_id = Column(Integer, ForeignKey("facturas_compra.id"), nullable=False)
    monto_imputado = Column(Numeric(15, 2), nullable=False)
    fecha_creacion = Column(DateTime(timezone=True), server_default=func.now())

    organizacion = relationship("Tenant")
    pago = relationship("PurchasePayment", back_populates="imputaciones")
    factura = relationship("PurchaseInvoice", back_populates="imputaciones")


class PaymentRequest(Base):
    __tablename__ = "solicitudes_pago"
    __table_args__ = (
        CheckConstraint(
            "estado IN ('PENDIENTE', 'REALIZADO', 'CANCELADO')",
            name="ck_solicitudes_pago_estado",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, ForeignKey("organizaciones.id"), nullable=False)
    empresa_id = Column(Integer, ForeignKey("clientes.id"), nullable=False)
    factura_compra_id = Column(
        Integer,
        ForeignKey("facturas_compra.id"),
        nullable=True,
    )
    monto_solicitado = Column(Numeric(15, 2), nullable=False)
    fecha_solicitud = Column(Date, nullable=False, server_default=func.current_date())
    estado = Column(
        String(20),
        nullable=False,
        default="PENDIENTE",
        server_default="PENDIENTE",
    )
    notas = Column(Text)

    organizacion = relationship("Tenant")
    empresa = relationship("Company")
    factura = relationship("PurchaseInvoice")