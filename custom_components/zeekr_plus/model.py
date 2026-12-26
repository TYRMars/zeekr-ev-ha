"""Pure, offline data transformations. Never keep raw provider responses."""

from __future__ import annotations

import json
import math
import re
from datetime import date

# Only use fields that declare their units, or explicit user overrides.
FIELDS = {
    "km": ("distanceKm", "totalDistanceKm", "mileageKm", "drivingDistanceKm"),
    "trips": ("tripCount", "journeyCount", "driveCount", "totalTrips"),
    "minutes": ("durationMinutes", "drivingMinutes", "durationMin", "totalMinutes"),
    "kwh": ("energyKwh", "energyKWh", "electricityKWh", "totalEnergyKWh"),
    "litres": ("fuelLiters", "fuelLitres", "fuelConsumptionL"),
    "ev_km": ("evDistanceKm", "pureElectricMileageKm"),
}
PERIOD = re.compile(r"\d{4}-(?:0[1-9]|1[0-2])")


def number(value, limit=1e9):
    if isinstance(value, bool) or not isinstance(value, (str, float, int)):
        return None
    try:
        result = float(value)
    except ValueError, OverflowError:
        return None
    return result if math.isfinite(result) and 0 <= result <= limit else None


def periods(day: date):
    current = day.replace(day=1)
    return current.isoformat()[:7], date.fromordinal(current.toordinal() - 1).isoformat()[:7]


def mapping(raw):
    """Override syntax is {"km":["summary.meters",0.001]}, relative to data."""
    obj = json.loads(raw or "{}")
    if not isinstance(obj, dict) or not obj.keys() <= FIELDS.keys():
        raise ValueError("invalid mapping keys")
    for spec in obj.values():
        if (
            not isinstance(spec, list)
            or len(spec) != 2
            or not isinstance(spec[0], str)
            or len(spec[0]) > 120
            or not re.fullmatch(r"[A-Za-z_]\w*(?:\.[A-Za-z_]\w*){0,6}", spec[0])
            or not number(spec[1], 1000000)
        ):
            raise ValueError("invalid field mapping")
    return obj


def dig(obj, path):
    for key in path.split("."):
        if not isinstance(obj, dict):
            return None
        obj = obj.get(key)
    return obj


def monthly(response, month, overrides):
    """Extract a single month. Refuse ambiguous, invalid or mismatched records."""
    if not PERIOD.fullmatch(month) or not isinstance(response, dict):
        return {}
    data = response.get("data")
    if not isinstance(data, dict):
        return {}
    result = {}
    for key in ("", "summary.", "statistics.", "monthlyStatistics.", "data."):
        for field in ("yearMonth", "statMonth"):
            value = dig(data, key + field)
            if value is not None and str(value).replace("-", "") != month.replace("-", ""):
                return {}
    for name, aliases in FIELDS.items():
        if name in overrides:
            path, multiplier = overrides[name]
            raw = number(dig(data, path))
            val = None if raw is None else number(raw * float(multiplier))
        else:
            values = {
                v
                for prefix in (
                    "",
                    "summary.",
                    "statistics.",
                    "monthlyStatistics.",
                    "data.",
                )
                for alias in aliases
                if (v := number(dig(data, prefix + alias))) is not None
            }
            val = values.pop() if len(values) == 1 else None
        if val is None or (name == "trips" and not val.is_integer()):
            continue
        result[name] = round(val, 3)
    if "ev_km" in result and result.get("km") and result["ev_km"] <= result["km"]:
        result["ev_pct"] = round(100 * result["ev_km"] / result["km"], 1)
    return result


def meter_metrics(month, house, charger, valley, rate, off_peak, km):
    """Inputs are (current-month kWh, optional source date) tuples."""

    def valid(pair):
        value, stamp = pair
        if stamp and str(stamp)[:7] != month:
            return None
        return number(value)

    home, charge, low = (valid(x) for x in (house, charger, valley))
    result = {"home_kwh": home, "charge_kwh": charge}
    if (
        home is not None
        and charge is not None
        and not (house[1] and charger[1] and house[1] != charger[1])
    ):
        result["total_kwh"] = round(home + charge, 3)
    if charge is None:
        return result
    if low is not None and (
        low > charge or (valley[1] and charger[1] and valley[1] != charger[1])
    ):
        low = None
    if low is not None and charge:
        result["valley_pct"] = round(low / charge * 100, 1)
    standard = number(rate, 100)
    if standard is None:
        return result
    if off_peak is None:
        cost = charge * standard
    elif low is not None and number(off_peak, 100) is not None:
        cost = (charge - low) * standard + low * float(off_peak)
    else:
        return result
    result["charge_cost"] = round(cost, 2)
    if number(km):
        result["home_cost_per_100km"] = round(cost / float(km) * 100, 2)
    return result
