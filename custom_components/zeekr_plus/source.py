"""Public HA registries and read-only integration interfaces."""

from __future__ import annotations

from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .const import SIGNALS, SOURCES
from .model import number


def identity(hass, device_id):
    device = dr.async_get(hass).async_get(device_id)
    if device is None:
        return None
    ids = [(domain, vin) for domain, vin in device.identifiers if domain in SOURCES]
    if len(ids) != 1:
        return None
    domain, vin = ids[0]
    entry = hass.config_entries.async_get_entry(device.config_entry_id)
    if not entry or entry.domain != domain:
        return None
    return domain, vin, entry.unique_id


def state(hass, eid):
    raw = hass.states.get(eid) if eid else None
    if not raw or raw.state in (STATE_UNKNOWN, STATE_UNAVAILABLE):
        return None
    return raw


def meter(hass, eid):
    obj = state(hass, eid)
    if not obj or obj.attributes.get("unit_of_measurement") != "kWh":
        return None, None
    stamp = obj.attributes.get("latest_date")
    return number(obj.state), str(stamp)[:10] if stamp else None


def snapshot(hass, device_id, domain, vin):
    items = er.async_entries_for_device(er.async_get(hass), device_id)
    lookup = {
        e.unique_id: e.entity_id
        for e in items
        if e.platform == domain and e.domain in ("sensor", "binary_sensor")
    }
    result = {}
    for key, aliases in SIGNALS.items():
        for alias in aliases:
            obj = state(hass, lookup.get(f"{vin}_{alias}"))
            if obj is None:
                continue
            if key in ("charging", "plugged"):
                result[key] = {"on": True, "off": False}.get(obj.state)
            elif key == "reported":
                result[key] = obj.state
            else:
                raw = obj.state
                unit = obj.attributes.get("unit_of_measurement")
                if key == "temperature":
                    try:
                        t = float(raw)
                    except ValueError:
                        continue
                    if unit == "°F":
                        t = (t - 32) / 1.8
                    elif unit != "°C":
                        continue
                    if -60 <= t <= 100:
                        result[key] = round(t, 1)
                    continue
                value = number(raw, 100 if key == "soc" else 1e9)
                if value is None:
                    continue
                if key in ("range_km", "odometer"):
                    if unit == "mi":
                        value *= 1.609344
                    elif unit != "km":
                        continue
                if key == "kw":
                    if unit == "W":
                        value /= 1000
                    elif unit != "kW":
                        continue
                result[key] = round(value, 3)
            break
    # Idle vehicles may keep reporting the last nonzero power seen while charging.
    if result.get("charging") is not True or result.get("plugged") is False:
        for k in ("kw", "amps", "volts", "minutes_left"):
            result.pop(k, None)
    return result
