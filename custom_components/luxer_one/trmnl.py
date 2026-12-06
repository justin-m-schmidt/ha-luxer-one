"""Sends the combined package list to a TRMNL e-ink display.

TRMNL's "Luxer One (Home Assistant)" plugin is a webhook plugin: it draws whatever
merge variables were last posted to it. This posts them whenever the packages
change, and every 15 minutes so the "40 min ago" labels stay right.
"""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
import json
import logging
from typing import Any
from urllib.parse import quote

import aiohttp

from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    CONF_NICKNAME,
    CONF_TYPE,
    CONF_WEBHOOK_URL,
    DOMAIN,
    PICKUP_PAGE,
    SIGNAL_UPDATE,
    TRMNL_DEBOUNCE_SECONDS,
    TRMNL_HEARTBEAT,
    TRMNL_MAX_PUSHES_PER_HOUR,
    TYPE_TRMNL,
)
from .coordinator import LuxerOneCoordinator, default_nickname
from .models import Package

_LOGGER = logging.getLogger(__name__)

# Monochrome carrier marks from Icons8 (https://icons8.com); unknown carriers get a plain box and their name.
_ICON = "https://img.icons8.com/?id={}&format=png&size=96"
CARRIER_ICONS = {
    "USPS": _ICON.format("izp3V7qsEkP5"),
    "Amazon": _ICON.format("36099"),
    "FedEx": _ICON.format("VYJza0ORlkVJ"),
    "DHL": _ICON.format("GmtCaQWf1gbn"),
    "UPS": _ICON.format("Of9jnoRhst7S"),
}
MAX_ROWS = 8
MAX_QR_ITEMS = 6


@dataclass(slots=True)
class Account:
    """One account as the display should show it."""

    name: str
    packages: list[Package] | None  # None while the account cannot be read
    note: str = ""
    picked_up: int | None = None
    picked_up_more: bool = False


@callback
def collect_accounts(hass: HomeAssistant) -> tuple[list[Account], bool]:
    """Every configured account, and whether all of them have finished starting."""
    accounts: list[Account] = []
    settled = True
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry.data.get(CONF_TYPE) == TYPE_TRMNL or entry.disabled_by:
            continue
        coordinator = getattr(entry, "runtime_data", None)
        if isinstance(coordinator, LuxerOneCoordinator) and entry.state is ConfigEntryState.LOADED:
            if coordinator.auth_failed:
                accounts.append(Account(coordinator.nickname, None, "sign-in needed"))
            elif coordinator.data is None or not coordinator.last_update_success:
                accounts.append(Account(coordinator.nickname, None, "unavailable"))
            else:
                data = coordinator.data
                accounts.append(Account(coordinator.nickname, data.packages, "", data.picked_up, data.picked_up_more))
            continue
        name = entry.options.get(CONF_NICKNAME) or entry.data.get(CONF_NICKNAME) or default_nickname(entry.data.get("email", ""))
        if entry.state is ConfigEntryState.SETUP_ERROR:
            accounts.append(Account(name, None, "sign-in needed"))
        elif entry.state is ConfigEntryState.SETUP_RETRY:
            accounts.append(Account(name, None, "unavailable"))
        else:
            settled = False
    return accounts, settled


