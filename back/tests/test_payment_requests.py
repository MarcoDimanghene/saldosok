import unittest
from datetime import date
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from back import models
from back.crud.payments import (
    create_payment_request,
    execute_payment_request,
    get_account_payments,
    get_payment_requests,
    update_collection_date,
    update_payment_date,
)
from back.crud.dashboard import get_dashboard_summary
from back.schemas.payments import (
    CollectionDateUpdate,
    PaymentDateUpdate,
    PaymentRequestCreate,
    PaymentRequestExecute,
)
from back.services.payment_totals import get_purchase_paid_total
from database.database import Base


class PaymentRequestTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.session = sessionmaker(bind=self.engine)()

        self.tenant = models.Tenant(
            cuit="30111111111",
            razon_social="Tenant solicitudes",
            condicion_iva="Responsable Inscripto",
        )
        self.other_tenant = models.Tenant(
            cuit="30222222222",
            razon_social="Otro tenant",
            condicion_iva="Responsable Inscripto",
        )
        self.session.add_all([self.tenant, self.other_tenant])
        self.session.flush()

        self.supplier = models.Company(
            cuit="20111111111",
            razon_social="Proveedor local",
            tenant_id=self.tenant.id,
            es_proveedor=True,
        )
        self.foreign_supplier = models.Company(
            cuit="20222222222",
            razon_social="Proveedor externo",
            tenant_id=self.other_tenant.id,
            es_proveedor=True,
        )
        self.session.add_all([self.supplier, self.foreign_supplier])
        self.session.flush()

        self.invoice = models.PurchaseInvoice(
            tenant_id=self.tenant.id,
            proveedor_id=self.supplier.id,
            monto_total=Decimal("100.00"),
            estado="pendiente",
            factura_recibida=True,
            tipo_comprobante="factura",
        )
        self.session.add(self.invoice)
        self.session.commit()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def request_data(self, amount, invoice_id=None, company_id=None, notes=None):
        return PaymentRequestCreate(
            empresa_id=company_id or self.supplier.id,
            factura_compra_id=invoice_id,
            monto_solicitado=amount,
            fecha_solicitud=date.today(),
            notas=notes,
        )

    def test_request_checks_invoice_balance_and_tenant_supplier(self):
        with self.assertRaises(HTTPException) as balance_error:
            create_payment_request(
                self.session,
                self.tenant.id,
                self.request_data("100.01", self.invoice.id),
            )
        self.assertEqual(balance_error.exception.status_code, 400)

        with self.assertRaises(HTTPException) as supplier_error:
            create_payment_request(
                self.session,
                self.tenant.id,
                self.request_data(
                    "10.00",
                    self.invoice.id,
                    company_id=self.foreign_supplier.id,
                ),
            )
        self.assertEqual(supplier_error.exception.status_code, 404)

        request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("100.00", self.invoice.id),
        )
        self.assertEqual(request.estado, "PENDIENTE")

    def test_pending_requests_reserve_invoice_balance(self):
        create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("75.00", self.invoice.id),
        )

        with self.assertRaises(HTTPException) as excess_request_error:
            create_payment_request(
                self.session,
                self.tenant.id,
                self.request_data("25.01", self.invoice.id),
            )
        self.assertEqual(excess_request_error.exception.status_code, 400)

        remaining_request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("25.00", self.invoice.id),
        )
        self.assertEqual(remaining_request.estado, "PENDIENTE")

        with self.assertRaises(HTTPException) as exhausted_error:
            create_payment_request(
                self.session,
                self.tenant.id,
                self.request_data("0.01", self.invoice.id),
            )
        self.assertEqual(exhausted_error.exception.status_code, 400)

    def test_execution_creates_one_allocation_and_cannot_be_repeated(self):
        request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("75.00", self.invoice.id),
        )

        completed_request, payment = execute_payment_request(
            self.session,
            self.tenant.id,
            request.id,
            PaymentRequestExecute(
                fecha_pago=date(2026, 12, 1),
                metodo_pago="Transferencia",
                nro_comprobante="TR-123",
            ),
        )

        self.assertEqual(completed_request.estado, "REALIZADO")
        self.assertEqual(payment.fecha_pago, date(2026, 12, 1))
        self.assertIsNone(payment.factura_compra_id)
        self.assertEqual(payment.empresa_id, self.supplier.id)
        self.assertEqual(payment.monto, Decimal("75.00"))
        self.assertEqual(len(payment.imputaciones), 1)
        self.assertEqual(payment.monto_disponible, Decimal("0.00"))
        self.assertEqual(
            payment.imputaciones[0].factura_compra_id,
            self.invoice.id,
        )
        self.assertEqual(
            get_purchase_paid_total(self.session, self.tenant.id, self.invoice.id),
            Decimal("75.00"),
        )
        self.assertEqual(self.invoice.estado, "parcial")
        summary = get_dashboard_summary(self.session, self.tenant.id)
        self.assertEqual(summary["total_paid"], Decimal("75.00"))
        self.assertEqual(summary["accounts_payable"], Decimal("25.00"))

        with self.assertRaises(HTTPException) as repeat_error:
            execute_payment_request(
                self.session,
                self.tenant.id,
                request.id,
                PaymentRequestExecute(fecha_pago=date.today()),
            )
        self.assertEqual(repeat_error.exception.status_code, 409)

        with self.assertRaises(HTTPException) as remaining_balance_error:
            create_payment_request(
                self.session,
                self.tenant.id,
                self.request_data("25.01", self.invoice.id),
            )
        self.assertEqual(remaining_balance_error.exception.status_code, 400)

    def test_account_payment_list_hides_fully_allocated_request_payment(self):
        request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("75.00", self.invoice.id),
        )
        _, requested_payment = execute_payment_request(
            self.session,
            self.tenant.id,
            request.id,
            PaymentRequestExecute(fecha_pago=date.today()),
        )
        unallocated_payment = models.PurchasePayment(
            tenant_id=self.tenant.id,
            empresa_id=self.supplier.id,
            monto=Decimal("50.00"),
            fecha_pago=date.today(),
            tipo_pago="pago_a_cuenta",
        )
        partial_payment = models.PurchasePayment(
            tenant_id=self.tenant.id,
            empresa_id=self.supplier.id,
            monto=Decimal("80.00"),
            fecha_pago=date.today(),
            tipo_pago="pago_a_cuenta",
        )
        self.session.add_all([unallocated_payment, partial_payment])
        self.session.flush()
        self.session.add(
            models.PaymentInvoiceAllocation(
                tenant_id=self.tenant.id,
                pago_id=partial_payment.id,
                factura_compra_id=self.invoice.id,
                monto_imputado=Decimal("30.00"),
            )
        )
        self.session.commit()

        available_payments = get_account_payments(self.session, self.tenant.id)

        self.assertEqual(
            {payment.id for payment in available_payments},
            {unallocated_payment.id, partial_payment.id},
        )
        self.assertNotIn(requested_payment.id, {
            payment.id for payment in available_payments
        })
        self.assertEqual(
            next(
                payment.monto_disponible
                for payment in available_payments
                if payment.id == partial_payment.id
            ),
            Decimal("50.00"),
        )

    def test_request_without_invoice_is_unallocated_and_keeps_notes(self):
        request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data(
                "500.00",
                notes="Planilla LIQ-2026-12",
            ),
        )

        completed_request, payment = execute_payment_request(
            self.session,
            self.tenant.id,
            request.id,
            PaymentRequestExecute(fecha_pago=date.today()),
        )

        self.assertEqual(completed_request.estado, "REALIZADO")
        self.assertIsNone(payment.factura_compra_id)
        self.assertEqual(payment.imputaciones, [])
        self.assertEqual(payment.notas, "Planilla LIQ-2026-12")
        self.assertEqual(payment.tipo_pago, "pago_a_cuenta")

    def test_execution_rechecks_invoice_balance_after_request_creation(self):
        request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("75.00", self.invoice.id),
        )
        self.session.add(
            models.PurchasePayment(
                tenant_id=self.tenant.id,
                empresa_id=self.supplier.id,
                factura_compra_id=self.invoice.id,
                monto=Decimal("40.00"),
                fecha_pago=date.today(),
                tipo_pago="pago_factura",
            )
        )
        self.session.commit()

        with self.assertRaises(HTTPException) as balance_error:
            execute_payment_request(
                self.session,
                self.tenant.id,
                request.id,
                PaymentRequestExecute(fecha_pago=date.today()),
            )

        self.assertEqual(balance_error.exception.status_code, 400)
        self.assertEqual(request.estado, "PENDIENTE")
        self.assertEqual(self.session.query(models.PurchasePayment).count(), 1)

    def test_requests_filter_by_state_and_are_tenant_scoped(self):
        request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("10.00", self.invoice.id),
        )
        execute_payment_request(
            self.session,
            self.tenant.id,
            request.id,
            PaymentRequestExecute(fecha_pago=date.today()),
        )

        self.assertEqual(
            [row.id for row in get_payment_requests(
                self.session,
                self.tenant.id,
                estado="REALIZADO",
            )],
            [request.id],
        )
        self.assertEqual(
            get_payment_requests(
                self.session,
                self.other_tenant.id,
                estado="REALIZADO",
            ),
            [],
        )
        with self.assertRaises(HTTPException) as tenant_error:
            execute_payment_request(
                self.session,
                self.other_tenant.id,
                request.id,
                PaymentRequestExecute(fecha_pago=date.today()),
            )
        self.assertEqual(tenant_error.exception.status_code, 404)

    def test_request_list_includes_the_user_who_submitted_it(self):
        requester = models.User(
            nombre="María Solicitante",
            username="maria.solicitante",
            hashed_password="test-hash",
            tenant_id=self.tenant.id,
        )
        self.session.add(requester)
        self.session.commit()

        request = create_payment_request(
            self.session,
            self.tenant.id,
            self.request_data("10.00", self.invoice.id),
            solicitante_user_id=requester.id,
        )

        listed_request = get_payment_requests(
            self.session,
            self.tenant.id,
            estado="PENDIENTE",
        )[0]

        self.assertEqual(listed_request.id, request.id)
        self.assertEqual(
            listed_request.solicitante_nombre,
            "María Solicitante",
        )

    def test_payment_and_collection_dates_update_with_tenant_scope(self):
        payment = models.PurchasePayment(
            tenant_id=self.tenant.id,
            empresa_id=self.supplier.id,
            monto=Decimal("10.00"),
            fecha_pago=date(2026, 11, 1),
        )
        collection = models.SalesCollection(
            tenant_id=self.tenant.id,
            empresa_id=self.supplier.id,
            monto=Decimal("10.00"),
            fecha_cobro=date(2026, 11, 1),
        )
        self.session.add_all([payment, collection])
        self.session.commit()

        updated_payment = update_payment_date(
            self.session,
            self.tenant.id,
            payment.id,
            PaymentDateUpdate(fecha_pago=date(2026, 12, 1)).fecha_pago,
        )
        updated_collection = update_collection_date(
            self.session,
            self.tenant.id,
            collection.id,
            CollectionDateUpdate(fecha_cobro=date(2026, 12, 2)).fecha_cobro,
        )
        self.assertEqual(updated_payment.fecha_pago, date(2026, 12, 1))
        self.assertEqual(updated_collection.fecha_cobro, date(2026, 12, 2))

        with self.assertRaises(HTTPException) as payment_error:
            update_payment_date(
                self.session,
                self.other_tenant.id,
                payment.id,
                date.today(),
            )
        self.assertEqual(payment_error.exception.status_code, 404)

        with self.assertRaises(HTTPException) as collection_error:
            update_collection_date(
                self.session,
                self.other_tenant.id,
                collection.id,
                date.today(),
            )
        self.assertEqual(collection_error.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
