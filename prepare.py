#!/usr/bin/env python3
"""Prepare a Wii Street U Revival SD card layout from extracted game files."""

import argparse
from hashlib import sha256
import json
from math import ceil
from pathlib import Path
import re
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
    "img/sprite/chara/10_sky_camera.png",
    "img/sprite/stamp/10_sky_camera_stamp.png",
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
    insert_once(app / "index.html", b'<script src="streetview-direct.js"></script>',
                b'<script src="event-captures.js"></script>'
                b'<script src="streetview-direct.js"></script>'
                b'<script src="travelers.js"></script>')


def insert_once(path, anchor, replacement):
    content = path.read_bytes()
    if content.count(anchor) != 1:
        raise ValueError(f"Could not locate a unique patch point in {path.name}.")
    path.write_bytes(content.replace(anchor, replacement))


def install_traveler_hooks(app):
    street_view = app / "js/gm/views/SvViewModel.js"
    for anchor, addition in (
        (b"this._onSvSuccessBeforeUpdate=function(e){", b"WSU_TRAVELERS.panorama(null);"),
        (b"this._onSvSuccessUpdate=function(e){", b"WSU_TRAVELERS.panorama(e.panoId);"),
        (b"_self._model.update();_self._saveCurrentYaw();",
         b"WSU_TRAVELERS.update(_self);"),
        (b"this._onControllerTouchUp=function(x,y){var model=_self._model;if(_self._xFlag==0){",
         b"if(WSU_TRAVELERS.touch(x,y)){_self._dispatchSoundEvent2(\"decide\");return;}"),
    ):
        insert_once(street_view, anchor, anchor + addition)
    pause_menu = app / "js/gm/views/PauseMenuViewModel.js"
    anchor = b"this._onShow=function(display){"
    insert_once(pause_menu, anchor, anchor + b'if(display==="gp")WSU_TRAVELERS.showStamp(_self.getElement(display));')


