"""Shared test setup.

Tests must not depend on the developer's local `.env`: a copied `.env.example`
(or real keys) would otherwise change defaults such as ENFORCE_ENTITLEMENTS.
"""

from __future__ import annotations

from app.core.config import Settings, get_settings

Settings.model_config["env_file"] = None
get_settings.cache_clear()
