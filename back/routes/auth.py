import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import or_
from sqlalchemy.orm import Session

from back import models, schemas
from back.services.audit import record_audit_event
from back.models.user import User
from database.database import get_db
from database.security import (
    CSRF_TOKEN_COOKIE,
    clear_auth_cookies,
    create_access_token,
    get_password_hash,
    password_token_version,
    set_access_token_cookie,
    set_csrf_token_cookie,
    verify_csrf_request,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Autenticación"])


@router.get("/csrf")
def get_csrf_token(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    csrf_token = request.cookies.get(CSRF_TOKEN_COOKIE) or secrets.token_urlsafe(32)
    set_csrf_token_cookie(response, csrf_token)
    return {"csrf_token": csrf_token}


@router.post("/token")
def login_for_access_token(
    request: Request,
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    verify_csrf_request(request)
    login_name = form_data.username.strip().lower()
    user = db.query(User).filter(
        or_(User.username == login_name, User.email == login_name)
    ).first()

    # 2. Validamos que el usuario exista y la contraseña coincida con el hash
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 3. Validamos si el usuario no está desactivado
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Usuario inactivo"
        )
    # 4. Generamos el JWT incluyendo el id del usuario (sub) y su tenant_id en los claims
    access_token = create_access_token(
        data={
            "sub": str(user.id),
            "tenant_id": user.tenant_id,
            "password_version": password_token_version(user.hashed_password),
        }
    )
    csrf_token = secrets.token_urlsafe(32)
    set_access_token_cookie(response, access_token)
    set_csrf_token_cookie(response, csrf_token)

    return {"csrf_token": csrf_token, "token_type": "cookie"}


@router.post("/logout")
def logout(request: Request, response: Response):
    verify_csrf_request(request)
    clear_auth_cookies(response)
    return {"message": "La sesión se cerró correctamente."}


@router.post("/forgot-password", response_model=schemas.EmailVerificationResponse)
def request_password_reset(
    request: schemas.PasswordResetRequest,
    db: Session = Depends(get_db),
):
    return {
        "message": "La recuperación por correo está desactivada. Usa el código de recuperación o solicita al administrador que cambie la contraseña."
    }


@router.post("/reset-password", response_model=schemas.EmailVerificationResponse)
def reset_password(
    request: schemas.PasswordResetToken,
    db: Session = Depends(get_db),
):
    token_hash = hashlib.sha256(request.token.encode()).hexdigest()
    reset = db.query(models.PasswordReset).filter(
        models.PasswordReset.token_hash == token_hash
    ).first()
    if not reset:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="El enlace no es válido o ya fue utilizado.")

    expires_at = reset.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        db.delete(reset)
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="El enlace venció. Solicita uno nuevo.")

    user = db.query(User).filter(User.id == reset.user_id).first()
    if not user or not user.is_active:
        db.delete(reset)
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No se encontró una cuenta activa para este enlace.")

    user.hashed_password = get_password_hash(request.new_password)
    user.is_email_verified = True
    record_audit_event(
        db,
        user.tenant_id,
        "password_set",
        "user",
        user.id,
        after_data={"email_verified": True},
        actor_user_id=user.id,
    )
    db.delete(reset)
    db.query(models.PasswordReset).filter(
        models.PasswordReset.user_id == user.id
    ).delete()
    db.commit()
    return {"message": "La contraseña se restableció correctamente."}


@router.post("/recover-with-code", response_model=schemas.EmailVerificationResponse)
def reset_password_with_recovery_code(
    request: schemas.RecoveryCodePasswordReset,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.username == request.username.strip().lower()).first()
    if not user or not user.is_tenant_admin:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Usuario o código de recuperación incorrectos.")

    recovery = db.query(models.PasswordRecoveryCode).filter(
        models.PasswordRecoveryCode.user_id == user.id
    ).first()
    submitted_hash = hashlib.sha256(request.recovery_code.encode()).hexdigest()
    if not recovery or not secrets.compare_digest(recovery.code_hash, submitted_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Usuario o código de recuperación incorrectos.")

    user.hashed_password = get_password_hash(request.new_password)
    record_audit_event(
        db,
        user.tenant_id,
        "password_reset",
        "user",
        user.id,
        after_data={"method": "recovery_code"},
        actor_user_id=user.id,
    )
    db.delete(recovery)
    db.flush()
    replacement_code = secrets.token_urlsafe(18)
    db.add(models.PasswordRecoveryCode(
        user_id=user.id,
        code_hash=hashlib.sha256(replacement_code.encode()).hexdigest(),
    ))
    db.query(models.PasswordReset).filter(
        models.PasswordReset.user_id == user.id
    ).delete()
    db.commit()
    return {
        "message": "La contraseña se restableció correctamente. Guarda el nuevo código de recuperación; el anterior ya no sirve.",
        "recovery_code": replacement_code,
    }
