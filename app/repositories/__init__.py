"""Persistence repositories."""

from app.repositories.base import ScanRepository
from app.repositories.sqlite import SQLiteScanRepository

__all__ = ["SQLiteScanRepository", "ScanRepository"]
