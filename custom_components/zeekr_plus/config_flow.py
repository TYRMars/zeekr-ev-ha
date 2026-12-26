"""UI setup. Provider credentials stay with their existing integration."""

import probatio as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector as sel

from .const import DOMAIN, METERS, SOURCES
from .model import mapping, number
from .source import identity


def preferences(current):
    schema = {}
    for field in METERS:
        schema[vol.Optional(field, description={"suggested_value": current.get(field)})] = (
            sel.EntitySelector(sel.EntitySelectorConfig(domain="sensor"))
        )
    for field in ("rate", "off_peak"):
        schema[vol.Optional(field, description={"suggested_value": current.get(field)})] = (
            sel.NumberSelector(
                sel.NumberSelectorConfig(
                    min=0, max=100, step="any", mode=sel.NumberSelectorMode.BOX
                )
            )
        )
    for field in ("monthly", "video"):
        schema[vol.Required(field, default=current.get(field, False))] = bool
    schema[
        vol.Optional("mapping", description={"suggested_value": current.get("mapping", "{}")})
    ] = str
    return schema


def validate(hass, data, domain):
    if domain != "zeekr" and (data["monthly"] or data["video"]):
        return "provider"
    meters = [data[k] for k in METERS if data.get(k)]
    if len(set(meters)) != len(meters):
        return "duplicate"
    for eid in meters:
        s = hass.states.get(eid)
        if not s or s.attributes.get("unit_of_measurement") != "kWh":
            return "meter"
    if any(field in data and number(data[field], 100) is None for field in ("rate", "off_peak")):
        return "tariff"
    if ("rate" in data or data.get("valley")) and not data.get("charger"):
        return "tariff"
    if "off_peak" in data and ("rate" not in data or not data.get("valley")):
        return "tariff"
    try:
        mapping(data.get("mapping"))
    except ValueError, TypeError:
        return "mapping"
    return None


class PlusFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input is not None:
            device_id = user_input["vehicle"]
            ref = identity(self.hass, device_id)
            if ref:
                await self.async_set_unique_id(device_id)
                self._abort_if_unique_id_configured()
                issue = validate(self.hass, user_input, ref[0])
                if issue is None:
                    return self.async_create_entry(
                        title=user_input["name"].strip() or "Zeekr Plus",
                        data={"vehicle": device_id},
                        options={
                            k: v for k, v in user_input.items() if k not in ("vehicle", "name")
                        },
                    )
                errors["base"] = issue
            else:
                errors["base"] = "vehicle"
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required("vehicle"): sel.DeviceSelector(
                        sel.DeviceSelectorConfig(filter=[{"integration": d} for d in SOURCES])
                    ),
                    vol.Required("name", default="Zeekr Plus"): str,
                    **preferences(user_input or {}),
                }
            ),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return PlusOptions()


class PlusOptions(config_entries.OptionsFlowWithReload):
    async def async_step_init(self, user_input=None):
        errors = {}
        if user_input is not None:
            ref = identity(self.hass, self.config_entry.data["vehicle"])
            issue = validate(self.hass, user_input, ref[0]) if ref else "vehicle"
            if issue is None:
                return self.async_create_entry(title="", data=user_input)
            errors["base"] = issue
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                preferences(user_input if user_input is not None else self.config_entry.options)
            ),
            errors=errors,
        )
