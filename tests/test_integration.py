"""Exercise a temporary Home Assistant core with simulated registry sources."""

from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from homeassistant import bootstrap, config_entries, loader
from homeassistant.core import HomeAssistant, SupportsResponse
from homeassistant.exceptions import Unauthorized
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from custom_components.zeekr_plus import video_target
from custom_components.zeekr_plus.config_flow import PlusFlow, preferences, validate
from custom_components.zeekr_plus.coordinator import VehicleCoordinator
from custom_components.zeekr_plus.sensor import PlusSensor
from custom_components.zeekr_plus.source import snapshot


def new_entry(domain, uid, **kwargs):
    return config_entries.ConfigEntry(
        domain=domain,
        source="user",
        version=1,
        minor_version=1,
        title="Sandbox",
        unique_id=uid,
        discovery_keys={},
        data=kwargs.get("data", {}),
        options=kwargs.get("options", {}),
        subentries_data=None,
        state=config_entries.ConfigEntryState.SETUP_IN_PROGRESS,
    )


@pytest.fixture
async def sandbox(tmp_path):
    hass = HomeAssistant(str(tmp_path))
    hass.config.skip_pip = True
    loader.async_setup(hass)
    hass.config_entries = config_entries.ConfigEntries(hass, {})
    assert await bootstrap.async_load_base_functionality(hass)
    try:
        yield hass
    finally:
        await hass.async_stop(force=True)


async def test_guard():
    with pytest.raises(Unauthorized):
        video_target(None, SimpleNamespace(user=SimpleNamespace(is_admin=False)), {})
    connection = Mock()
    connection.user.is_admin = True
    hass = Mock()
    hass.config_entries.async_get_entry.return_value = None
    video_target(hass, connection, {"id": 1, "entry_id": "missing"})
    connection.send_error.assert_called_once()
    connection.send_result.assert_not_called()


async def test_form():
    flow = PlusFlow()
    data = await flow.async_step_user()
    import probatio as vol

    assert data["data_schema"]({"vehicle": "a" * 32})["name"] == "Zeekr Plus"
    defaults = vol.Schema(preferences({}))({})
    assert defaults["video"] is defaults["monthly"] is False
    assert validate(None, dict(monthly=True, video=False), "zeekr_ev") == "provider"
    assert (
        validate(
            None, dict(monthly=False, video=False, house="sensor.x", charger="sensor.x"), "zeekr"
        )
        == "duplicate"
    )


async def test_snapshot(sandbox):
    hass = sandbox
    device = dr.async_get(hass)
    reg = er.async_get(hass)
    provider = new_entry("zeekr", "demo_uid")
    lookup = hass.config_entries._entries
    lookup[provider.entry_id] = provider
    car = device.async_get_or_create(
        config_entry_id=provider.entry_id, identifiers={("zeekr", "SIMULATED")}
    )
    for key, val, unit in [
        ("battery", "64", "%"),
        ("distance_to_empty", "100", "mi"),
        ("charge_power", "5000", "W"),
    ]:
        item = reg.async_get_or_create(
            "sensor", "zeekr", "SIMULATED_" + key, device_id=car.id, config_entry=provider
        )
        hass.states.async_set(item.entity_id, val, {"unit_of_measurement": unit})
    state = snapshot(hass, car.id, "zeekr", "SIMULATED")
    assert state["soc"] == 64 and state["range_km"] == pytest.approx(160.934)
    assert "kw" not in state
    hass.states.async_set("sensor.charger", "42", {"unit_of_measurement": "kWh"})
    calls = []

    async def stats(call):
        calls.append(call.data["year_month"])
        return {"data": {"tripCount": 7, "distanceKm": 600, "other": "private"}}

    hass.services.async_register(
        "zeekr", "get_monthly_statistics", stats, supports_response=SupportsResponse.ONLY
    )
    e = new_entry(
        "zeekr_plus",
        car.id,
        data={"vehicle": car.id},
        options={"charger": "sensor.charger", "rate": 0.5},
    )
    e.runtime_data = VehicleCoordinator(hass, e)
    await e.runtime_data.async_refresh()
    assert not calls and e.runtime_data.data["charge_cost"] == 21
    report = new_entry(
        "zeekr_plus",
        car.id,
        data={"vehicle": car.id},
        options={"monthly": True, "charger": "sensor.charger", "rate": 0.5},
    )
    c = VehicleCoordinator(hass, report)
    report.runtime_data = c
    await c.async_config_entry_first_refresh()
    await c.async_refresh()
    assert len(calls) == 2 and calls[0] == dt_util.now().strftime("%Y-%m")
    assert c.data["home_cost_per_100km"] == 3.5
    assert "private" not in repr(c.data) and "SIMULATED" not in repr(c.data)
    assert PlusSensor(report, "km").native_value == 600
    assert PlusSensor(report, "source").extra_state_attributes["zeekr_plus"]
    cache = VehicleCoordinator(hass, report)
    await cache._async_setup()
    assert cache.archive == c.archive


