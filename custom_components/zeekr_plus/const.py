"""Local integration identifiers."""

DOMAIN = "zeekr_plus"
SOURCES = ("zeekr", "zeekr_ev")
METERS = ("house", "charger", "valley")
# Values are registry unique-id suffixes, independent of user-facing entity names.
SIGNALS = {
    "soc": ("battery", "battery_level"),
    "range_km": ("distance_to_empty", "range"),
    "odometer": ("odometer",),
    "temperature": ("interior_temperature", "inside_temperature"),
    "charging": ("charging",),
    "plugged": ("plugged_in",),
    "kw": ("charge_power",),
    "volts": ("charge_voltage",),
    "amps": ("charge_current",),
    "minutes_left": ("remaining_charge_time",),
    "reported": ("report_time",),
}
