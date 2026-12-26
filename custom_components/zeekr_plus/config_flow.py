"""UI setup. Provider credentials stay with their existing integration."""

import probatio as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector as sel
from PIL import Image

from .appearance import PHOTOS, SLOTS, consume, default_model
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


def dropdown(items):
    return sel.SelectSelector(
        sel.SelectSelectorConfig(
            options=items, translation_key="model", mode=sel.SelectSelectorMode.DROPDOWN
        )
    )


class AppearanceSteps:
    """Shared by the first setup and the per-entry options flow."""

    async def async_step_model(self, user_input=None):
        if user_input is None:
            detected = default_model(self.hass, self.vehicle)
            current = self.previous.get("appearance", {}).get("model", detected)
            return self.async_show_form(
                step_id="model",
                data_schema=vol.Schema(
                    {vol.Required("model", default=current): dropdown([*PHOTOS, "custom"])}
                ),
            )
        model = user_input["model"]
        previous = self.previous.get("appearance", {})
        self.profile = dict(previous) if model == previous.get("model") else {"model": model}
        return await self.async_step_paint()

    async def async_step_paint(self, user_input=None):
        choices = ["local", *PHOTOS.get(self.profile["model"], {})]
        if user_input is None or user_input.get("paint") not in choices:
            return self.async_show_form(
                step_id="paint",
                data_schema=vol.Schema(
                    {
                        vol.Required(
                            "paint", default=self.profile.get("paint", "local")
                        ): sel.SelectSelector(
                            sel.SelectSelectorConfig(
                                options=choices,
                                translation_key="paint",
                                mode=sel.SelectSelectorMode.LIST,
                            )
                        )
                    }
                ),
            )
        self.profile["paint"] = user_input["paint"]
        return await self.async_step_images()

    async def async_step_images(self, user_input=None):
        errors = {}
        if user_input is not None:
            candidate = dict(self.profile)
            for slot in SLOTS:
                if upload := user_input.get(slot):
                    try:
                        candidate[slot] = await self.hass.async_add_executor_job(
                            consume, self.hass, upload
                        )
                    except (
                        OSError,
                        ValueError,
                        KeyError,
                        SyntaxError,
                        Image.DecompressionBombError,
                    ):
                        errors[slot] = "image"
                elif user_input.get("remove_" + slot):
                    candidate.pop(slot, None)
            if not errors:
                self.profile = candidate
                return await self.async_step_features()
        schema = {}
        for slot in SLOTS:
            schema[vol.Optional(slot)] = sel.FileSelector(
                sel.FileSelectorConfig(accept="image/jpeg,image/png,image/webp")
            )
            if self.profile.get(slot):
                schema[vol.Optional("remove_" + slot, default=False)] = bool
        photo = PHOTOS.get(self.profile["model"], {}).get(self.profile["paint"])
        return self.async_show_form(
            step_id="images",
            data_schema=vol.Schema(schema),
            description_placeholders={"preview": f"![Zeekr]({photo})" if photo else ""},
            errors=errors,
        )

    async def async_step_features(self, user_input=None):
        errors = {}
        if user_input is not None:
            ref = identity(self.hass, self.vehicle)
            if not ref:
                return self.async_abort(reason="vehicle_missing")
            issue = validate(self.hass, user_input, ref[0])
            if not issue:
                options = {**self.previous, **user_input, "appearance": self.profile}
                for field in (*METERS, "rate", "off_peak", "mapping"):
                    if field not in user_input:
                        options.pop(field, None)
                if isinstance(self, config_entries.ConfigFlow):
                    self._abort_if_unique_id_configured()
                    return self.async_create_entry(
                        title=self.title, data={"vehicle": self.vehicle}, options=options
                    )
                return self.async_create_entry(title="", data=options)
            errors["base"] = issue
        return self.async_show_form(
            step_id="features",
            data_schema=vol.Schema(
                preferences(self.previous if user_input is None else user_input)
            ),
            errors=errors,
        )


class PlusFlow(AppearanceSteps, config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input is not None:
            self.vehicle = user_input["vehicle"]
            if identity(self.hass, self.vehicle):
                await self.async_set_unique_id(self.vehicle)
                self._abort_if_unique_id_configured()
                self.previous = {}
                self.title = user_input["name"].strip() or "Zeekr Plus"
                return await self.async_step_model()
            errors["base"] = "vehicle"
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required("vehicle"): sel.DeviceSelector(
                        sel.DeviceSelectorConfig(filter=[{"integration": d} for d in SOURCES])
                    ),
                    vol.Required("name", default="Zeekr Plus"): str,
                }
            ),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return PlusOptions()


class PlusOptions(AppearanceSteps, config_entries.OptionsFlowWithReload):
    async def async_step_init(self, user_input=None):
        self.vehicle = self.config_entry.data["vehicle"]
        self.previous = self.config_entry.options
        return await self.async_step_model(user_input)
