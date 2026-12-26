"""Vehicle display preferences. No access to the vehicle provider."""

import re
from base64 import b64encode
from hashlib import sha256
from io import BytesIO

import probatio as vol
from homeassistant.auth.permissions.const import POLICY_READ
from homeassistant.components import websocket_api
from homeassistant.components.file_upload import process_uploaded_file
from homeassistant.core import callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from PIL import Image, ImageOps

from .const import DOMAIN

PHOTOS = {
    "8X": {
        "black": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC008_Z012PC015_Z012PC021.webp",
        "white": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/11/67/v5/Z012PC006_Z012PC009_Z012PC015_Z012PC021.webp",
    },
    "7X": {
        "black": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC006_Z008PC035_Z008PC036_Z008PC033.webp",
        "white": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/8/89/v3/Z008PC003_Z008PC035_Z008PC036_Z008PC033.webp",
    },
    "9X": {
        "black": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC002_Z011PC021_Z011PC026.webp",
        "white": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/10/54/v5/Z011PC011_Z011PC003_Z011PC021_Z011PC026.webp",
    },
    "001": {
        "black": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C007_Z001S001_Z001PC112_Z001PC111.webp",
        "white": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/1/94/v4/Z001PC108_Z001C001_Z001S001_Z001PC112_Z001PC111.webp",
    },
    "009": {
        "black": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC001_Z009PC005_Z009PC058.webp",
        "white": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/2/78/v2/Z009PC002_Z009PC005_Z009PC058.webp",
    },
    "X": {
        "black": "https://www.datocms-assets.com/128969/1744702729-x-pc4.png",
        "white": "https://www.datocms-assets.com/128969/1744281589-x-pc3.png",
    },
    "007": {
        "black": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/5/74/v2/Z005PC095_Z005PC096_Z005PC070.webp"
    },
    "007 GT": {
        "black": "https://zeekrlife-oss.zeekrlife.com/showcar/carPic/left_front/9/71/v3/Z010PC075_Z010PC076_Z010PC078_Z010PC061.webp"
    },
}
SLOTS = ("vehicle_image", "top_image")


def detect_model(device):
    """Match bounded model names, never ID substrings or ambiguous trims."""
    for attr in ("model", "model_id", "name", "name_by_user"):
        value = str(getattr(device, attr, None) or "").upper().replace("ZEEKR", " ")
        if re.search(r"001[ _-]*FR|009[ _-]*(?:GRAND|光辉)", value):
            return "custom"
        value = re.sub(r"007[ _-]*GT", "007 GT", value)
        found = re.findall(r"(?<![A-Z0-9])(?:007 GT|001|007|009|7X|8X|9X|X)(?![A-Z0-9])", value)
        if len(set(found)) == 1:
            return found[0]
        if found:
            return "custom"
    return "custom"


def default_model(hass, device_id):
    return detect_model(dr.async_get(hass).async_get(device_id))


def convert_photo(path):
    """Bound decode costs and discard EXIF, comments and any extra frames."""
    if not 0 < path.stat().st_size <= 8 * 1024 * 1024:
        raise ValueError("size")
    with Image.open(path, formats=["JPEG", "PNG", "WEBP"]) as im:
        if im.width * im.height > 16000000 or getattr(im, "is_animated", False):
            raise ValueError("dimensions")
        im.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
        clean = ImageOps.exif_transpose(im).convert("RGBA")
        clean.info.clear()
        for quality in (88, 74, 58):
            out = BytesIO()
            clean.save(out, format="WEBP", quality=quality)
            if out.tell() <= 280000:
                return "data:image/webp;base64," + b64encode(out.getvalue()).decode("ascii")
    raise ValueError("too large")


def consume(hass, upload):
    with process_uploaded_file(hass, upload) as path:
        return convert_photo(path)


def summary(profile):
    """Expose only display preferences and a cache key in state history."""
    result = {"model": profile["model"], "paint": profile["paint"]}
    images = [profile.get(k, "") for k in SLOTS]
    if any(images):
        result["revision"] = sha256("|".join(images).encode()).hexdigest()[:20]
    return result


@websocket_api.websocket_command(
    {
        vol.Required("type"): "zeekr_plus/photos",
        vol.Required("entity_id"): str,
    }
)
@callback
def photo_request(hass, connection, msg):
    """Only the source sensor's readers may view its own photos."""
    eid = msg["entity_id"]
    user = connection.user
    if user.is_admin or user.permissions.check_entity(eid, POLICY_READ):
        reg = er.async_get(hass).async_get(eid)
        if reg and reg.platform == DOMAIN and reg.config_entry_id and hass.states.get(eid):
            entry = hass.config_entries.async_get_entry(reg.config_entry_id)
            if entry and entry.domain == DOMAIN and reg.unique_id == f"{entry.entry_id}_source":
                profile = entry.options.get("appearance", {})
                connection.send_result(msg["id"], {k: profile[k] for k in SLOTS if profile.get(k)})
                return
    connection.send_error(msg["id"], "not_found", "Vehicle photos unavailable")
