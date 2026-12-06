"""Who is signed in: ``GET /api/me``.

The website calls this right after sign-in to learn which profile belongs to
the account. ``profile_id`` is null until the profile is linked to the account
(the one-line UPDATE after migration 005, see the README).
"""

from typing import Optional

from fastapi import APIRouter, Depends

from app.core.auth import CurrentUser, owned_profiles, require_user
from app.schemas.me import MeResponse

router = APIRouter()


@router.get("/me", response_model=MeResponse)
def read_me(user: Optional[CurrentUser] = Depends(require_user)) -> MeResponse:
    if user is None:
        return MeResponse(auth_enabled=False)
    profile_ids = sorted(owned_profiles(user.id))
    return MeResponse(
        auth_enabled=True,
        user_id=user.id,
        email=user.email,
        profile_id=profile_ids[0] if profile_ids else None,
    )
