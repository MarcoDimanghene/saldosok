import hashlib
from http.cookies import SimpleCookie
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException, Request, Response
from pydantic import ValidationError
from jose import jwt
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from back import models
from back.routes.auth import get_csrf_token, login_for_access_token
from back.routes.tenants import register_tenant_with_user, verify_email
from back.services.email import send_verification_email
from back.schemas.tenants import TenantRegister
from back.schemas.user import EmailVerificationToken
from database.database import Base
from database.config import settings
from database.security import (
    ACCESS_TOKEN_COOKIE,
    CSRF_TOKEN_COOKIE,
    get_current_user,
    get_password_hash,
    password_token_version,
)


class EmailVerificationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.session = sessionmaker(bind=self.engine)()
        tenant = models.Tenant(
            cuit="30111111111",
            razon_social="Organización",
            condicion_iva="Responsable Inscripto",
        )
        self.session.add(tenant)
        self.session.flush()
        self.user = models.User(
            nombre="Usuario",
            username="usuario",
            email="user@example.com",
            hashed_password=get_password_hash("secret"),
            tenant_id=tenant.id,
            is_email_verified=False,
        )
        self.session.add(self.user)
        self.session.commit()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def test_csrf_endpoint_sets_a_non_cacheable_cookie(self):
        request = Request({
            "type": "http",
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": "/auth/csrf",
            "raw_path": b"/auth/csrf",
            "query_string": b"",
            "headers": [],
            "client": ("testclient", 50000),
            "server": ("testserver", 80),
        })
        response = Response()

        result = get_csrf_token(request, response)

        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertEqual(
            result["csrf_token"],
            SimpleCookie(response.headers["set-cookie"])[CSRF_TOKEN_COOKIE].value,
        )

    def test_outgoing_email_is_disabled(self):
        with self.assertRaisesRegex(RuntimeError, "está desactivado"):
            send_verification_email("user@example.com", "token")

    def test_unverified_user_can_login(self):
        form = SimpleNamespace(username=self.user.email, password="secret")
        csrf_token = "initial-csrf-token"
        request = Request({
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/auth/token",
            "raw_path": b"/auth/token",
            "query_string": b"",
            "headers": [
                (b"cookie", f"{CSRF_TOKEN_COOKIE}={csrf_token}".encode()),
                (b"x-csrf-token", csrf_token.encode()),
                (b"origin", b"http://localhost:5173"),
            ],
            "client": ("testclient", 50000),
            "server": ("testserver", 80),
        })
        response = Response()

        result = login_for_access_token(request, response, form, self.session)

        self.assertEqual(result["token_type"], "cookie")
        self.assertNotIn("access_token", result)
        cookies = SimpleCookie()
        for header in response.headers.getlist("set-cookie"):
            cookies.load(header)
        self.assertIn(ACCESS_TOKEN_COOKIE, cookies)
        self.assertIn("httponly", response.headers.get("set-cookie").lower())
        access_token = cookies[ACCESS_TOKEN_COOKIE].value
        payload = jwt.decode(
            access_token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
        self.assertEqual(
            payload["password_version"],
            password_token_version(self.user.hashed_password),
        )
        expires_at = datetime.fromtimestamp(payload["exp"], timezone.utc)
        self.assertGreater(
            expires_at,
            datetime.now(timezone.utc) + timedelta(days=364),
        )
        self.assertIs(get_current_user(access_token, self.session), self.user)

        self.user.hashed_password = get_password_hash("new-secret")
        self.session.commit()
        with self.assertRaises(HTTPException) as error:
            get_current_user(access_token, self.session)
        self.assertEqual(error.exception.status_code, 401)

    def test_verification_token_is_single_use(self):
        raw_token = "one-time-token"
        verification = models.EmailVerification(
            user_id=self.user.id,
            token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        self.session.add(verification)
        self.session.commit()

        result = verify_email(EmailVerificationToken(token=raw_token), self.session)

        self.assertTrue(self.user.is_email_verified)
        self.assertEqual(
            result["message"],
            "Correo confirmado. Ya puedes recuperar tu contraseña por email.",
        )
        with self.assertRaises(HTTPException):
            verify_email(EmailVerificationToken(token=raw_token), self.session)

    def test_expired_token_cannot_verify_email(self):
        raw_token = "expired-token"
        verification = models.EmailVerification(
            user_id=self.user.id,
            token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
            expires_at=datetime.now(timezone.utc) - timedelta(hours=1),
        )
        self.session.add(verification)
        self.session.commit()

        with self.assertRaises(HTTPException) as error:
            verify_email(EmailVerificationToken(token=raw_token), self.session)

        self.assertEqual(error.exception.status_code, 400)
        self.assertFalse(self.user.is_email_verified)

    @patch("back.services.email_verification.send_verification_email")
    def test_registration_does_not_send_email(self, send_email):
        registration = TenantRegister(
            nombre="Administradora",
            dni="30123456",
            username="adminnueva",
            email="admin@example.com",
            password="secret",
        )

        result = register_tenant_with_user(registration, self.session)

        created_user = self.session.query(models.User).filter_by(
            email="admin@example.com"
        ).one()
        tenant = self.session.query(models.Tenant).filter_by(
            id=created_user.tenant_id
        ).one()
        self.assertFalse(created_user.is_email_verified)
        self.assertEqual(created_user.dni, "30123456")
        self.assertIsNone(tenant.cuit)
        self.assertIsNone(tenant.razon_social)
        self.assertEqual(self.session.query(models.Company).count(), 0)
        send_email.assert_not_called()
        self.assertEqual(result["user"]["is_email_verified"], False)
        self.assertTrue(result["recovery_code"])
        self.assertIn("correos están desactivados", result["message"])

    def test_registration_requires_email(self):
        with self.assertRaises(ValidationError):
            TenantRegister(
                nombre="Administradora",
                username="admincorreo",
                password="secret",
            )


if __name__ == "__main__":
    unittest.main()
