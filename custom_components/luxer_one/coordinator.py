"""Polls one Luxer One account and reports packages that arrive or get picked up."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_EMAIL, CONF_TOKEN
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from .api import LuxerAuthError, LuxerError, LuxerOneClient
from .const import (
    CONF_NICKNAME,
    DOMAIN,
    EVENT_DELIVERED,
    EVENT_PICKED_UP,
    HISTORY_MAX_AGE,
    HISTORY_PAGE,
    SCAN_INTERVAL,
)
from .models import Package, is_picked_up, parse_packages

_LOGGER = logging.getLogger(__name__)

STORE_VERSION = 1
PAGING_STYLES: tuple[Callable[[int], str], ...] = (
    lambda n: f"?page={n}",
    lambda n: f"?offset={(n - 1) * HISTORY_PAGE}",
    lambda n: f"?skip={(n - 1) * HISTORY_PAGE}",
    lambda n: f"?start={(n - 1) * HISTORY_PAGE}",
)


def default_nickname(email: str) -> str:
    """"alex.smith@example.com" becomes "Alex"."""
    local = email.split("@")[0]
    for sep in "._+-":
        local = local.split(sep)[0]
    return (local[:1].upper() + local[1:]) if local else "Luxer One"


@dataclass(slots=True)
class AccountData:
    """What one refresh found."""

    packages: list[Package] = field(default_factory=list)
    picked_up: int | None = None
    picked_up_more: bool = False


class LuxerOneCoordinator(DataUpdateCoordinator[AccountData]):
    """One Luxer One account."""

    config_entry: ConfigEntry

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        super().__init__(hass, _LOGGER, config_entry=entry, name=f"{DOMAIN} {entry.title}", update_interval=SCAN_INTERVAL)
        self.client = LuxerOneClient(async_get_clientsession(hass), entry.data[CONF_TOKEN])
        self.email: str = entry.data[CONF_EMAIL]
        self.auth_failed = False
        self._store: Store[dict[str, Any]] = Store(hass, STORE_VERSION, f"{DOMAIN}.{entry.entry_id}")
        self._saved: dict[str, Any] | None = None
        self._package_listeners: list[Callable[[str, dict[str, Any]], None]] = []

    @property
    def nickname(self) -> str:
        entry = self.config_entry
        name = entry.options.get(CONF_NICKNAME) or entry.data.get(CONF_NICKNAME)
        return str(name).strip()[:14] if name and str(name).strip() else default_nickname(self.email)

    @callback
    def async_add_package_listener(self, listener: Callable[[str, dict[str, Any]], None]) -> Callable[[], None]:
        """Call listener("delivered" | "picked_up", details) for each package change."""
        self._package_listeners.append(listener)
        return lambda: self._package_listeners.remove(listener)

    async def _async_update_data(self) -> AccountData:
        if self._saved is None:
            self._saved = await self._store.async_load() or {}
        try:
            packages = parse_packages(await self.client.pending())
        except LuxerAuthError as err:
            self.auth_failed = True
            raise ConfigEntryAuthFailed(
                f"Luxer One signed {self.email} out. Request a new code to sign in again."
            ) from err
        except LuxerError as err:
            raise UpdateFailed(str(err)) from err
        self.auth_failed = False

        await self._refresh_history(len(packages))
        hist = self._saved.get("hist") or {}
        data = AccountData(packages, hist.get("n"), bool(hist.get("more")))

        self._report_changes(packages)
        return data

    # ----- arrivals and pickups -----

    def _report_changes(self, packages: list[Package]) -> None:
        assert self._saved is not None
        now_known = {p.id: p.as_dict() for p in packages}
        before = self._saved.get("known")
        self._saved["known"] = now_known
        if before is None:
            # First ever look at this account: what is already waiting is not news.
            self._store.async_delay_save(lambda: self._saved or {}, 1)
            return
        arrived = [p for p in packages if p.id not in before]
        collected = [details for pid, details in before.items() if pid not in now_known]
        if not arrived and not collected:
            return
        self._store.async_delay_save(lambda: self._saved or {}, 1)
        for package in reversed(arrived):
            self._fire("delivered", EVENT_DELIVERED, package.as_dict(), len(packages))
        for details in collected:
            self._fire("picked_up", EVENT_PICKED_UP, details, len(packages))

    def _fire(self, kind: str, event_type: str, details: dict[str, Any], waiting: int) -> None:
        payload = {
            "entry_id": self.config_entry.entry_id,
            "account": self.nickname,
            "waiting": waiting,
            **{("package_id" if key == "id" else key): value for key, value in details.items()},
        }
        self.hass.bus.async_fire(event_type, payload)
        for listener in list(self._package_listeners):
            listener(kind, payload)

    # ----- lifetime count of collected packages -----

    async def _refresh_history(self, waiting: int) -> None:
        """Count packages already collected, from the delivery history.

        The list is long, so it is only read when the number waiting changes, or
        twice a day. The API answers 50 entries at a time and does not say how it
        pages: this asks for a bigger page, then tries the usual paging styles,
        and marks the count as "or more" when none of them works.
        """
        assert self._saved is not None
        hist: dict[str, Any] = self._saved.get("hist") or {}
        now = dt_util.utcnow()
        read_at = dt_util.parse_datetime(hist["at"]) if hist.get("at") else None
        fresh = read_at is not None and now - read_at < HISTORY_MAX_AGE
        if hist and fresh and hist.get("waiting") == waiting:
            return
        try:
            result = await self._count_history(waiting, probe=not hist.get("more"))
        except LuxerAuthError:
            raise
        except LuxerError as err:
            _LOGGER.debug("Delivery history not read: %s", err)
            return
        base = {"at": now.isoformat(), "waiting": waiting}
        if result is None:
            # Not offered: keep what we had and do not ask again on every refresh.
            self._saved["hist"] = {**hist, **base}
        else:
            count, more, top, newer_than = result
            grown = more and hist.get("more") and hist.get("top") and isinstance(hist.get("n"), int)
            self._saved["hist"] = {
                **base,
                "n": hist["n"] + newer_than(hist["top"]) if grown else count,
                "top": top,
                "more": more,
            }
        self._store.async_delay_save(lambda: self._saved or {}, 1)

    async def _count_history(
        self, waiting: int, probe: bool
    ) -> tuple[int, bool, int, Callable[[int], int]] | None:
        first = await self.client.history("?limit=1000&per_page=1000&pageSize=1000")
        if first is None:
            return None
        seen: dict[Any, dict[str, Any]] = {p.get("id", f"0-{i}"): p for i, p in enumerate(first)}
        more = len(first) == HISTORY_PAGE
        if more and probe:
            for style in PAGING_STYLES:
                try:
                    page = await self.client.history(style(2))
                except LuxerAuthError:
                    raise
                except LuxerError:
                    continue
                if not page or not any(p.get("id") is not None and p.get("id") not in seen for p in page):
                    continue
                for number in range(3, 42):
                    size = len(seen)
                    seen.update({p.get("id", f"{number}-{i}"): p for i, p in enumerate(page)})
                    if len(page) < HISTORY_PAGE or len(seen) == size:
                        more = False
                        break
                    try:
                        page = await self.client.history(style(number)) or []
                    except LuxerAuthError:
                        raise
                    except LuxerError:
                        break
                break
        entries = list(seen.values())
        flagged = sum(1 for p in entries if is_picked_up(p))

        # Entries carry a pickup time once collected; if none do, everything not waiting counts.
        def done(entry: dict[str, Any]) -> bool:
            return flagged == 0 or is_picked_up(entry)

        def number(entry: dict[str, Any]) -> int:
            try:
                return int(entry.get("id"))  # type: ignore[arg-type]
            except (TypeError, ValueError):
                return 0

        count = flagged if flagged > 0 else max(0, len(entries) - waiting)
        ids = [number(p) for p in entries if done(p) and number(p)]
        return count, more, max(ids, default=0), lambda top: sum(1 for p in entries if done(p) and number(p) > top)


def waiting_since(packages: list[Package]) -> datetime | None:
    """When the oldest waiting package arrived."""
    times = [p.delivered for p in packages if p.delivered]
    return min(times) if times else None
