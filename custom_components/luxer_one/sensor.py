"""Package sensors for each account, and the TRMNL display's last update."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import CONF_TYPE, DOMAIN, TYPE_TRMNL
from .coordinator import LuxerOneCoordinator, waiting_since
from .entity import LuxerOneEntity
from .trmnl import TrmnlPusher


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    if entry.data.get(CONF_TYPE) == TYPE_TRMNL:
        async_add_entities([TrmnlLastUpdateSensor(entry.runtime_data, entry)])
        return
    coordinator: LuxerOneCoordinator = entry.runtime_data
    async_add_entities([PackagesSensor(coordinator), PickedUpSensor(coordinator)])


class PackagesSensor(LuxerOneEntity, SensorEntity):
    """How many packages are waiting, with the details of each as an attribute."""

    _attr_icon = "mdi:package-variant-closed"
    _attr_native_unit_of_measurement = "packages"
    _attr_state_class = SensorStateClass.MEASUREMENT
    # Locker codes stay out of the long-term history database.
    _unrecorded_attributes = frozenset({"packages"})

    def __init__(self, coordinator: LuxerOneCoordinator) -> None:
        super().__init__(coordinator, "packages")

    @property
    def native_value(self) -> int:
        return len(self.coordinator.data.packages)

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        packages = self.coordinator.data.packages
        since = waiting_since(packages)
        return {
            "luxer_one": "packages",
            "account": self.coordinator.nickname,
            "waiting_since": since.isoformat() if since else None,
            "packages": [p.as_dict() for p in packages],
        }


class PickedUpSensor(LuxerOneEntity, SensorEntity):
    """Lifetime count of packages collected from the lockers."""

    _attr_icon = "mdi:package-variant-closed-check"
    _attr_native_unit_of_measurement = "packages"
    _attr_state_class = SensorStateClass.TOTAL
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, coordinator: LuxerOneCoordinator) -> None:
        super().__init__(coordinator, "picked_up")

    @property
    def native_value(self) -> int | None:
        return self.coordinator.data.picked_up

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"or_more": self.coordinator.data.picked_up_more}


class TrmnlLastUpdateSensor(SensorEntity):
    """When the TRMNL display last received the package list."""

    _attr_has_entity_name = True
    _attr_translation_key = "trmnl_last_update"
    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_icon = "mdi:monitor-shimmer"
    _attr_should_poll = False

    def __init__(self, pusher: TrmnlPusher, entry: ConfigEntry) -> None:
        self._pusher = pusher
        self._attr_unique_id = f"{entry.entry_id}_last_update"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name="Luxer One TRMNL display",
            manufacturer="TRMNL",
            model="Webhook plugin",
            entry_type=DeviceEntryType.SERVICE,
        )

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(self._pusher.async_add_listener(self.async_write_ha_state))

    @property
    def native_value(self) -> datetime | None:
        return self._pusher.last_push

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"status": self._pusher.last_error or "ok", "packages_sent": self._pusher.last_count}
