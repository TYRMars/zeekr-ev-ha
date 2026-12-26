"""HA sensors and an aggregate for the optional dashboard."""

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .appearance import summary
from .const import DOMAIN

# No delayed monthly snapshots are advertised as continuously accumulating meters.
SPECS = {
    "source": ("mdi:car-connected", None),
    "soc": ("mdi:battery", "%"),
    "range_km": ("mdi:road-variant", "km"),
    "kw": ("mdi:ev-station", "kW"),
    "temperature": ("mdi:thermometer", "°C"),
    "km": ("mdi:map-marker-distance", "km"),
    "trips": ("mdi:counter", None),
    "minutes": ("mdi:timer", "min"),
    "kwh": ("mdi:lightning-bolt", "kWh"),
    "litres": ("mdi:fuel", "L"),
    "ev_pct": ("mdi:car-electric", "%"),
    "charge_kwh": ("mdi:ev-plug-type2", "kWh"),
    "home_kwh": ("mdi:home-lightning-bolt", "kWh"),
    "total_kwh": ("mdi:transmission-tower", "kWh"),
    "valley_pct": ("mdi:weather-night", "%"),
    "charge_cost": ("mdi:cash", "CNY"),
    "home_cost_per_100km": ("mdi:cash-multiple", "CNY/100 km"),
}
MONTHLY = {"km", "trips", "minutes", "kwh", "litres", "ev_pct"}


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities(
        PlusSensor(entry, k)
        for k in SPECS
        if not (
            (k in MONTHLY and not entry.options.get("monthly"))
            or (k == "home_kwh" and not entry.options.get("house"))
            or (
                k == "total_kwh"
                and not (entry.options.get("house") and entry.options.get("charger"))
            )
            or (k == "charge_kwh" and not entry.options.get("charger"))
            or (k == "valley_pct" and not entry.options.get("valley"))
            or (k in ("charge_cost", "home_cost_per_100km") and "rate" not in entry.options)
            or (k == "home_cost_per_100km" and not entry.options.get("monthly"))
        )
    )


class PlusSensor(CoordinatorEntity, SensorEntity):
    _attr_has_entity_name = True

    def __init__(self, entry, key):
        super().__init__(entry.runtime_data)
        self.key = key
        profile = entry.options.get("appearance")
        self.appearance = summary(profile) if key == "source" and profile else None
        self.entry_id = entry.entry_id
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_translation_key = key
        self._attr_icon, self._attr_native_unit_of_measurement = SPECS[key]
        if key in ("soc", "kw", "temperature"):
            self._attr_state_class = SensorStateClass.MEASUREMENT
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=entry.title,
            manufacturer="Zeekr Plus",
            model="Dashboard",
        )

    @property
    def native_value(self):
        data = self.coordinator.data
        if self.key in MONTHLY:
            if data["report_status"] != "ok":
                return None
            return data["history"].get(data["period"], {}).get(self.key)
        return data.get(self.key)

    @property
    def extra_state_attributes(self):
        if self.key == "source":
            return {
                "zeekr_plus": True,
                "plus_entry": self.entry_id,
                **({"appearance": self.appearance} if self.appearance else {}),
                **self.coordinator.data,
            }
        return None