def install_offline_reef(app, pack, title_id):
    reef = json.loads((pack / "reef.json").read_text(encoding="utf-8"))
    if reef.get("version") != 1:
        raise ValueError("Unsupported offline Heron Reef pack.")
    scenes = reef["scenes"]
    for pano_id, scene in scenes.items():
        if not pano_id or not all(char.isascii() and (char.isalnum() or char in "_-") for char in pano_id):
            raise ValueError("Invalid panorama ID in the offline Heron Reef pack.")
        if scene["Location"]["panoId"] != pano_id or any(link["panoId"] not in scenes for link in scene["Links"]):
            raise ValueError(f"Invalid offline reef links for {pano_id}.")
        tiles = pack / "tiles" / pano_id
        required = [tiles / "preview.jpg"]
        if scene.get("previewTV"):
            required.append(tiles / "preview-tv.jpg")
        for level in range(4):
            required.extend(tiles / str(level) / str(x) / f"{y}.jpg"
                            for x in range(2 ** level) for y in range(2 ** max(0, level - 1)))
        if not all(path.is_file() for path in required):
            raise ValueError(f"Missing offline reef tiles for {pano_id}.")
    local = app / "offline-reef"
    shutil.copytree(pack / "tiles", local / "tiles")
    (local / "reef.js").write_text(
        "window.WSU_OFFLINE_REEF = " + json.dumps(reef, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="offline-reef/reef.js"></script>' + anchor)
    if reef.get("dive"):
        point = scenes[reef["dive"]]["Location"]
        card = app / "js/gm/resource/Recommend.json"
        data = json.loads(card.read_text(encoding="utf-8"))
        stock = next(spot for spot in data["spot"] if spot["ID"] == "S011")
        name = ("オーストラリア\nヘロン礁のダイビング（オフライン）"
                if REGIONS[title_id] == "Japan" else "Australia\nHeron Reef survey dive (offline)")
        heading = scenes[reef["dive"]]["Projection"]["best_view_direction_deg"]
        entry = dict(stock, ID="WSU_HERON_DIVE", name=name, panoidsv=point["panoId"],
                     lat=point["lat"], latsv=point["lat"], lng=point["lng"], lngsv=point["lng"],
                     yaw=heading, yawsv=heading)
        data["spot"].insert(data["spot"].index(stock) + 1, entry)
        card.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def recommendation_tile_grid(data, level):
    width = ceil(data["image_width"] / data["tile_width"])
    height = ceil(data["image_height"] / data["tile_height"])
    w, h, top = width, height, 1
    while w > 1 and h > 1:
        w, h, top = ceil(w / 2), ceil(h / 2), top + 1
    scale = 2 ** max(0, top - level)
    return ceil(width / scale), ceil(height / scale)


def traveler_cache_spots(catalog):
    """Known arrival positions, without inventing encounter placement or cards."""
    spots = []
    for key, row in catalog.items():
        if not re.fullmatch(r"Traveler-(?:0[1-9]|1[0-9]|2[0-8])", key):
            continue
        lat, lng = float(row["lat"]), float(row["lng"])
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise ValueError(f"Invalid traveler coordinates for {key}.")
        spots.append({"ID": key, "name": row.get("name", key),
                      "lat": lat, "lng": lng, "latsv": lat, "lngsv": lng,
                      "panoidsv": row["pano_id"], "yawsv": 0, "pitch": 0, "scene": 0})
    return spots


def install_recommendation_cache(app, pack):
    cache = json.loads((pack / "recommendations.json").read_text(encoding="utf-8"))
    if cache.get("version") != 1:
        raise ValueError("Unsupported recommendation cache.")
    card = app / "js/gm/resource/Recommend.json"
    stock = {spot["ID"]: spot for spot in json.loads(card.read_text(encoding="utf-8"))["spot"]}
    catalog = json.loads((Path(__file__).parent / "payload/archive-locations.json").read_text())["locations"]
    stock.update((spot["ID"], spot) for spot in traveler_cache_spots(catalog))
    entries = {}
    for key, scene in cache["scenes"].items():
        if key not in stock:
            raise ValueError(f"Invalid cached recommendation {key}.")
        if scene["cacheKey"] != key or not re.fullmatch(r"[A-Za-z0-9_-]{1,96}", scene["Location"]["panoId"]):
            raise ValueError(f"Invalid cache key for {key}.")
        data = scene["Data"]
        if (data["tile_width"], data["tile_height"]) != (512, 512):
            raise ValueError(f"Unsupported tile size for {key}.")
        folder = pack / "tiles" / key
        required = [folder / "preview.jpg"]
        for level in (2, 3):
            width, height = recommendation_tile_grid(data, level)
            required.extend(folder / str(level) / str(x) / f"{y}.jpg"
                            for x in range(width) for y in range(height))
        if not all(path.is_file() for path in required):
            raise ValueError(f"Missing cached recommendation tiles for {key}.")
        spot = stock[key]
        entries[key] = {"original": spot["panoidsv"], "lat": spot["latsv"],
                        "lng": spot["lngsv"], "scene": scene}
    previews = {}
    for key in entries:
        spot = stock[key]
        preview = {
            "src": f"recommendation-cache/tiles/{key}/preview.jpg",
            "positions": [[spot["lat"], spot["lng"]], [spot["latsv"], spot["lngsv"]]],
        }
        if (pack / "tiles" / key / "preview-tv.jpg").is_file():
            preview["tv"] = f"recommendation-cache/tiles/{key}/preview-tv.jpg"
            entries[key]["scene"]["previewTV"] = True
        previews[spot["panoidsv"].split("&")[0]] = preview
    for key in cache.get("previews", {}):
        if key not in stock or not re.fullmatch(r"S\d{3}", key):
            raise ValueError(f"Invalid cached recommendation preview {key}.")
        source = pack / "previews" / f"{key}.jpg"
        if not source.is_file():
            raise ValueError(f"Missing cached recommendation preview {key}.")
        spot = stock[key]
        if spot["panoidsv"].split("&")[0] in previews:
            continue
        previews[spot["panoidsv"].split("&")[0]] = {
            "src": f"recommendation-cache/previews/{key}.jpg",
            "positions": [[spot["lat"], spot["lng"]], [spot["latsv"], spot["lngsv"]]],
        }
        if cache["previews"][key].get("tv"):
            television = pack / "previews" / f"{key}-tv.jpg"
            if not television.is_file():
                raise ValueError(f"Missing cached television preview {key}.")
            previews[spot["panoidsv"].split("&")[0]]["tv"] = f"recommendation-cache/previews/{key}-tv.jpg"
    if not entries and not previews:
        return
    local = app / "recommendation-cache"
    for key in entries:
        shutil.copytree(pack / "tiles" / key, local / "tiles" / key)
    for key in cache.get("previews", {}):
        (local / "previews").mkdir(parents=True, exist_ok=True)
        shutil.copyfile(pack / "previews" / f"{key}.jpg", local / "previews" / f"{key}.jpg")
        if cache["previews"][key].get("tv"):
            shutil.copyfile(pack / "previews" / f"{key}-tv.jpg", local / "previews" / f"{key}-tv.jpg")
    (local / "scenes.js").write_text(
        "window.WSU_RECOMMENDATION_CACHE = " + json.dumps(entries, separators=(",", ":")) + ";\n" +
        "window.WSU_RECOMMENDATION_PREVIEWS = " + json.dumps(previews, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="recommendation-cache/scenes.js"></script>' + anchor)


def install_location_metadata(app, pack):
    metadata = json.loads((pack / "metadata.json").read_text(encoding="utf-8"))
    if metadata.get("version") != 1:
        raise ValueError("Unsupported location metadata cache.")
    scenes = metadata["scenes"]
    for pano_id, scene in scenes.items():
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,96}", pano_id) or scene["Location"]["panoId"] != pano_id:
            raise ValueError("Invalid cached metadata panorama ID.")
        point, data = scene["Location"], scene["Data"]
        if not (-90 <= point["lat"] <= 90 and -180 <= point["lng"] <= 180 and
                0 < data["image_width"] <= 32768 and 0 < data["image_height"] <= 16384 and
                data["tile_width"] == 512 and data["tile_height"] == 512):
            raise ValueError(f"Invalid cached metadata dimensions or location for {pano_id}.")
    local = app / "location-metadata"
    shutil.copytree(pack, local)
    (local / "metadata.js").write_text(
        "window.WSU_LOCATION_METADATA = " + json.dumps(scenes, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="location-metadata/metadata.js"></script>' + anchor)


def prepare(stock, regional, plugin, output, offline_reef=None, recommendation_cache=None, location_metadata=None):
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
        for name in ("maps-compat.js", "streetview-direct.js", "travelers.js"):
            shutil.copyfile(ROOT / "payload" / name, app / name)
        write_event_catalog(app)
        install_traveler_hooks(app)
        if offline_reef is not None:
            install_offline_reef(app, offline_reef, title_id)
        if recommendation_cache is not None:
            install_recommendation_cache(app, recommendation_cache)
        if location_metadata is not None:
            install_location_metadata(app, location_metadata)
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
    parser.add_argument("--offline-reef", type=Path, help="Prepared optional Heron Reef panorama pack")
    parser.add_argument("--recommendation-cache", type=Path, help="Prepared local recommendation cache")
    parser.add_argument("--location-metadata", type=Path, help="Prepared arrival and immediate-neighbor metadata cache")
    parser.add_argument("--output", type=Path, required=True, help="New directory for the generated SD card layout")
    args = parser.parse_args()
    try:
        title_id = prepare(args.stock_v96, args.title, args.plugin, args.output,
                           args.offline_reef, args.recommendation_cache, args.location_metadata)
    except (KeyError, OSError, ValueError, ElementTree.ParseError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Prepared {REGIONS[title_id]} ({title_id}) in {args.output}.")


if __name__ == "__main__":
    main()