def test_translations():
    import json
    from pathlib import Path

    from custom_components.zeekr_plus.sensor import SPECS

    root = Path(__file__).parents[1] / "custom_components/zeekr_plus"
    for locale in ("zh-Hans", "en"):
        strings = json.loads((root / "translations" / (locale + ".json")).read_text())
        assert set(strings["entity"]["sensor"]) == set(SPECS)
        for step in ("model", "paint", "images", "features"):
            assert strings["options"]["step"][step] == strings["config"]["step"][step]
        assert set(strings["selector"]["paint"]["options"]) == {"black", "white", "local"}


async def test_video_target(sandbox):
    provider = new_entry("zeekr", "sandbox")
    sandbox.config_entries._entries[provider.entry_id] = provider
    car = dr.async_get(sandbox).async_get_or_create(
        config_entry_id=provider.entry_id, identifiers={("zeekr", "SIMULATED")}
    )
    entry = SimpleNamespace(
        domain="zeekr_plus",
        state=config_entries.ConfigEntryState.LOADED,
        options={"video": False},
        data={"vehicle": car.id},
    )
    conn = Mock()
    conn.user.is_admin = True
    msg = {"id": 12, "entry_id": "plus"}
    from unittest.mock import patch

    original = sandbox.config_entries.async_get_entry
    with patch.object(
        config_entries.ConfigEntries,
        "async_get_entry",
        lambda self, key: entry if key == "plus" else original(key),
    ):
        video_target(sandbox, conn, msg)
        conn.send_result.assert_not_called()
        entry.options["video"] = True
        video_target(sandbox, conn, msg)
        conn.send_result.assert_called_once_with(12, {"vin": "SIMULATED"})


async def test_install_and_remove(sandbox, tmp_path):
    """Load the integration via the actual HA loader without a listening socket."""
    from pathlib import Path
    from unittest.mock import AsyncMock, patch

    from homeassistant import setup
    from homeassistant.components import frontend, http

    hass = sandbox
    (tmp_path / "custom_components").symlink_to(Path(__file__).parents[1] / "custom_components")
    provider = new_entry("zeekr", "test")
    hass.config_entries._entries[provider.entry_id] = provider
    car = dr.async_get(hass).async_get_or_create(
        config_entry_id=provider.entry_id, identifiers={("zeekr", "MOCKCAR")}, model="Zeekr 8X"
    )
    with patch.object(http, "async_setup", AsyncMock(return_value=True)):
        modules = frontend.UrlManager(Mock(), ["/other.js"])
        hass.data[frontend.DATA_EXTRA_MODULE_URL] = modules
        hass.http = Mock()
        hass.http.async_register_static_paths = AsyncMock()
        assert await setup.async_setup_component(hass, "zeekr_plus", {})
        result = await hass.config_entries.flow.async_init(
            "zeekr_plus",
            context={"source": "user"},
            data={"name": "Demo", "vehicle": car.id},
        )
        assert result["step_id"] == "model"
        assert result["data_schema"]({})["model"] == "8X"
        from homeassistant.components.file_upload import FileUploadData
        from PIL import Image

        from custom_components.zeekr_plus.appearance import photo_request

        uid = "a" * 32
        files = FileUploadData(tmp_path / "uploads", {uid: "roof.png"})
        hass.data["file_upload"] = files
        files.file_dir(uid).mkdir(parents=True)
        Image.new("RGB", (40, 80), "white").save(files.file_path(uid))
        for step, values in [
            ("model", {"model": "8X"}),
            ("paint", {"paint": "white"}),
            ("images", {"top_image": uid}),
            ("features", {"monthly": False, "video": False}),
        ]:
            assert result["step_id"] == step
            if step == "images":
                assert "https://" in result["description_placeholders"]["preview"]
            result = await hass.config_entries.flow.async_configure(result["flow_id"], values)
        entry = result["result"]
        profile = entry.options["appearance"]
        assert profile["model"] == "8X" and profile["paint"] == "white"
        assert profile["top_image"].startswith("data:image/webp;base64,")
        assert uid not in files.files
        await hass.async_block_till_done()
        assert entry.state == config_entries.ConfigEntryState.LOADED
        version = (await loader.async_get_integration(hass, "zeekr_plus")).version
        urls = {"/other.js", f"/zeekr_plus/zeekr-plus.js?v={version}"}
        assert modules.urls == urls
        assert (
            len([s for s in hass.states.async_all("sensor") if s.attributes.get("zeekr_plus")])
            == 1
        )
        state = next(s for s in hass.states.async_all("sensor") if s.attributes.get("zeekr_plus"))
        assert state.attributes["appearance"]["model"] == "8X"
        assert "top_image" not in state.attributes["appearance"]
        conn = Mock()
        conn.user.is_admin = False
        conn.user.permissions.check_entity.return_value = True
        photo_request(hass, conn, {"id": 4, "entity_id": state.entity_id})
        conn.send_result.assert_called_once_with(4, {"top_image": profile["top_image"]})
        opts = hass.config_entries.options
        edit = await opts.async_init(entry.entry_id)
        assert edit["step_id"] == "model"
        for step, values in [
            ("model", {"model": "007"}),
            ("paint", {"paint": "local"}),
            ("images", {}),
            ("features", {"monthly": False, "video": False}),
        ]:
            assert edit["step_id"] == step
            if step == "paint":
                assert (
                    "white"
                    not in next(iter(edit["data_schema"].schema.values())).config["options"]
                )
            edit = await opts.async_configure(edit["flow_id"], values)
        await hass.async_block_till_done()
        assert entry.options["appearance"] == {"model": "007", "paint": "local"}
        assert modules.urls == urls
        assert entry.data["vehicle"] == car.id
        await hass.config_entries.async_remove(entry.entry_id)
        await hass.async_block_till_done()
        assert modules.urls == {"/other.js"}
        assert not any(s.attributes.get("zeekr_plus") for s in hass.states.async_all("sensor"))


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("极氪8X", "8X"),
        ("Zeekr 007GT", "007 GT"),
        ("ZEEKR001", "001"),
        ("009 光辉", "custom"),
        ("001 FR", "custom"),
        ("EXAMPLE0007000", "custom"),
        ("Unknown", "custom"),
    ],
)
def test_identify(name, expected):
    from custom_components.zeekr_plus.appearance import detect_model

    assert detect_model(SimpleNamespace(model=name)) == expected


