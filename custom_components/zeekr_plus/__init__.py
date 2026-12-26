"""Zeekr Plus — a companion that never implements vehicle control services."""

from pathlib import Path

import probatio as vol
from homeassistant.components import websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import callback
from homeassistant.helpers.storage import Store

from .appearance import photo_request
from .const import DOMAIN
from .coordinator import VehicleCoordinator
from .source import identity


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
                "/zeekr_plus/zeekr-plus.js",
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
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, ["sensor"])


async def async_remove_entry(hass, entry):
    await Store(hass, 1, f"{DOMAIN}.{entry.entry_id}").async_remove()
