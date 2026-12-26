"""Build a standalone synthetic dashboard and a minimal manual install archive."""

import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
COMPONENT = ROOT / "custom_components/zeekr_plus"


def build(target):
    target.mkdir(parents=True, exist_ok=True)
    version = json.loads((COMPONENT / "manifest.json").read_text())["version"]
    script = (COMPONENT / "www/zeekr-plus.js").read_text()
    template = (ROOT / "docs/demo.html").read_text()
    marker = 'import "../custom_components/zeekr_plus/www/zeekr-plus.js";'
    if template.count(marker) != 1 or "</script" in script.lower():
        raise ValueError("Check demo HTML template")
    (target / "Zeekr-Plus-Demo.html").write_text(template.replace(marker, script))
    archive = target / f"zeekr-plus-{version}.zip"
    with ZipFile(archive, "w", compression=ZIP_DEFLATED) as bundle:
        for path in sorted(COMPONENT.rglob("*")):
            if path.is_file() and (
                path.suffix in {".py", ".js", ".json"}
                or path.relative_to(COMPONENT).as_posix()
                in {"brand/icon.png", "brand/icon@2x.png"}
            ):
                bundle.write(path, path.relative_to(ROOT))
        for file in (
            "LICENSE",
            "README.md",
            "README.zh-CN.md",
            "docs/preview-en.png",
            "docs/preview-zh.png",
        ):
            bundle.write(ROOT / file, file)
    with ZipFile(archive) as bundle:
        if bundle.testzip():
            raise RuntimeError("Corrupted archive")
    print(archive)


if __name__ == "__main__":
    build(ROOT / "dist")
