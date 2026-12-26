"""Zeekr Plus — a companion that never implements vehicle control services."""

from pathlib import Path

import probatio as vol
from homeassistant.components import frontend, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import callback
from homeassistant.helpers.storage import Store
from homeassistant.loader import async_get_integration

from .appearance import photo_request
from .const import DOMAIN
from .coordinator import VehicleCoordinator
from .source import identity

CARD_PATH = "/zeekr_plus/zeekr-plus.js"


async def _register_card(hass, entry):
    """Share one versioned frontend module without editing user dashboard resources."""
    if frontend.DATA_EXTRA_MODULE_URL not in hass.data:
        return
    integration = await async_get_integration(hass, DOMAIN)
    url = f"{CARD_PATH}?v={integration.version}"
    owners = hass.data.setdefault(DOMAIN, set())
    if not owners:
        frontend.add_extra_js_url(hass, url)
    owners.add(entry.entry_id)

    @callback
    def release():
        owners.discard(entry.entry_id)
        if not owners:
            frontend.remove_extra_js_url(hass, url)
            hass.data.pop(DOMAIN, None)

    entry.async_on_unload(release)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "zeekr_plus/video_target",
        vol.Required("entry_id"): str,
    }
)
@websocket_api.require_admin
@callback
def video_target(hass, connection, msg):
    """Resolve only an explicitly enabled vehicle. No RTC or vehicle calls here."""
    entry = hass.config_entries.async_get_entry(msg["entry_id"])
    if (
        entry
        and entry.domain == DOMAIN
        and entry.state is ConfigEntryState.LOADED
        and entry.options.get("video") is True
    ):
        ref = identity(hass, entry.data["vehicle"])
        if ref and ref[0] == "zeekr":
            connection.send_result(msg["id"], {"vin": ref[1]})
            return
    connection.send_error(msg["id"], "not_enabled", "Video is disabled for this entry")


async def async_setup(hass, config):
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(
                CARD_PATH,
                str(Path(__file__).parent / "www" / "zeekr-plus.js"),
                False,
            )
        ]
    )
    websocket_api.async_register_command(hass, video_target)
    websocket_api.async_register_command(hass, photo_request)
    return True


async def async_setup_entry(hass, entry):
    coordinator = VehicleCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, ["sensor"])
    await _register_card(hass, entry)
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, ["sensor"])


async def async_remove_entry(hass, entry):
    await Store(hass, 1, f"{DOMAIN}.{entry.entry_id}").async_remove()
