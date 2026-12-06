"""Response model for ``GET /api/me``."""

from typing import Optional

from pydantic import BaseModel


class MeResponse(BaseModel):
    """Who is signed in, and which profile is theirs.

    With login switched off only ``auth_enabled`` (false) is set; the website
    then keeps using its single local profile.
    """

    auth_enabled: bool
    user_id: Optional[str] = None
    email: Optional[str] = None
    profile_id: Optional[str] = None
