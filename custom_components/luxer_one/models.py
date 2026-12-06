"""Turning Luxer One's delivery records into tidy packages.

The API's field names are not documented and vary, so every value is read from a
short list of names it has been seen under.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import re
from typing import Any

CARRIERS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"usps|postal|post office", re.I), "USPS"),
    (re.compile(r"amazon|amzl", re.I), "Amazon"),
    (re.compile(r"fedex|federal express", re.I), "FedEx"),
    (re.compile(r"dhl", re.I), "DHL"),
    (re.compile(r"\bups\b|united parcel", re.I), "UPS"),
)


def pick(obj: Any, keys: tuple[str, ...]) -> Any:
    """First of the keys that holds a value."""
    if not isinstance(obj, dict):
        return None
    for key in keys:
        value = obj.get(key)
        if value is not None and value != "":
            return value
    return None


def text(value: Any) -> str:
    return "" if value is None else str(value).strip()


def to_datetime(value: Any) -> datetime | None:
    """Read a delivery time given as epoch seconds, epoch milliseconds or a date string (UTC unless it says otherwise)."""
    if value is None or value == "" or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        seconds = value if value < 1e11 else value / 1000
        try:
            return datetime.fromtimestamp(seconds, tz=timezone.utc)
        except (OverflowError, OSError, ValueError):
            return None
    raw = str(value).strip()
    if re.fullmatch(r"\d+", raw):
        return to_datetime(int(raw))
    if re.match(r"^\d{4}-\d\d-\d\d \d\d:\d\d", raw):
        raw = raw.replace(" ", "T", 1)
    if raw.endswith(("Z", "z")):
        raw = raw[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def carrier_name(raw: Any) -> str:
    """A short, consistent carrier name ("Amazon Logistics" becomes "Amazon")."""
    value = text(raw)
    for pattern, name in CARRIERS:
        if pattern.search(value):
            return name
    return value or "Package"


@dataclass(frozen=True, slots=True)
class Package:
    """One package waiting in a locker."""

    id: str
    carrier: str
    locker: str
    location: str
    access_code: str
    delivered: datetime | None
    perishable: bool

    @property
    def where(self) -> str:
        """Where to find it: the locker number, else the place Luxer One names."""
        return f"Locker {self.locker}" if self.locker else self.location

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "carrier": self.carrier,
            "locker": self.locker,
            "location": self.location,
            "where": self.where,
            "access_code": self.access_code,
            "delivered": self.delivered.isoformat() if self.delivered else None,
            "perishable": self.perishable,
        }


def parse_package(delivery: dict[str, Any]) -> Package:
    carrier_obj = delivery.get("carrier") if isinstance(delivery.get("carrier"), dict) else None
    locker_obj = delivery.get("locker") if isinstance(delivery.get("locker"), dict) else None
    delivered = to_datetime(
        pick(delivery, ("delivered", "deliveredAt", "deliveredOn", "deliveryDate", "created", "createdAt"))
    )
    locker = text(pick(locker_obj or delivery, ("lockerNumber", "number", "lockerName", "name")))
    location = text(pick(delivery, ("lockerLocation", "location", "locationName")))
    code = text(pick(delivery, ("accessCode", "pickupCode", "code")))
    carrier = carrier_name(
        pick(carrier_obj, ("name", "carrier", "title"))
        if carrier_obj
        else pick(delivery, ("carrier", "carrierName", "courier"))
    )
    raw_id = pick(delivery, ("id", "deliveryId", "delivery_id", "packageId"))
    if raw_id is None:
        seed = f"{code}|{locker}|{location}|{delivered.isoformat() if delivered else ''}|{carrier}"
        raw_id = hashlib.sha1(seed.encode()).hexdigest()[:16]
    perishable = delivery.get("isPerishable") in (True, 1, "1")
    return Package(str(raw_id), carrier, locker, location, code, delivered, perishable)


def parse_packages(deliveries: list[dict[str, Any]]) -> list[Package]:
    """Newest first."""
    floor = datetime.min.replace(tzinfo=timezone.utc)
    return sorted((parse_package(d) for d in deliveries), key=lambda p: p.delivered or floor, reverse=True)


_PICKED_KEYS = ("pickedUp", "pickedup", "pickedUpAt", "pickedupAt", "picked_up")


def is_picked_up(entry: dict[str, Any]) -> bool:
    return any(entry.get(key) for key in _PICKED_KEYS)
