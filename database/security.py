import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from database.config import settings
from database.database import get_db
# Importamos la clase User directamente
from back.models.user import User

# Configuración de Hasheo de contraseñas con Bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Le indica a FastAPI/Swagger dónde estará el endpoint para pedir el token
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/token", auto_error=False)
ACCESS_TOKEN_COOKIE = "saldook_access_token"
CSRF_TOKEN_COOKIE = "saldook_csrf_token"


def get_password_hash(password: str) -> str:
    """Hashea la contraseña usando Bcrypt."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica si la contraseña coincide con el hash."""
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Crea un token JWT con la información proporcionada y un tiempo de expiración."""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def password_token_version(hashed_password: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode(),
        hashed_password.encode(),
        hashlib.sha256,
    ).hexdigest()


def _cookie_options(max_age: int) -> dict:
    return {
        "max_age": max_age,
        "path": "/",
        "secure": settings.secure_cookies,
        "samesite": "lax",
    }


def set_access_token_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=ACCESS_TOKEN_COOKIE,
        value=token,
        httponly=True,
        **_cookie_options(settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60),
    )


def set_csrf_token_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=CSRF_TOKEN_COOKIE,
        value=token,
        httponly=False,
        **_cookie_options(settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60),
    )


def clear_auth_cookies(response: Response) -> None:
    options = _cookie_options(0)
    response.delete_cookie(
        key=ACCESS_TOKEN_COOKIE,
        httponly=True,
        **options,
    )
    response.delete_cookie(
        key=CSRF_TOKEN_COOKIE,
        httponly=False,
        **options,
    )


def verify_csrf_request(request: Request) -> None:
    cookie_token = request.cookies.get(CSRF_TOKEN_COOKIE)
    header_token = request.headers.get("x-csrf-token")
    origin = request.headers.get("origin")

    if origin and origin not in settings.allowed_origins:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="El origen de la solicitud no está permitido.",
        )
    if (
        not cookie_token
        or not header_token
        or not hmac.compare_digest(cookie_token, header_token)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No se pudo validar la protección CSRF.",
        )


def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
    request: Request = None,
) -> User:
    """Obtiene el usuario actual a partir del token JWT proporcionado."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No se pudo validar las credenciales.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    is_cookie_auth = False
    if not token and request:
        token = request.cookies.get(ACCESS_TOKEN_COOKIE)
        is_cookie_auth = bool(token)
    if not token:
        raise credentials_exception
    if (
        is_cookie_auth
        and request.method.upper() not in {"GET", "HEAD", "OPTIONS"}
    ):
        verify_csrf_request(request)

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        subject = payload.get("sub")
        if not isinstance(subject, str) or not subject.isdecimal():
            raise credentials_exception
        user_id = int(subject)
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.id == user_id).first()
    
    if user is None:
        raise credentials_exception

    token_password_version = payload.get("password_version")
    if (
        not isinstance(token_password_version, str)
        or not hmac.compare_digest(
            token_password_version,
            password_token_version(user.hashed_password),
        )
    ):
        raise credentials_exception
        
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="Cuenta de usuario inactiva"
        )

    db.info["audit_actor_id"] = user.id
    return user


def get_current_superadmin(
    current_user: User = Depends(get_current_user),
) -> User:
    """Solo usuarios marcados como SuperAdmin pueden acceder."""
    if not current_user.is_superadmin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requieren permisos de SuperAdmin.",
        )
    return current_user


def get_current_tenant_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    """Solo los administradores de la organización pueden gestionarla."""
    if not current_user.is_tenant_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requieren permisos de administrador de la organización.",
        )
    return current_user


def is_tenant_admin_or_analyst(current_user: User) -> bool:
    return current_user.is_tenant_admin or current_user.perfil == "analista"


def get_current_tenant_admin_or_analyst(
    current_user: User = Depends(get_current_user),
) -> User:
    if not is_tenant_admin_or_analyst(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requieren permisos de administrador o perfil Analista.",
        )
    return current_user


def _require_profile(current_user: User, profile: str) -> User:
    if is_tenant_admin_or_analyst(current_user) or current_user.perfil == profile:
        return current_user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Tu perfil no tiene permiso para esta operación.",
    )


def get_current_sales_user(
    current_user: User = Depends(get_current_user),
) -> User:
    return _require_profile(current_user, "venta")


def get_current_purchase_user(
    current_user: User = Depends(get_current_user),
) -> User:
    return _require_profile(current_user, "compra")