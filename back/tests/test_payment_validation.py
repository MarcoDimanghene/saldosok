import unittest
from datetime import date
from decimal import Decimal

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from back import models
from back.crud.payments import (
    create_collection,
    create_payment,
    delete_payment_allocation,
    delete_collection,
    get_collections_by_invoice_id,
    get_payments_by_invoice_id,
    replace_payment_allocations,
    update_collection,
    update_payment,
)
from back.crud.invoices import create_purchase_invoice, create_sales_invoice
from back.schemas.payments import (
    CollectionCreate,
    PaymentAllocationCreate,
    PaymentAllocationsReplace,
    PaymentCreate,
)
from back.schemas.invoices import (
    PurchaseInvoiceCreate,
    PurchaseInvoiceResponse,
    SalesInvoiceCreate,
    SalesInvoiceResponse,
)
from database.database import Base


class PaymentValidationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.session = sessionmaker(bind=self.engine)()

        self.tenant = models.Tenant(
            cuit="30111111111",
            razon_social="Tenant pagos",
            condicion_iva="Responsable Inscripto",
        )
        self.session.add(self.tenant)
        self.session.flush()
        self.company = models.Company(
            cuit="20111111111",
            razon_social="Empresa de prueba",
            tenant_id=self.tenant.id,
            es_cliente=True,
            es_proveedor=True,
            es_emisor=True,
        )
        self.session.add(self.company)
        self.session.flush()
        self.sales_invoice = models.SalesInvoice(
            tenant_id=self.tenant.id,
            cliente_id=self.company.id,
            monto_total=Decimal("100.00"),
            estado="pendiente",
        )
        self.purchase_invoice = models.PurchaseInvoice(
            tenant_id=self.tenant.id,
            proveedor_id=self.company.id,
            monto_total=Decimal("100.00"),
            estado="pendiente",
        )
        self.session.add_all([self.sales_invoice, self.purchase_invoice])
        self.session.commit()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def collection_data(self, amount):
        return CollectionCreate(
            invoice_id=self.sales_invoice.id,
            amount=amount,
            collection_date=date.today(),
        )

    def payment_data(self, amount):
        return PaymentCreate(
            invoice_id=self.purchase_invoice.id,
            amount=amount,
            payment_date=date.today(),
        )

    def test_schemas_reject_zero_and_negative_amounts(self):
        for amount in (Decimal("0"), Decimal("-1")):
            with self.subTest(amount=amount):
                with self.assertRaises(ValidationError):
                    self.collection_data(amount)
                with self.assertRaises(ValidationError):
                    self.payment_data(amount)

    def test_collection_cannot_exceed_invoice_balance(self):
        with self.assertRaises(HTTPException) as error:
            create_collection(self.session, self.tenant.id, self.collection_data("100.01"))

        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(self.sales_invoice.estado, "pendiente")

    def test_payment_cannot_exceed_invoice_balance(self):
        with self.assertRaises(HTTPException) as error:
            create_payment(self.session, self.tenant.id, self.payment_data("100.01"))

        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(self.purchase_invoice.estado, "pendiente")

    def test_updating_collection_rejects_amount_over_remaining_balance(self):
        first = create_collection(
            self.session, self.tenant.id, self.collection_data("60.00")
        )
        second = create_collection(
            self.session, self.tenant.id, self.collection_data("30.00")
        )

        with self.assertRaises(HTTPException) as error:
            update_collection(
                self.session,
                self.tenant.id,
                second.id,
                self.collection_data("50.00"),
            )

        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(second.monto, Decimal("30.00"))
        self.assertEqual(self.sales_invoice.estado, "parcial")
        self.assertEqual(first.monto + second.monto, Decimal("90.00"))

    def test_updating_payment_rejects_amount_over_remaining_balance(self):
        first = create_payment(self.session, self.tenant.id, self.payment_data("60.00"))
        second = create_payment(self.session, self.tenant.id, self.payment_data("30.00"))

        with self.assertRaises(HTTPException) as error:
            update_payment(
                self.session,
                self.tenant.id,
                second.id,
                self.payment_data("50.00"),
            )

        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(second.monto, Decimal("30.00"))
        self.assertEqual(self.purchase_invoice.estado, "parcial")
        self.assertEqual(first.monto + second.monto, Decimal("90.00"))

    def test_deleting_collection_recalculates_invoice_status(self):
        collection = create_collection(
            self.session, self.tenant.id, self.collection_data("100.00")
        )
        self.assertEqual(self.sales_invoice.estado, "pagado")

        delete_collection(self.session, self.tenant.id, collection.id)

        self.assertEqual(self.sales_invoice.estado, "pendiente")

    def test_invoice_responses_include_collected_and_paid_totals(self):
        create_collection(self.session, self.tenant.id, self.collection_data("35.50"))
        create_payment(self.session, self.tenant.id, self.payment_data("42.25"))

        sales_response = SalesInvoiceResponse.model_validate(self.sales_invoice)
        purchase_response = PurchaseInvoiceResponse.model_validate(self.purchase_invoice)

        self.assertEqual(sales_response.monto_cobrado, Decimal("35.50"))
        self.assertEqual(purchase_response.monto_pagado, Decimal("42.25"))

    def test_movement_history_is_ordered_newest_first(self):
        earlier = date(2025, 1, 1)
        later = date(2025, 1, 2)
        first_collection = create_collection(
            self.session,
            self.tenant.id,
            CollectionCreate(
                invoice_id=self.sales_invoice.id,
                amount="10.00",
                collection_date=earlier,
            ),
        )
        second_collection = create_collection(
            self.session,
            self.tenant.id,
            CollectionCreate(
                invoice_id=self.sales_invoice.id,
                amount="20.00",
                collection_date=later,
            ),
        )
        first_payment = create_payment(
            self.session,
            self.tenant.id,
            PaymentCreate(
                invoice_id=self.purchase_invoice.id,
                amount="10.00",
                payment_date=earlier,
            ),
        )
        second_payment = create_payment(
            self.session,
            self.tenant.id,
            PaymentCreate(
                invoice_id=self.purchase_invoice.id,
                amount="20.00",
                payment_date=later,
            ),
        )

        collections = get_collections_by_invoice_id(
            self.session, self.tenant.id, self.sales_invoice.id
        )
        payments = get_payments_by_invoice_id(
            self.session, self.tenant.id, self.purchase_invoice.id
        )

        self.assertEqual(
            [movement.id for movement in collections],
            [second_collection.id, first_collection.id],
        )
        self.assertEqual(
            [movement.id for movement in payments],
            [second_payment.id, first_payment.id],
        )

    def test_account_payment_can_be_allocated_and_unallocated_across_invoices(self):
        payment = create_payment(
            self.session,
            self.tenant.id,
            PaymentCreate(
                company_id=self.company.id,
                amount="80.00",
                payment_date=date.today(),
                liquidation_reference="PLAN-2026-04",
            ),
        )
        invoices = [
            models.PurchaseInvoice(
                tenant_id=self.tenant.id,
                proveedor_id=self.company.id,
                monto_total=Decimal("50.00"),
                estado="pendiente",
            )
            for _ in range(2)
        ]
        self.session.add_all(invoices)
        self.session.commit()

        allocations = replace_payment_allocations(
            self.session,
            self.tenant.id,
            payment.id,
            PaymentAllocationsReplace(
                allocations=[
                    PaymentAllocationCreate(
                        invoice_id=invoices[0].id,
                        amount="50.00",
                    ),
                    PaymentAllocationCreate(
                        invoice_id=invoices[1].id,
                        amount="30.00",
                    ),
                ]
            ),
        )

        self.assertIsNone(payment.factura_compra_id)
        self.assertEqual(payment.tipo_pago, "pago_planilla")
        self.assertEqual(invoices[0].estado, "pagado")
        self.assertEqual(invoices[1].estado, "parcial")
        self.assertEqual(invoices[1].monto_pagado, Decimal("30.00"))

        with self.assertRaises(HTTPException) as invoice_balance_error:
            replace_payment_allocations(
                self.session,
                self.tenant.id,
                payment.id,
                PaymentAllocationsReplace(
                    allocations=[
                        PaymentAllocationCreate(
                            invoice_id=invoices[0].id,
                            amount="51.00",
                        )
                    ]
                ),
            )
        self.assertEqual(invoice_balance_error.exception.status_code, 400)

        with self.assertRaises(HTTPException) as error:
            replace_payment_allocations(
                self.session,
                self.tenant.id,
                payment.id,
                PaymentAllocationsReplace(
                    allocations=[
                        PaymentAllocationCreate(
                            invoice_id=invoices[0].id,
                            amount="50.00",
                        ),
                        PaymentAllocationCreate(
                            invoice_id=invoices[1].id,
                            amount="40.00",
                        ),
                    ]
                ),
            )
        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(invoices[1].monto_pagado, Decimal("30.00"))

        second_payment = create_payment(
            self.session,
            self.tenant.id,
            PaymentCreate(
                company_id=self.company.id,
                amount="15.00",
                payment_date=date.today(),
                liquidation_reference="PLAN-2026-05",
            ),
        )
        replace_payment_allocations(
            self.session,
            self.tenant.id,
            second_payment.id,
            PaymentAllocationsReplace(
                allocations=[
                    PaymentAllocationCreate(
                        invoice_id=invoices[1].id,
                        amount="15.00",
                    )
                ]
            ),
        )
        self.assertEqual(invoices[1].monto_pagado, Decimal("45.00"))

        delete_payment_allocation(
            self.session,
            self.tenant.id,
            payment.id,
            allocations[1].id,
        )
        self.assertEqual(invoices[1].estado, "parcial")
        self.assertEqual(invoices[1].monto_pagado, Decimal("15.00"))

    def test_invoice_schema_pads_point_of_sale_and_invoice_number(self):
        invoice = SalesInvoiceCreate(
            issuer_id=self.company.id,
            receiver_id=self.company.id,
            letter="A",
            point_of_sale=1,
            invoice_number=1001,
            issue_date=date.today(),
            estimated_payment_date=date.today(),
            total_amount="10.00",
        )

        self.assertEqual(invoice.point_of_sale, "0001")
        self.assertEqual(invoice.invoice_number, "00001001")

    def test_collection_can_be_recorded_as_client_account_credit(self):
        collection = create_collection(
            self.session,
            self.tenant.id,
            CollectionCreate(
                company_id=self.company.id,
                amount="25.00",
                collection_date=date.today(),
            ),
        )

        self.assertIsNone(collection.factura_venta_id)
        self.assertEqual(collection.tipo_cobro, "cobro_a_cuenta")

    def test_payment_allocation_can_create_formal_invoice_atomically(self):
        payment = create_payment(
            self.session,
            self.tenant.id,
            PaymentCreate(
                company_id=self.company.id,
                amount="80.00",
                payment_date=date.today(),
                liquidation_reference="PLAN-2026-06",
            ),
        )

        allocations = replace_payment_allocations(
            self.session,
            self.tenant.id,
            payment.id,
            PaymentAllocationsReplace(
                allocations=[
                    PaymentAllocationCreate(
                        amount="40.00",
                        new_invoice=PurchaseInvoiceCreate(
                            issuer_id=self.company.id,
                            letter="A",
                            point_of_sale=2,
                            invoice_number=123,
                            issue_date=date.today(),
                            total_amount="100.00",
                        ),
                    )
                ]
            ),
        )

        invoice = self.session.query(models.PurchaseInvoice).filter_by(
            punto_venta="0002",
            nro_factura="00000123",
        ).one()
        self.assertTrue(invoice.factura_recibida)
        self.assertTrue(invoice.numero_interno.startswith("COMP-"))
        self.assertEqual(invoice.monto_pagado, Decimal("40.00"))
        self.assertEqual(allocations[0].factura_compra_id, invoice.id)

    def test_sales_invoice_duplicate_is_rejected_with_descriptive_400(self):
        data = SalesInvoiceCreate(
            issuer_id=self.company.id,
            receiver_id=self.company.id,
            letter="A",
            point_of_sale=1,
            invoice_number=1001,
            issue_date=date.today(),
            estimated_payment_date=date.today(),
            total_amount="10.00",
        )
        create_sales_invoice(self.session, self.tenant.id, data)

        with self.assertRaises(HTTPException) as error:
            create_sales_invoice(self.session, self.tenant.id, data)

        self.assertEqual(error.exception.status_code, 400)
        self.assertIn("Ya existe una factura de venta", error.exception.detail)

    def test_purchase_invoice_duplicate_is_rejected_with_descriptive_400(self):
        data = PurchaseInvoiceCreate(
            issuer_id=self.company.id,
            letter="A",
            point_of_sale=1,
            invoice_number=1001,
            issue_date=date.today(),
            total_amount="10.00",
        )
        create_purchase_invoice(self.session, self.tenant.id, data)

        with self.assertRaises(HTTPException) as error:
            create_purchase_invoice(self.session, self.tenant.id, data)

        self.assertEqual(error.exception.status_code, 400)
        self.assertIn("Ya existe una factura de compra", error.exception.detail)


if __name__ == "__main__":
    unittest.main()
