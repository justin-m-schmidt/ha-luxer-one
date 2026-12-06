"""Shared device description for an account's entities."""

from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import LuxerOneCoordinator


class LuxerOneEntity(CoordinatorEntity[LuxerOneCoordinator]):
    """An entity belonging to one Luxer One account."""

    _attr_has_entity_name = True
    _attr_attribution = "Unofficial; not affiliated with Luxer One"

    def __init__(self, coordinator: LuxerOneCoordinator, key: str) -> None:
        super().__init__(coordinator)
        entry = coordinator.config_entry
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_translation_key = key
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=f"Luxer One {coordinator.nickname}",
            manufacturer="Luxer One",
            model="Resident account",
            entry_type=DeviceEntryType.SERVICE,
        )