def when_label(delivered: datetime | None, now: datetime) -> str:
    """Time since delivery in 15-minute steps on the day, then Yesterday, the weekday, a day count."""
    if delivered is None:
        return ""
    local, local_now = dt_util.as_local(delivered), dt_util.as_local(now)
    age = (now - delivered).total_seconds()
    days = (local_now.date() - local.date()).days
    if age >= 0 and (days <= 0 or age < 6 * 3600):
        quarter = int(age // 900) * 15
        if quarter < 15:
            return "Just now"
        if quarter < 60:
            return f"{quarter} min ago"
        hours, minutes = divmod(quarter, 60)
        if hours < 3 and minutes:
            return f"{hours} hr {minutes} min ago"
        return "1 hour ago" if hours == 1 else f"{hours} hours ago"
    if days <= 0:
        return "Today"
    if days == 1:
        return "Yesterday"
    if days < 7:
        return local.strftime("%A")
    return f"{days} days ago"


def _part(value: str) -> str:
    return quote(str(value or "").replace("~", "-")[:40], safe="-_.!*'()")


def pickup_url(rows: list[tuple[str, Package]], page: str = PICKUP_PAGE) -> str:
    """Link for the on-screen QR code: who~carrier~place~code per package, after the "#"."""
    items = []
    for who, package in rows:
        if not package.access_code:
            continue
        place = f"*{package.locker}" if package.locker and " " not in package.locker else package.where
        carrier = "" if package.carrier == "Package" else package.carrier
        parts = [_part(who), _part(carrier), _part(place), _part(package.access_code)]
        if place.startswith("*"):
            parts[2] = "*" + _part(place[1:])
        items.append("~".join(parts))
        if len(items) == MAX_QR_ITEMS:
            break
    return f"{page}#{';'.join(items)}" if items else ""


def qr_size(url: str) -> int:
    """A longer link needs a denser QR code, so it is drawn a little larger to stay scannable."""
    if not url:
        return 0
    return 92 if len(url) <= 90 else 108 if len(url) <= 150 else 124


def clock(now: datetime) -> str:
    return dt_util.as_local(now).strftime("%I:%M %p").lstrip("0")


def build_payload(accounts: list[Account], now: datetime, empty_since: float = 0) -> dict[str, Any]:
    """The merge variables the TRMNL layouts read."""
    base: dict[str, Any] = {"updated": clock(now), "ts": int(now.timestamp()), "source": "home_assistant"}
    if not accounts:
        return {**base, "state": "setup"}
    loaded = [a for a in accounts if a.packages is not None]
    pending = [a for a in accounts if a.packages is None]
    if not loaded:
        needs_code = any(a.note == "sign-in needed" for a in accounts)
        return {
            **base,
            "state": "auth" if needs_code else "error",
            "names": ", ".join(a.name for a in pending),
            "error": "Home Assistant could not reach Luxer One.",
        }
    multi = len(accounts) > 1
    floor = datetime.min.replace(tzinfo=now.tzinfo)
    rows = sorted(
        ((a.name if multi else "", p) for a in loaded for p in a.packages or []),
        key=lambda row: row[1].delivered or floor,
        reverse=True,
    )
    count = len(rows)
    url = pickup_url(rows)
    packages = []
    for who, p in rows[:MAX_ROWS]:
        icon = CARRIER_ICONS.get(p.carrier, "")
        named = "" if icon or p.carrier == "Package" else p.carrier
        detail = [when_label(p.delivered, now), named if p.where else "", "Perishable" if p.perishable else ""]
        packages.append(
            {
                "carrier": p.carrier,
                "icon": icon,
                "title": p.where or p.carrier,
                "detail": " · ".join(part for part in detail if part),
                "code": p.access_code,
                "who": who,
            }
        )
    known = all(isinstance(a.picked_up, int) for a in loaded) and not pending
    return {
        **base,
        "state": "packages" if count else "empty",
        "count": count,
        "noun": "package" if count == 1 else "packages",
        "multi": multi,
        "people": [
            {"name": a.name, "note": a.note} if a.packages is None else {"name": a.name, "count": len(a.packages)}
            for a in accounts
        ]
        if multi
        else [],
        "pickup_url": url,
        "pickup_qr": qr_size(url),
        "packages": packages,
        "notice": f"{', '.join(a.name for a in pending)}: {pending[0].note}" if pending else "",
        "picked_total": sum(a.picked_up or 0 for a in loaded) if known else 0,
        "picked_more": any(a.picked_up_more for a in loaded),
        "empty_since": int(empty_since) if not count and not pending else 0,
    }


def signature(accounts: list[Account]) -> str:
    """Changes exactly when the screen would show something different (clock and "ago" labels aside)."""
    return json.dumps(
        [
            [a.name, a.note, a.picked_up, None if a.packages is None else [[p.id, p.access_code, p.where] for p in a.packages]]
            for a in accounts
        ]
    )


class TrmnlPusher:
    """Keeps one TRMNL webhook plugin up to date."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.url: str = entry.options.get(CONF_WEBHOOK_URL) or entry.data[CONF_WEBHOOK_URL]
        self.last_push: datetime | None = None
        self.last_error: str | None = None
        self.last_count: int | None = None
        self._store: Store[dict[str, Any]] = Store(hass, 1, f"{DOMAIN}.trmnl.{entry.entry_id}")
        self._empty_since: float = 0
        self._signature: str | None = None
        self._pushes: deque[datetime] = deque()
        self._unsubs: list[CALLBACK_TYPE] = []
        self._debounce: CALLBACK_TYPE | None = None
        self._listeners: list[Callable[[], None]] = []
        self._lock = asyncio.Lock()

    @callback
    def async_add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        self._listeners.append(listener)
        return lambda: self._listeners.remove(listener)

    async def async_start(self) -> None:
        saved = await self._store.async_load() or {}
        self._empty_since = float(saved.get("empty_since") or 0)
        self._unsubs.append(async_dispatcher_connect(self.hass, SIGNAL_UPDATE, self._on_update))
        self._unsubs.append(async_track_time_interval(self.hass, self._heartbeat, TRMNL_HEARTBEAT))
        self._schedule(TRMNL_DEBOUNCE_SECONDS)

    @callback
    def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        if self._debounce:
            self._debounce()
            self._debounce = None

    @callback
    def _on_update(self) -> None:
        accounts, settled = collect_accounts(self.hass)
        if settled and signature(accounts) != self._signature:
            self._schedule(TRMNL_DEBOUNCE_SECONDS)

    @callback
    def _schedule(self, seconds: float) -> None:
        if self._debounce:
            self._debounce()
        self._debounce = async_call_later(self.hass, seconds, self._debounced)

    async def _debounced(self, _now: datetime) -> None:
        self._debounce = None
        await self.async_push()

    async def _heartbeat(self, _now: datetime) -> None:
        await self.async_push()

    async def async_push(self) -> bool:
        """Post the current state. False when it was skipped or refused."""
        async with self._lock:
            accounts, settled = collect_accounts(self.hass)
            if not settled:
                return False  # Home Assistant is still starting the accounts; the next update pushes.
            now = dt_util.utcnow()
            while self._pushes and now - self._pushes[0] > timedelta(hours=1):
                self._pushes.popleft()
            if len(self._pushes) >= TRMNL_MAX_PUSHES_PER_HOUR:
                _LOGGER.debug("TRMNL push skipped to stay inside the hourly webhook limit")
                return False

            waiting = sum(len(a.packages or []) for a in accounts)
            complete = bool(accounts) and all(a.packages is not None for a in accounts)
            if complete:
                since = 0 if waiting else (self._empty_since or now.timestamp())
                if since != self._empty_since:
                    self._empty_since = since
                    self._store.async_delay_save(lambda: {"empty_since": self._empty_since}, 1)
            payload = build_payload(accounts, now, self._empty_since)
            sig = signature(accounts)
            self._pushes.append(now)
            try:
                async with async_get_clientsession(self.hass).post(
                    self.url, json={"merge_variables": payload}, timeout=aiohttp.ClientTimeout(total=20)
                ) as res:
                    if res.status >= 400:
                        raise aiohttp.ClientResponseError(res.request_info, res.history, status=res.status)
            except (aiohttp.ClientError, asyncio.TimeoutError) as err:
                status = getattr(err, "status", None)
                self.last_error = f"TRMNL answered HTTP {status}" if status else f"Could not reach TRMNL ({type(err).__name__})"
                _LOGGER.warning("%s", self.last_error)
                ok = False
            else:
                self.last_error = None
                self.last_push = now
                self.last_count = waiting
                self._signature = sig
                ok = True
            for listener in list(self._listeners):
                listener()
            return ok
