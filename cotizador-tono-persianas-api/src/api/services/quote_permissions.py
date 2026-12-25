"""Role and ownership permission checks for quotes (owner, admin, operator)."""

from api.core.errors import AppError
from api.models.core import UserProfile
from api.models.enums import QuoteStatus, UserRole
from api.models.quoter import Quote


def is_admin_or_owner(user: UserProfile) -> bool:
    return user.role in {UserRole.OWNER, UserRole.ADMIN}


def can_manage_quote(quote: Quote, user: UserProfile) -> bool:
    """Owner/Admin or the current assigned quote owner can mutate non-VENDIDA quotes."""
    return is_admin_or_owner(user) or quote.owner_user_id == user.id


def assert_can_manage_quote(quote: Quote, user: UserProfile, action_label: str = "modificar") -> None:
    if not can_manage_quote(quote, user):
        owner_name = quote.owner.full_name if quote.owner is not None else "otro usuario"
        raise AppError(
            code="QUOTE_FORBIDDEN",
            message=(
                f"Esta cotización pertenece a {owner_name}. Solo el propietario actual, "
                f"el Dueño o un Administrador puede {action_label} esta cotización."
            ),
            status_code=403,
        )


def can_reassign_quote(quote: Quote, user: UserProfile) -> bool:
    """
    Reassignment rules:
    - VENDIDA: strictly Dueño (`owner`) or Administrador (`admin`).
    - Other statuses: current owner, Dueño (`owner`), or Administrador (`admin`).
    """
    if quote.status == QuoteStatus.VENDIDA:
        return is_admin_or_owner(user)
    return can_manage_quote(quote, user)


def assert_can_reassign_quote(quote: Quote, user: UserProfile) -> None:
    if not can_reassign_quote(quote, user):
        if quote.status == QuoteStatus.VENDIDA:
            raise AppError(
                code="QUOTE_FORBIDDEN",
                message="Solo el Dueño o un Administrador puede reasignar una cotización VENDIDA.",
                status_code=403,
            )
        assert_can_manage_quote(quote, user, "reasignar")


def can_delete_quote_draft(quote: Quote, user: UserProfile) -> bool:
    return (
        can_manage_quote(quote, user)
        and quote.status == QuoteStatus.BORRADOR
        and quote.sent_at is None
    )
