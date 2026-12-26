# <img src="custom_components/zeekr_plus/brand/icon.png" width="40" alt=""> Zeekr Plus · Unofficial Home Assistant Integration

**English** · [简体中文](README.zh-CN.md)　 | 　[Setup](#setup) · [Updates](#updates-and-migration) · [Photos](#models-and-colors) · [Trips](#monthly-trips) · [Privacy](#video-and-privacy)

See vehicle status, estimated range, tire pressure and temperature, monthly trips, and household and charging energy on one Home Assistant dashboard.

[![Open Zeekr Plus in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=TYRMars&repository=zeekr-ev-ha&category=integration)　[Install guide](#setup) · [Latest release](https://github.com/TYRMars/zeekr-ev-ha/releases/latest)

![Zeekr Plus dashboard with sample charging, vehicle status, tire readings, trips and energy data](https://raw.githubusercontent.com/TYRMars/zeekr-ev-ha/main/docs/preview-en.png)

> **Community preview**　A listed model has a photo preset. Sensor data, trip reports and video depend on your vehicle, account and upstream integration. Reports and video are off by default. This project is independent of Zeekr and Home Assistant.

## Setup

Requires **Home Assistant Core 2026.12.3 or newer**. Back up Home Assistant and connect a vehicle using [a supported integration](#vehicle-providers) first. Zeekr Plus reuses that connection.

### Install with HACS

1. With HACS configured, [open Zeekr Plus in HACS](https://my.home-assistant.io/redirect/hacs_repository/?owner=TYRMars&repository=zeekr-ev-ha&category=integration) and confirm adding the custom repository as an **Integration**. The dashboard card is included.
2. Open **Zeekr Plus** in HACS, download the latest stable release and restart Home Assistant Core.
3. [Add the Zeekr Plus integration](https://my.home-assistant.io/redirect/config_flow_start/?domain=zeekr_plus) or search for it in **Settings → Devices & services → Add integration**. Follow the [setup wizard](#set-up-a-vehicle-once).
4. Refresh the browser, edit a dashboard and select **Add card → Zeekr Plus**. The integration loads the card module automatically. Choose where to place the card and, for multiple cars, select its vehicle data sensor.

If the link does not open, go to **HACS → ⋮ → Custom repositories**, paste `https://github.com/TYRMars/zeekr-ev-ha`, choose **Integration** and add it. Continue from step 2. [HACS custom repository guide](https://www.hacs.xyz/docs/faq/custom_repositories/)

### Updates and migration

- **HACS installations** appear under **Settings → System → Updates** when a release is available. Review the notes, back up, install the update, restart Core and refresh the browser. HACS tracks published GitHub releases. The card URL updates automatically.
- **Moving from a manual install** — Back up first and save any custom edits outside the component directory. Download through HACS into the same `custom_components/zeekr_plus` path. Keep your existing config entries and dashboard cards. Skip the add-integration step.
- **Existing card resources** — Once the new integration loads, remove only the old manually registered `/zeekr_plus/zeekr-plus.js` resource (including any `?v=…` suffix) under **Settings → Dashboards → Resources** or in YAML. Keep the card configuration. Hard-refresh the browser.
- **Rollback** — Use **Redownload** in HACS to select a compatible older release, or restore a backup. For 0.2.1, restore the JavaScript module resource `/zeekr_plus/zeekr-plus.js?v=0.2.1`, restart Core and refresh the browser.

### Manual installation

Download `zeekr-plus-<version>.zip` from [GitHub Releases](https://github.com/TYRMars/zeekr-ev-ha/releases/latest). Extract it and copy the included `custom_components/zeekr_plus` folder into `/config/custom_components/`. Check for `/config/custom_components/zeekr_plus/manifest.json`, restart Core and continue from step 3.

Alternatively, add a manual card.

```yaml
type: custom:zeekr-plus-card
# entity: sensor.example_vehicle_data
```

## Vehicle providers

| Upstream integration | Vehicle data | Monthly trips | Sentry video |
| --- | --- | --- | --- |
| [Admingyu/zeekr-homeassistant](https://github.com/Admingyu/zeekr-homeassistant/tree/3fa2886) | Available entities | Upstream service | Upstream session and RTC SDK |
| [RexzeLu/zeekr_ha](https://github.com/RexzeLu/zeekr_ha/tree/da59102) | Available entities, including charging where supported | Unsupported | Unsupported |

These links point to the interface revisions used in development. Choose the first integration if you need reports or video. Meter readings work independently.

## Set up a vehicle once

| Step | What to choose |
| --- | --- |
| Vehicle | Pick an existing vehicle device and give this entry a name. |
| Model | Confirm the suggestion from the HA device registry or choose **Custom**. The suggestion uses local metadata only. |
| Exterior color | **Local only** is the default. Select a verified black or white preset to preview an official image in the next step. |
| Vehicle photos | Optionally upload the exterior and a top view, front facing up. A custom exterior takes priority over the preset. |
| Meters and optional features | Choose meters and rates if needed. Leave reports and video off unless you want them. |

**Already installed?** Use **Settings → Devices & services → Zeekr Plus → Configure** for that vehicle. No need to delete the entry. Leave uploads empty to keep saved images, tick Remove to clear one, or select a replacement. Saving a different model clears the previous model’s photos. Changing the appearance never changes the upstream vehicle. Saving options reloads the entry and can refresh enabled reports.

**Cards inherit by default.** A card can override either image or the color. A different model ignores both inherited photos. Select **Use integration defaults** in the card editor to clear appearance overrides and keep your title, language and sensor bindings. For multiple vehicles, choose a vehicle data sensor in the editor or set `entity` in YAML.

**Photo storage.** For integration uploads, use a single-frame JPEG, PNG or WebP up to 8 MB and 16 MP. HA removes metadata, scales to a maximum of 1,200 px and stores compressed WebP images in that entry’s options. Compress further if rejected. Anyone with read access to its vehicle data sensor can view the images. Only the model, color and a photo revision appear in state history. Backups may contain the images. Card-only uploads are stored separately in the dashboard.

## Models and colors

The title is a display label. The model comes from the integration or the card’s `model` setting. All models show the upstream range reading as “Est. range”.

To override just one card, open its editor, choose **Model**, then **Black** or **White**. Preview and save. Changing the model keeps your entity bindings, clears uploaded images and retains the color only if it exists for the new model. The card follows Home Assistant’s language with English as the fallback. Select **English** or **简体中文** to override it.

| Model & official source | Black | White |
| --- | --- | --- |
| [001](https://www.zeekrlife.com/toReserve?modelInfoId=1&modelYearCode=GMY_001_06) | [View black](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C007_Z001S001_Z001PC112_Z001PC111.webp) | [View white](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C001_Z001S001_Z001PC112_Z001PC111.webp) |
| [007](https://www.zeekrlife.com/toReserve?modelInfoId=5&modelYearCode=GMY_007__03) | [View black](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/5/74/v2/Z005PC095_Z005PC096_Z005PC070.webp) | Unavailable |
| [007 GT](https://www.zeekrlife.com/toReserve?modelInfoId=9&modelYearCode=GMY_007_GT__02) | [View black](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/9/71/v3/Z010PC075_Z010PC076_Z010PC078_Z010PC061.webp) | Unavailable |
| [009](https://www.zeekrlife.com/toReserve?modelInfoId=2&modelYearCode=GMY_009_06) | [View black](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC001_Z009PC005_Z009PC058.webp) | [View white](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC002_Z009PC005_Z009PC058.webp) |
| [7X](https://www.zeekrlife.com/toReserve?modelInfoId=8&modelYearCode=GMY_7X_03) | [View black](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC006_Z008PC035_Z008PC036_Z008PC033.webp) | [View white](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC003_Z008PC035_Z008PC036_Z008PC033.webp) |
| [8X](https://www.zeekrlife.com/toReserve?modelInfoId=11&modelYearCode=GMY_Z012_01) | [View black](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC008_Z012PC015_Z012PC021.webp) | [View white](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC009_Z012PC015_Z012PC021.webp) |
| [9X](https://www.zeekrlife.com/toReserve?modelInfoId=10&modelYearCode=GMY_9X_01) | [View black](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC002_Z011PC021_Z011PC026.webp) | [View white](https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC003_Z011PC021_Z011PC026.webp) |
| [X](https://www.zeekr.eu/models/x) | [View black](https://www.datocms-assets.com/128969/1744702729-x-pc4.png) | [View white](https://www.datocms-assets.com/128969/1744281589-x-pc3.png) |

There are 14 verified exterior images across eight models. White is unavailable for 007 and 007 GT. The X uses Zeekr Europe imagery. The other seven use the Chinese configurator. Model year, trim and wheels may differ from your car. Quote numeric model names such as `"001"` in YAML to preserve leading zeros.

- **Official photos** are opt-in. Selecting a color lets the viewer’s browser load that image from Zeekr’s CDN or DatoCMS. The host receives the network address and requested image path. The card sends no vehicle identifier, account or sensor data with the image. This repository links to vendor artwork. The MIT license excludes that artwork.
- **Card-only photos** are available under **Local**. Upload an exterior image and an optional top view with the front facing up. Use JPEG, PNG or WebP files up to 8 MB each. The browser resizes uploads for storage in the HA dashboard configuration. Compress large images if needed. Without a top view, four tiles show the tire readings.
- **Offline use** works with uploads or YAML paths such as `vehicle_image: /local/my-car.webp` and `top_image: /local/my-roof.png`. Local exterior images take precedence. Official links can change. Use images you have permission to use and remove location, plates and personal details first.

## Tire pressure and vehicle status

Readings come from existing HA entities. Missing values show a dash or **Unknown**. A charging session does not imply the charge port is open. Cabin temperature is never used for tire temperature.

With a single vehicle the card recognizes common names such as `tire_pressure_front_left` and `sentry_mode`. For renamed sensors or multiple vehicles, add either mapping below to your card. Replace the example IDs. Providing a mapping disables automatic matching for that group, including omitted fields. Use a lock that reports `locked` or `unlocked` and opening sensors that report `open` or `on`.

```yaml
tires:
  front_left: {pressure: sensor.demo_fl_pressure, temperature: sensor.demo_fl_temperature}
  front_right: {pressure: sensor.demo_fr_pressure, temperature: sensor.demo_fr_temperature}
  rear_left: {pressure: sensor.demo_rl_pressure, temperature: sensor.demo_rl_temperature}
  rear_right: {pressure: sensor.demo_rr_pressure, temperature: sensor.demo_rr_temperature}
switches:
  lock: sensor.demo_central_locking_status
  windows: cover.demo_windows
  trunk: cover.demo_trunk
  charge_port: binary_sensor.demo_charge_port
  sentry: switch.demo_sentry_mode
  climate: climate.demo_climate
```

## Monthly trips

Enable reports in the integration options. On load and roughly every six hours, Zeekr Plus requests this month and the previous month in HA’s time zone through `zeekr.get_monthly_statistics`. The service receives the upstream account identifier, vehicle identifier and month in `YYYY-MM` format. Compatibility with individual accounts is unverified. The card stores up to 13 months with data as they arrive. It keeps the last snapshot on failure and does not replace missing values with zeros.

If the card reports unrecognized fields, compare the upstream `data` object with [the default mappings](custom_components/zeekr_plus/model.py). Supply paths relative to `data` and conversion factors in the integration options. For example, convert metres to kilometres and seconds to minutes with this mapping.

```json
{"km":["summary.distanceMeters",0.001],"minutes":["summary.durationSeconds",0.0166666667]}
```

Available keys are `km`, `ev_km`, `trips`, `minutes`, `kwh` and `litres`. EV share is electric distance divided by total distance. Changing mappings invalidates cached reports. Never paste raw cloud responses into your configuration.

## Home and charger meters

Select **month-to-date kWh** sensors for the home, dedicated charger and optional off-peak charging from State Grid or another provider. Avoid instantaneous power, lifetime totals and previous bills. If the home figure already includes the charger, leave the home input empty to prevent double counting.

- The charge estimate uses a flat rate or separate off-peak and regular rates. Missing or invalid off-peak usage prevents a split-rate estimate.
- Estimated home charging cost per 100 km equals this month’s home charging cost divided by all kilometres driven this month, multiplied by 100. Public charging and fuel are excluded. Energy bought and energy consumed may cover different trips.
- The integration checks the month of `latest_date` when available and excludes incompatible readings from the total. Without dates, verify the sensors’ reporting periods yourself. Changing the displayed trip month leaves the meters on the current month.

## Video and privacy

Only use video where authorized. Starting a session may wake the vehicle and use battery and mobile data. Once enabled, this card requires an administrator to press **Watch** and confirm. The upstream integration provides `zeekr/start_sentinel` and `/api/zeekr/volcengine-rtc-4.69.2.js`. The viewer subscribes to the first video feed with audio and local publishing disabled.

The first-frame timeout is about 30 seconds. Viewing ends after two minutes. Hiding the page, removing the card or pressing **Stop** releases the local player. The upstream service determines when the vehicle session ends. Its permissions are independent of the checks in this project.

The integration samples local HA states every minute. Reports and video require cloud access. Zeekr Plus does not record video or expose VINs, tokens or raw responses in entity attributes. HA history, backups, events, browsers and upstream logs may still contain sensitive information. Keep credentials, identifiers, addresses, locations and personal screenshots out of public issues.

## Removal

Stop playback, remove the dashboard card, then remove the configuration entry. This clears the integration’s monthly cache. Remove the download in HACS or delete the manually installed integration directory, then restart HA Core. Existing HA history and backup retention policies still apply.

## Development and demo

Use Python 3.14 and Node.js 22 or newer.

```sh
python3.14 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m pytest -q
ruff check .
npm ci --ignore-scripts
npm test
python tools/package.py
```

Open `dist/Zeekr-Plus-Demo.html` to try model selection, language switching, local uploads and monthly reports with synthetic data. No account is required. Only selecting an official color requests a remote photo. The manual installation archive is `dist/zeekr-plus-0.2.2.zip`. Upstream software and video SDKs are distributed separately under their own licenses.

[MIT License](LICENSE)
