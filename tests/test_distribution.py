"""Guard HACS source installs and the independent manual release layout."""

import json
import os
from zipfile import ZipFile

from PIL import Image

from tools.package import COMPONENT, ROOT, build


def test_distribution(tmp_path):
    hacs = json.loads((ROOT / "hacs.json").read_text())
    manifest = json.loads((COMPONENT / "manifest.json").read_text())
    assert hacs["name"] == manifest["name"]
    assert not hacs.get("zip_release") and not hacs.get("content_in_root")
    assert COMPONENT.name == manifest["domain"]
    assert [p for p in COMPONENT.parent.iterdir() if (p / "manifest.json").is_file()] == [
        COMPONENT
    ]
    version = manifest["version"]
    if os.getenv("GITHUB_REF_TYPE") == "tag":
        assert os.environ["GITHUB_REF_NAME"].removeprefix("v") == version

    build(tmp_path)
    with ZipFile(tmp_path / f"zeekr-plus-{version}.zip") as bundle:
        for name, size in [("icon.png", 256), ("icon@2x.png", 512)]:
            with Image.open(COMPONENT / "brand" / name) as icon:
                assert icon.size == (size, size)
                assert icon.format == "PNG"
        for rel in (
            "manifest.json",
            "__init__.py",
            "www/zeekr-plus.js",
            "brand/icon.png",
            "brand/icon@2x.png",
            "translations/en.json",
            "translations/zh-Hans.json",
        ):
            path = COMPONENT / rel
            assert bundle.read(path.relative_to(ROOT).as_posix()) == path.read_bytes()
        for readme in ("README.md", "README.zh-CN.md"):
            assert b"owner=TYRMars&repository=zeekr-ev-ha&category=integration" in bundle.read(
                readme
            )