def test_photo_safety(tmp_path):
    from base64 import b64decode

    from PIL import Image

    from custom_components.zeekr_plus.appearance import convert_photo, summary

    path = tmp_path / "sample"
    Image.new("RGB", (1600, 200), "white").save(path, "JPEG", comment=b"mock-location")
    encoded = convert_photo(path)
    raw = b64decode(encoded.split(",")[1])
    assert raw.startswith(b"RIFF") and b"mock-location" not in raw
    obj = summary({"model": "X", "paint": "local", "vehicle_image": encoded})
    assert set(obj) == {"model", "paint", "revision"}
    path.write_text("<svg/>")
    with pytest.raises(OSError):
        convert_photo(path)
    path.write_bytes(bytes(8 * 1024 * 1024 + 1))
    with pytest.raises(ValueError):
        convert_photo(path)


async def test_no_photo_without_permission(sandbox):
    from custom_components.zeekr_plus.appearance import photo_request

    conn = Mock()
    conn.user.is_admin = False
    conn.user.permissions.check_entity.return_value = False
    photo_request(sandbox, conn, {"id": 3, "entity_id": "sensor.mock"})
    conn.send_result.assert_not_called()
    conn.send_error.assert_called_once()


async def test_frontend_registration_shared_by_vehicles(sandbox):
    """The final unload removes only this integration's versioned module."""
    from unittest.mock import AsyncMock, patch

    from homeassistant.components import frontend

    from custom_components.zeekr_plus import _register_card

    first, second = Mock(entry_id="one"), Mock(entry_id="two")
    await _register_card(sandbox, first)
    first.async_on_unload.assert_not_called()
    changed = Mock()
    manager = frontend.UrlManager(changed, ["/other.js"])
    sandbox.data[frontend.DATA_EXTRA_MODULE_URL] = manager
    with patch(
        "custom_components.zeekr_plus.async_get_integration",
        AsyncMock(return_value=SimpleNamespace(version="1.2.3")),
    ):
        await _register_card(sandbox, first)
        await _register_card(sandbox, second)
    url = "/zeekr_plus/zeekr-plus.js?v=1.2.3"
    changed.assert_called_once_with("added", url)
    first.async_on_unload.call_args.args[0]()
    assert manager.urls == {url, "/other.js"}
    second.async_on_unload.call_args.args[0]()
    assert manager.urls == {"/other.js"}
    changed.assert_called_with("removed", url)
