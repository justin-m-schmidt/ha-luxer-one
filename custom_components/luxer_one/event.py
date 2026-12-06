"""An event entity per account that fires when a package arrives or is picked up."""

from __future__ import annotations

from typing import Any

from homeassistant.components.event import EventEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .coordinator import LuxerOneCoordinator
from .entity import LuxerOneEntity


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    async_add_entities([PackageActivityEvent(entry.runtime_data)])


class PackageActivityEvent(LuxerOneEntity, EventEntity):
    """Package delivered / picked up."""

    _attr_icon = "mdi:package-variant"
    _attr_event_types = ["delivered", "picked_up"]

    def __init__(self, coordinator: LuxerOneCoordinator) -> None:
        super().__init__(coordinator, "package_activity")

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(self.coordinator.async_add_package_listener(self._on_package))

    @callback
    def _on_package(self, kind: str, details: dict[str, Any]) -> None:
        self._trigger_event(kind, {k: v for k, v in details.items() if k != "entry_id"})
        self.async_write_ha_state()

    @callback
    def _handle_coordinator_update(self) -> None:
        """Only availability follows the coordinator; the state changes when a package does."""
        self.async_write_ha_state()
