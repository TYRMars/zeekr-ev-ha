"""Sample HA-local states; only the opt-in reports action can contact the car cloud."""

from __future__ import annotations

import asyncio
import logging
from datetime import timedelta

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator
from homeassistant.util import dt as dt_util

from .const import DOMAIN, METERS
from .model import mapping, meter_metrics, monthly, periods
from .source import identity, meter, snapshot

_LOGGER = logging.getLogger(__name__)


class VehicleCoordinator(DataUpdateCoordinator):
    def __init__(self, hass, entry):
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=timedelta(seconds=60),
            always_update=False,
        )
        self.device = entry.data["vehicle"]
        self.prefs = entry.options
        self.store = Store(hass, 1, f"{DOMAIN}.{entry.entry_id}", private=True, atomic_writes=True)
        self.archive = {}
        self.next_attempt = None
        self.requested_month = None
        self.report_status = "off"
        self.previous_status = "off"

    async def _async_setup(self):
        if self.prefs.get("monthly"):
            bundle = await self.store.async_load() or {}
            if bundle.get("mapping") == self.prefs.get("mapping", "{}"):
                self.archive = bundle.get("months", {})

    async def _request(self, vin, uid, period):
        try:
            async with asyncio.timeout(35):
                response = await self.hass.services.async_call(
                    "zeekr",
                    "get_monthly_statistics",
                    {"vin": vin, "year_month": period, "account_id": uid},
                    blocking=True,
                    return_response=True,
                )
            values = monthly(response, period, mapping(self.prefs.get("mapping")))
        except TimeoutError, HomeAssistantError, ValueError, TypeError:
            return "error"
        except Exception:  # Provider errors can contain personal data.
            _LOGGER.warning("Monthly report provider failed. No payload recorded")
            return "error"
        if not values:
            return "unmapped"
        self.archive[period] = {"values": values, "fetched": dt_util.now().isoformat()}
        return "ok"

    async def _reports(self, now, ref, current, prev):
        if not self.prefs.get("monthly"):
            return
        if (
            not ref
            or ref[0] != "zeekr"
            or not ref[2]
            or not self.hass.services.has_service("zeekr", "get_monthly_statistics")
        ):
            self.report_status = self.previous_status = "unavailable"
            return
        if self.requested_month == current and self.next_attempt and now < self.next_attempt:
            return
        self.requested_month = current
        self.next_attempt = now + timedelta(hours=6)
        self.report_status = await self._request(ref[1], ref[2], current)
        if self.report_status == "error":
            self.previous_status = "skipped"
            return
        self.previous_status = await self._request(ref[1], ref[2], prev)
        if "ok" in (self.report_status, self.previous_status):
            self.archive = {m: self.archive[m] for m in sorted(self.archive)[-13:]}
            await self.store.async_save(
                {"months": self.archive, "mapping": self.prefs.get("mapping", "{}")}
            )

    async def _async_update_data(self):
        now = dt_util.now()
        current, prev = periods(now.date())
        ref = identity(self.hass, self.device)
        car = snapshot(self.hass, self.device, *ref[:2]) if ref else {}
        await self._reports(now, ref, current, prev)
        months = {k: v["values"] for k, v in self.archive.items()}
        consumption = [meter(self.hass, self.prefs.get(k)) for k in METERS]
        charges = meter_metrics(
            current,
            *consumption,
            self.prefs.get("rate"),
            self.prefs.get("off_peak"),
            months.get(current, {}).get("km") if self.report_status == "ok" else None,
        )
        return {
            **car,
            **charges,
            "source": "online" if "soc" in car else ("partial" if car else "no_data"),
            "period": current,
            "previous_period": prev,
            "history": months,
            "report_status": self.report_status,
            "previous_status": self.previous_status,
            "report_fetched": self.archive.get(current, {}).get("fetched"),
            "home_date": consumption[0][1],
            "charge_date": consumption[1][1],
            "video_enabled": bool(self.prefs.get("video") and ref and ref[0] == "zeekr"),
        }
