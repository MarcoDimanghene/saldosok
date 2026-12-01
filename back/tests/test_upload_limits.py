import os
import tempfile
import unittest
from io import BytesIO
from unittest.mock import patch

import fitz
from fastapi import HTTPException, UploadFile

from back.routes.extract import _store_upload, extract_invoice
from engine.extract import (
    DocumentPageLimitError,
    MAX_PDF_PAGES,
    get_text,
)


class UploadLimitTests(unittest.TestCase):
    def test_streaming_upload_stops_when_size_limit_is_exceeded(self):
        upload = UploadFile(
            file=BytesIO(b"0123456789abcdef"),
            filename="invoice.pdf",
        )

        with patch("back.routes.extract.MAX_UPLOAD_SIZE_BYTES", 8):
            with self.assertRaises(HTTPException) as error:
                _store_upload(upload, ".pdf")

        self.assertEqual(error.exception.status_code, 413)

    def test_empty_upload_is_rejected(self):
        upload = UploadFile(file=BytesIO(b""), filename="invoice.pdf")

        with self.assertRaises(HTTPException) as error:
            _store_upload(upload, ".pdf")

        self.assertEqual(error.exception.status_code, 400)

    def test_image_upload_is_rejected(self):
        upload = UploadFile(file=BytesIO(b"image data"), filename="invoice.png")

        with self.assertRaises(HTTPException) as error:
            extract_invoice(file=upload, db=None, current_user=None)

        self.assertEqual(error.exception.status_code, 400)
        self.assertIn("PDF", error.exception.detail)

    def test_pdf_page_limit_is_checked_before_ocr(self):
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as pdf_file:
            pdf_path = pdf_file.name

        try:
            with fitz.open() as document:
                for _ in range(MAX_PDF_PAGES + 1):
                    document.new_page()
                document.save(pdf_path)

            with self.assertRaises(DocumentPageLimitError):
                get_text(pdf_path)
        finally:
            os.unlink(pdf_path)

    def test_scanned_pdf_is_rejected_with_clear_message(self):
        with fitz.open() as document:
            document.new_page()
            pdf_bytes = document.tobytes()
        upload = UploadFile(file=BytesIO(pdf_bytes), filename="scanned.pdf")

        with self.assertRaises(HTTPException) as error:
            extract_invoice(file=upload, db=None, current_user=None)

        self.assertEqual(error.exception.status_code, 422)
        self.assertIn("escaneado", error.exception.detail)


if __name__ == "__main__":
    unittest.main()
