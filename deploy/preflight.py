"""Run from the repository root with python -m deploy.preflight [--paid]. No network requests."""
import argparse
from urllib.parse import urlsplit

from app.core.config import Settings
from app.main import check_production_settings
from dotenv import dotenv_values
from pydantic_settings import SettingsError


def issues(config, support, paid):
    try:
        check_production_settings(config)
    except RuntimeError:
        yield "Set a unique AUTH_SECRET of at least 32 characters."
    if not config.enforce_entitlements:
        yield "Enable plan limits."
    site = urlsplit(config.app_base_url)
    if (site.scheme != "https" or not site.hostname or site.path not in ("", "/") or site.query
            or site.fragment or site.username or site.hostname in {"localhost", "127.0.0.1", "your-domain.com"}):
        yield "Set APP_BASE_URL to the public HTTPS origin."
    if not support or "@" not in support or "your-domain.com" in support:
        yield "Set SUPPORT_EMAIL to a working inbox."
    if not config.gemini_api_key.strip():
        yield "Set GEMINI_API_KEY for measured answers."
    if not (config.resend_api_key.strip() or config.smtp_host.strip()):
        yield "Configure Resend or SMTP."
    if not config.email_from.strip() or "your-domain.com" in config.email_from:
        yield "Set EMAIL_FROM to a verified sender."
    if paid:
        if not config.stripe_secret_key.startswith("sk_live_") or not config.stripe_webhook_secret.startswith("whsec_"):
            yield "Configure live Stripe and webhook secrets before accepting payments."
        ids = [config.stripe_prices.get(f"{tier}_{interval}", "") for tier in ("starter", "growth", "agency")
               for interval in ("month", "year")]
        if not all(p.startswith("price_") for p in ids) or len(set(ids)) != 6:
            yield "Set six distinct recurring Stripe price IDs."
        if not config.perplexity_api_key.strip() or not config.openai_api_key.strip():
            yield "Configure both paid engines."
    elif config.stripe_secret_key or config.stripe_webhook_secret or config.stripe_prices:
        yield "Clear Stripe configuration for free beta or check with --paid."


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--paid", action="store_true")
    args = parser.parse_args()
    try:
        env = dotenv_values(".env")
        problems = list(issues(Settings(environment="prod"), env.get("SUPPORT_EMAIL"), args.paid))
    except (ValueError, SettingsError):
        raise SystemExit("Check .env formatting and types.") from None
    for problem in problems:
        print("-", problem)
    if problems:
        raise SystemExit(1)
    print("Configuration checks passed. Verify external services separately.")
