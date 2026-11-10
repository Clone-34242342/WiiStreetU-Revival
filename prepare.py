#!/usr/bin/env python3
"""Prepare a Wii Street U Revival SD card layout from extracted game files."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parent
REGIONS = {
    "000500001012D300": "Japan",
    "0005000010132000": "North America",
    "0005000010132100": "Europe",
}
STOCK_TITLE_ID = "0005000010132000"
REGIONAL_ART = (
    "img/config/500_bg_gamePad_03.png",
    "img/config/500_bg_tv_03.png",
    "img/init/001-00_bg_gamePad_01.png",
    "img/init/001-00_bg_tv_01.png",
    "img/init/001-00_logo_gamePad_01.png",
    "img/init/001-00_logo_tv_01.png",
    "img/title/tv_logo_title_01.png",
)


def read_title(dump):
    metadata = ElementTree.parse(dump / "code/app.xml")
    return (
        metadata.findtext("title_id", "").strip().upper(),
        int(metadata.findtext("title_version", ""), 16),
    )


def patched_files(stock_app):
    manifest = json.loads((ROOT / "payload/v96-deltas.json").read_text(encoding="utf-8"))
    patched = {}
    for name, entry in manifest.items():
        source = (stock_app / name).read_bytes()
        if sha256(source).hexdigest() != entry["input_sha256"]:
            raise ValueError(f"Unexpected v96 source for {name}. Use a clean v96 extraction.")
        result = bytearray()
        offset = 0
        for start, end, insertion in entry["edits"]:
            if not offset <= start <= end <= len(source):
                raise ValueError(f"Invalid edit offsets for {name}.")
            result.extend(source[offset:start])
            result.extend(insertion.encode("utf-8"))
            offset = end
        result.extend(source[offset:])
        if sha256(result).hexdigest() != entry["output_sha256"]:
            raise ValueError(f"Patch verification failed for {name}.")
        patched[name] = result
    return patched


def write_event_catalog(app):
    recommendations = json.loads(
        (app / "js/gm/resource/Recommend.json").read_text(encoding="utf-8")
    )["spot"]
    sources = json.loads((ROOT / "payload/event-captures.json").read_text(encoding="utf-8"))
    alternates = sources["recommendation_alternates"]
    entries = [
        [spot["latsv"], spot["lngsv"], spot["panoidsv"],
         alternates.get(spot["panoidsv"], [None])[0], spot["lat"], spot["lng"], spot["scene"]]
        for spot in recommendations if spot.get("se") and spot.get("panoidsv")
    ]
    entries.extend([lat, lng, pano, None] for lat, lng, pano, _ in sources["travelers"])
    (app / "event-captures.js").write_text(
        "window.WSU_EVENT_CAPTURES = " + json.dumps(entries, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    index = app / "index.html"
    entry = b'<script src="streetview-direct.js"></script>'
    content = index.read_bytes()
    if content.count(entry) != 1:
        raise ValueError("Could not locate the Street View adapter in index.html.")
    index.write_bytes(content.replace(entry, b'<script src="event-captures.js"></script>' + entry))


def prepare(stock, regional, plugin, output):
    if read_title(stock) != (STOCK_TITLE_ID, 96):
        raise ValueError("The script base must be the North American title version 96 (0060).")
    title_id, version = read_title(regional)
    if title_id not in REGIONS or version != 144:
        raise ValueError("The target must be a Japanese, European, or North American version 144 (0090) dump.")
    edition = ROOT / "release-region.json"
    if edition.is_file():
        expected = json.loads(edition.read_text(encoding="utf-8"))["title_id"]
        if title_id != expected:
            raise ValueError(f"This download is for {REGIONS[expected]}, not {REGIONS[title_id]}.")
    if output.exists():
        raise ValueError("Choose a new output directory.")
    stock_app = stock / "content/app/HexagonRe"
    regional_app = regional / "content/app/HexagonRe_for_1.0j"
    changes = patched_files(stock_app)
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".street-u-", dir=output.parent) as temporary:
        layout = Path(temporary) / "layout"
        sd = layout / "wiiu"
        overlay = sd / "sdcafiine" / title_id / "Wii Street U Revival" / "content"
        app = overlay / "app/HexagonRe_for_1.0j"
        shutil.copytree(stock_app, app)
        shutil.copytree(stock / "content/assets/sound", overlay / "assets/sound")
        for name, data in changes.items():
            (app / name).write_bytes(data)
        for name in REGIONAL_ART:
            destination = app / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(regional_app / name, destination)
        shutil.copytree(regional_app / "img/translate", app / "img/translate", dirs_exist_ok=True)
        for name in ("maps-compat.js", "streetview-direct.js"):
            shutil.copyfile(ROOT / "payload" / name, app / name)
        write_event_catalog(app)
        plugins = sd / "environments/aroma/plugins"
        plugins.mkdir(parents=True)
        shutil.copyfile(plugin, plugins / "WiiStreetU-Direct.wps")
        layout.rename(output)
    return title_id


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stock-v96", type=Path, required=True, help="Clean, extracted North American v96 title")
    parser.add_argument("--title", type=Path, required=True, help="Extracted v144 title for the target region")
    parser.add_argument("--plugin", type=Path, default=ROOT / "plugin/WiiStreetU-Direct.wps")
    parser.add_argument("--output", type=Path, required=True, help="New directory for the generated SD card layout")
    args = parser.parse_args()
    try:
        title_id = prepare(args.stock_v96, args.title, args.plugin, args.output)
    except (OSError, ValueError, ElementTree.ParseError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Prepared {REGIONS[title_id]} ({title_id}) in {args.output}.")


if __name__ == "__main__":
    main()
