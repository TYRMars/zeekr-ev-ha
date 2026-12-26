"""Synthetic inputs only; no VINs, tokens or sample responses from a real account."""

from datetime import date

import pytest

from custom_components.zeekr_plus.model import mapping, meter_metrics, monthly, number, periods

MONTH = "2026-01"


def test_calendar_boundary():
    assert periods(date(2026, 1, 1)) == ("2026-01", "2025-12")
    assert periods(date(2024, 3, 1))[1] == "2024-02"


@pytest.mark.parametrize("item", [True, -1, None, "nan", float("inf"), [], {}, "unknown", 1e20])
def test_unknown_is_not_zero(item):
    assert number(item) is None
    assert number("0") == 0


def test_normalization():
    payload = {
        "data": {
            "summary": {
                "totalDistanceKm": "250",
                "tripCount": 10,
                "fuelLiters": 0,
                "evDistanceKm": 100,
                "vin": "redacted",
            }
        }
    }
    assert monthly(payload, MONTH, {}) == {
        "km": 250,
        "trips": 10,
        "litres": 0,
        "ev_km": 100,
        "ev_pct": 40,
    }
    payload["data"]["yearMonth"] = "2025-12"
    assert not monthly(payload, MONTH, {})


def test_mapped_fields_no_implicit_distance_units():
    data = {"data": {"summary": {"distance": 12500}, "trips": 2, "account": "private"}}
    assert monthly(data, MONTH, {}) == {}
    assert monthly(data, MONTH, mapping('{"km":["summary.distance",0.001]}')) == {"km": 12.5}
    assert not monthly({"data": {"tripCount": 1.1, "distanceKm": 1, "mileageKm": 2}}, MONTH, {})


@pytest.mark.parametrize(
    "bad",
    ["null", '{"vin":["info",1]}', '{"km":["bad path",1]}', '{"km":["x",0]}', '{"km":"drive"}'],
)
def test_invalid_overrides(bad):
    with pytest.raises(ValueError):
        mapping(bad)


def test_costs():
    h, c, v = (200, None), (100, None), (70, None)
    r = meter_metrics(MONTH, h, c, v, 0.6, 0.3, 500)
    assert r == dict(
        home_kwh=200,
        charge_kwh=100,
        total_kwh=300,
        valley_pct=70,
        charge_cost=39,
        home_cost_per_100km=7.8,
    )
    assert meter_metrics(MONTH, h, c, v, 0.5, None, 0)["charge_cost"] == 50
    assert "home_cost_per_100km" not in meter_metrics(MONTH, h, c, v, 0.5, None, 0)
    assert "charge_cost" not in meter_metrics(MONTH, h, c, (110, None), 0.6, 0.3, 500)
    assert "charge_cost" not in meter_metrics(MONTH, h, c, (None, None), 0.6, 0.3, 500)
    assert "charge_cost" not in meter_metrics(MONTH, h, (100, "2025-12-31"), v, 0.6, None, 500)
    assert "total_kwh" not in meter_metrics(
        MONTH, (50, "2026-01-01"), (100, "2026-01-02"), v, 0.5, None, 100
    )
