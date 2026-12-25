"""Authentication, user account, and subscription tier schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.core.entitlements import PlanTier


class RegisterRequest(BaseModel):
    """Account registration payload."""

    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    name: str = Field(default="", max_length=120)


class LoginRequest(BaseModel):
    """Account sign-in payload."""

    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)


class UserProfile(BaseModel):
    """Public user profile returned to the client."""

    id: str
    email: str
    name: str
    plan_tier: PlanTier = "free"
    subscription_open: bool = False
    scans_used_this_month: int = 0
    monthly_scan_quota: int = 5
    probes_used_this_month: int = 0
    monthly_probe_quota: int = 0
    scheduled_brands: int = 0
    max_brands: int = 1
    usage_resets_at: str = ""  # first day of next UTC month (ISO date)
    created_at: str


class AuthResponse(BaseModel):
    """JWT access token + user profile."""

    access_token: str
    token_type: str = "bearer"
    user: UserProfile


class PlanUpgradeRequest(BaseModel):
    """Request to change or upgrade the active subscription tier."""

    plan_tier: PlanTier
    annual: bool = False


class ForgotPasswordRequest(BaseModel):
    """Request to initiate a password reset for an account email."""

    email: str = Field(..., min_length=3, max_length=254)


class ResetPasswordRequest(BaseModel):
    """Complete a password reset using a signed reset token."""

    token: str = Field(..., min_length=10, max_length=2048)
    new_password: str = Field(..., min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    """Update password for an already authenticated user."""

    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
