"""Luxer One package lockers for Home Assistant.

Each Luxer One account is its own entry, so a household can add several. One more
optional entry sends the combined list to a TRMNL e-ink display.
"""

from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.typing import ConfigType

from .const import CARD_FILE, CARD_URL, CONF_TYPE, DOMAIN, SIGNAL_UPDATE, TYPE_TRMNL, VERSION
from .coordinator import LuxerOneCoordinator
from .trmnl import TrmnlPusher

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

ACCOUNT_PLATFORMS = [Platform.SENSOR, Platform.EVENT]
TRMNL_PLATFORMS = [Platform.SENSOR]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the packages card so dashboards can use it without extra setup."""
    hass.data.setdefault(DOMAIN, {})
    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(Path(__file__).parent / CARD_FILE), cache_headers=False)]
    )
    add_extra_js_url(hass, f"{CARD_URL}?v={VERSION}")
    return True


@callback
def account_coordinators(hass: HomeAssistant) -> list[LuxerOneCoordinator]:
    """Every loaded account, in the order the accounts were added."""
    return [
        entry.runtime_data
        for entry in hass.config_entries.async_entries(DOMAIN)
        if entry.data.get(CONF_TYPE) != TYPE_TRMNL and isinstance(getattr(entry, "runtime_data", None), LuxerOneCoordinator)
    ]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if entry.data.get(CONF_TYPE) == TYPE_TRMNL:
        pusher = TrmnlPusher(hass, entry)
        entry.runtime_data = pusher
        await pusher.async_start()
        entry.async_on_unload(pusher.async_stop)
        entry.async_on_unload(entry.add_update_listener(_async_reload))
        await hass.config_entries.async_forward_entry_setups(entry, TRMNL_PLATFORMS)
        return True

    coordinator = LuxerOneCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator

    @callback
    def _changed() -> None:
        async_dispatcher_send(hass, SIGNAL_UPDATE)

    entry.async_on_unload(coordinator.async_add_listener(_changed))
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    await hass.config_entries.async_forward_entry_setups(entry, ACCOUNT_PLATFORMS)
    _changed()
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    is_trmnl = entry.data.get(CONF_TYPE) == TYPE_TRMNL
    unloaded = await hass.config_entries.async_unload_platforms(entry, TRMNL_PLATFORMS if is_trmnl else ACCOUNT_PLATFORMS)
    if unloaded and not is_trmnl:
        entry.runtime_data = None
        async_dispatcher_send(hass, SIGNAL_UPDATE)
    return unloaded


async def _async_reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)
