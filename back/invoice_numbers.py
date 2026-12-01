import re
from decimal import Decimal, InvalidOperation


def _format_numeric_identifier(value, width: int, maximum_digits: int) -> str:
    if isinstance(value, bool):
        raise ValueError("El valor debe contener solamente dígitos.")
    raw = str(value).strip()
    if re.fullmatch(r"\d+", raw):
        digits = raw
    else:
        try:
            numeric_value = Decimal(raw)
        except (InvalidOperation, ValueError):
            raise ValueError("El valor debe contener solamente dígitos.") from None
        if not numeric_value.is_finite() or numeric_value != numeric_value.to_integral_value():
            raise ValueError("El valor debe contener solamente dígitos.")
        digits = str(int(numeric_value))
    if len(digits) > maximum_digits:
        raise ValueError(f"El valor debe contener hasta {maximum_digits} dígitos.")
    return digits.zfill(width)


def format_point_of_sale(value) -> str:
    return _format_numeric_identifier(value, width=4, maximum_digits=5)


def format_invoice_number(value) -> str:
    formatted = _format_numeric_identifier(value, width=8, maximum_digits=8)
    if int(formatted) < 1:
        raise ValueError("El número de comprobante debe ser mayor que cero.")
    return formatted
