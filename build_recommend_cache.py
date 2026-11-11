#!/usr/bin/env python3
"""Prepare one local Street View arrival panorama per Nintendo recommendation."""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from io import BytesIO
import json
from math import atan2, cos, degrees, radians, sin
from pathlib import Path
import re
import shutil
from threading import Event, local

from PIL import Image
import requests

from prepare import recommendation_tile_grid, traveler_cache_spots

PIXELS = "https://streetviewpixels-pa.googleapis.com/v1/"
ID = re.compile(r"[A-Za-z0-9_-]{1,96}\Z")
worker = local()


def get(url, params=None, post=None):
    if not hasattr(worker, "session"):
        worker.session = requests.Session()
        worker.session.headers["User-Agent"] = "WiiStreetU-Revival/1.0 (+https://github.com/Littlemac123/WiiStreetU-Revival)"
    if post is None:
        response = worker.session.get(url, params=params, timeout=(5, 12))
    else:
        response = worker.session.post(url, data=json.dumps(post),
                                       headers={"Content-Type": "application/json+protobuf"}, timeout=(5, 12))
    response.raise_for_status()
    return response.content


def field(row, *indices, default=None):
    try:
        for index in indices:
            row = row[index]
    except (TypeError, IndexError, KeyError):
        return default
    return default if row is None else row


def coordinates(row):
    return field(row, 2), field(row, 3)


def bearing(a, b):
    lat, next_lat = radians(a[0]), radians(b[0])
    delta = radians(b[1] - a[1])
    return degrees(atan2(sin(delta) * cos(next_lat),
                         cos(lat) * sin(next_lat) - sin(lat) * cos(next_lat) * cos(delta))) % 360


def metadata(pano_id, raw_output=None):
    # Match the metadata request used by the working Wii U and Cemu transports.
    provider_type = 10 if pano_id.startswith(("AF1Q", "CIHM")) else 2
    response = get("https://www.google.com/maps/photometa/v1?authuser=0&hl=en&gl=en&pb="
                   "!1m4!1smaps_sv.tactile!11m2!2m1!1b1!2m2!1sen!2sen!3m3!1m2!1e" + str(provider_type) + "!2s" + pano_id +
                   "!4m54!1e1!1e2!1e3!1e4!1e5!1e6!1e8!1e12!2m1!1e1!4m1!1i48!5m0!6m0!9m36"
                   "!1m3!1e2!2b1!3e2!1m3!1e2!2b0!3e3!1m3!1e3!2b1!3e2!1m3!1e3!2b0!3e3"
                   "!1m3!1e8!2b0!3e3!1m3!1e1!2b0!3e3!1m3!1e4!2b0!3e3!1m3!1e10!2b1!3e2"
                   "!1m3!1e10!2b0!3e3!11m2!3m1!4b1")
    if raw_output is not None:
        Path(raw_output).write_bytes(response)
    pano = field(json.loads(response.removeprefix(b")]}'")), 1, 0)
    return metadata_scene(pano, pano_id)


def metadata_nearby(lat, lng):
    raw = get("https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1.MapsJsInternalService/SingleImageSearch",
              post=[["apiv3", None, None, None, "US"], [[None, None, lat, lng], 75],
                    [None, ["en", "en"], None, None, None, None, None, None, [2], None, [[[2, True, 2]]]],
                    [[1, 2, 3, 4, 6, 8, 12], None, None, None, [], []]])
    response = json.loads(raw.removeprefix(b")]}'"))
    if field(response, 0, 0) != 0:
        raise ValueError("no panorama at recommendation coordinates")
    pano = field(response, 1)
    return metadata_scene(pano, field(pano, 1, 1))


def metadata_scene(pano, pano_id):
    sizes = field(pano, 2, 3, 0)
    point = coordinates(field(pano, 5, 0, 1, 0))
    resolved = field(pano, 1, 1)
    photo_size = field(pano, 2, 2) if field(pano, 1, 0) == 10 else None
    photo = (isinstance(resolved, str) and ID.fullmatch(resolved) and
             isinstance(photo_size, list) and len(photo_size) == 2 and
             all(isinstance(n, int) and 0 < n <= 32768 for n in photo_size) and
             photo_size[1] == 2 * photo_size[0])
    if ((resolved != pano_id and not photo) or (not sizes and not photo) or None in point):
        raise ValueError("no panorama metadata")
    height, width = photo_size if photo else sizes[min(5, len(sizes) - 1)][0]
    tw, th = field(pano, 2, 3, 1, default=[512, 512])
    if (tw, th) != (512, 512):
        raise ValueError("unsupported tile size")
    heading = field(pano, 5, 0, 1, 2, 0, default=0)
    neighbors = field(pano, 5, 0, 3, 0, default=[])
    links = []
    for entry in field(pano, 5, 0, 6, default=[]):
        neighbor = field(neighbors, entry[0])
        target = field(neighbor, 0, 1, default="")
        if not ID.fullmatch(target) or target == pano_id:
            continue
        yaw = field(entry, 1, 3)
        if yaw is None:
            destination = coordinates(field(neighbor, 2, 0))
            if None in destination:
                continue
            yaw = bearing(point, destination)
        links.append({"panoId": target, "yawDeg": yaw % 360, "scene": 0, "description": ""})
    date = field(pano, 6, 7)
    scene = {
        "Location": {"panoId": pano_id, "lat": point[0], "lng": point[1],
                     "description": field(pano, 5, 0, 12, 0, 0, 0, 2, 0, default=""),
                     "region": "", "country": ""},
        "Projection": {"pano_yaw_deg": heading, "tilt_yaw_deg": 0, "tilt_pitch_deg": 0,
                       "best_view_direction_deg": heading},
        "Data": {"image_width": width, "image_height": height, "tile_width": tw, "tile_height": th,
                 "copyright": field(pano, 4, 0, 0, 0, 0, default="© Google"),
                 "image_date": f"{date[0]}-{date[1]:02}" if date else None,
                 "scene": 0, "info_level": 0},
        "Links": links,
        "captureDate": date,
        "archiveCandidates": [
            {"id": field(field(neighbors, item[0]), 0, 1, default=""), "date": item[1],
             "position": field(field(neighbors, item[0]), 2, 0, default=[])}
            for item in field(pano, 5, 0, 8, default=[]) if item and len(item) > 1],
        "NeighborPositions": {
            target: field(neighbor, 2, 0, default=[])
            for neighbor in neighbors
            if isinstance(target := field(neighbor, 0, 1, default=""), str) and ID.fullmatch(target)},
    }
    if photo:
        owner = field(pano, 4, 1, 0, 0, 0)
        if isinstance(owner, str) and owner:
            scene["Data"]["copyright"] = "© " + owner
        scene["sourcePhoto"] = {"id": resolved, "requestedId": pano_id,
                                "url": "https://lh3.googleusercontent.com/p/" + resolved + "=s0",
                                "width": width, "height": height}
    return scene


def jpeg(raw, size=None):
    with Image.open(BytesIO(raw)) as image:
        if image.format != "JPEG" or (size and image.size != size):
            raise ValueError("unexpected image format or size")
        return any(high > 3 for low, high in image.convert("RGB").getextrema())


def panorama_tile(params):
    for attempt in range(3):
        raw = get(PIXELS + "tile", params)
        if jpeg(raw, (512, 512)):
            return raw
    raise ValueError(f'black panorama tile at {params["zoom"]}/{params["x"]}/{params["y"]}')


def candidates(row, survey):
    original, nearby, current = [survey.get(k) for k in ("original", "verified_period_alternative", "default")]
    period = [item for item in (original, nearby, current) if item and item[1] and item[1] < "2013-09"]
    ids = [item[0] for item in period + [item for item in (original, nearby, current) if item]]
    ids.append(row["pano_id"].split("&")[0])
    return list(dict.fromkeys(pano_id for pano_id in ids if ID.fullmatch(pano_id)))


def complete_scene(pack, key, scene):
    folder = pack / "tiles" / key
    required = [folder / "preview.jpg", folder / "preview-tv.jpg"]
    for level in (2, 3):
        width, height = recommendation_tile_grid(scene["Data"], level)
        required.extend(folder / str(level) / str(x) / f"{y}.jpg"
                        for x in range(width) for y in range(height))
    return all(path.is_file() and jpeg(path.read_bytes()) for path in required)


def import_wayback(pack, archive, out, key):
    scene = archive["scenes"].get(key)
    if not scene:
        return None
    source = archive["report"][key]
    capture_date = scene["Data"]["image_date"]
    if capture_date and re.fullmatch(r"\d{4}-\d{2}", capture_date):
        capture_date += "-01" if capture_date < "2013-09" else "-30"
    if (source["status"] != "wayback" or
            not re.match(r"https://web\.archive\.org/web/\d{14}(?:id_)?/https?://", source["archive_url"]) or
            not capture_date or date.fromisoformat(capture_date) >= date(2013, 9, 18)):
        return None
    folder = pack / "tiles" / key
    data = scene["Data"]
    if (scene["cacheKey"] != key or (data["tile_width"], data["tile_height"]) != (512, 512) or
            not jpeg((folder / "preview.jpg").read_bytes())):
        raise ValueError(f"Invalid Wayback preview or metadata for {key}.")
    for level in (2, 3):
        width, height = recommendation_tile_grid(data, level)
        pixels = [jpeg((folder / str(level) / str(x) / f"{y}.jpg").read_bytes(), (512, 512))
                  for x in range(width) for y in range(height)]
        if not all(pixels):
            raise ValueError(f"Black Wayback panorama tiles for {key} at level {level}.")
    shutil.copytree(folder, out / key)
    return key, source, scene


def capture(out, key, row, spot, wayback_pack, archive, google, google_denied):
    if wayback_pack:
        archived = import_wayback(wayback_pack, archive, out, key)
        if archived:
            return archived
    if row.get("recovered_offline"):
        return key, {"status": "creator-recovery", "panorama": row["pano_id"]}, None
    if not google:
        return key, {"status": "no-verified-wayback"}, None
    shutil.rmtree(out / key, ignore_errors=True)
    failures = []
    for pano_id in candidates(row, row.get("google_survey", {})) + [None]:
        if google_denied.is_set():
            break
        folder = out / key
        try:
            scene = metadata(pano_id) if pano_id else metadata_nearby(spot["latsv"], spot["lngsv"])
            pano_id = scene["Location"]["panoId"]
            scene["Data"]["scene"] = spot["scene"]
            scene["Location"]["description"] = spot["name"].replace("\n", " / ")
            if scene.get("sourcePhoto"):
                # Old Google Street View IDs can now resolve to complete photo
                # spheres instead of the former tile service. Preserve the
                # provider's coordinates/links and derive only the local tiles.
                from build_heron_reef import render_tiles
                photo = scene["sourcePhoto"]
                raw = get(photo["url"])
                with Image.open(BytesIO(raw)) as image:
                    image.load()
                    if image.size != (photo["width"], photo["height"]):
                        raise ValueError("resolved photo dimensions differ from provider metadata")
                    render_tiles(image, folder, {"id": pano_id,
                                 "view": spot["yawsv"], "pitch": spot["pitch"],
                                 "heading": scene["Projection"]["pano_yaw_deg"]})
                scene["Data"].update(image_width=4096, image_height=2048)
                scene["cacheKey"] = key
                return key, {"status": "google-photo", "panorama": pano_id,
                             "resolved_photo": photo["id"], "source_url": photo["url"],
                             "date": scene["Data"]["image_date"], "links": len(scene["Links"])}, scene
            params = {"cb_client": "maps_sv.tactile", "panoid": pano_id}
            thumbnail = get(PIXELS + "thumbnail", dict(params, w=240, h=190,
                                                        yaw=spot["yawsv"], pitch=spot["pitch"]))
            if not jpeg(thumbnail):
                raise ValueError("black thumbnail")
            folder.mkdir(parents=True)
            (folder / "preview.jpg").write_bytes(thumbnail)
            television = get(PIXELS + "thumbnail", dict(params, w=340, h=251,
                                                         yaw=spot["yawsv"], pitch=spot["pitch"]))
            if not jpeg(television, (340, 251)):
                raise ValueError("black television thumbnail")
            (folder / "preview-tv.jpg").write_bytes(television)
            for level in (2, 3):
                width, height = recommendation_tile_grid(scene["Data"], level)
                for x in range(width):
                    column = folder / str(level) / str(x)
                    column.mkdir(parents=True)
                    for y in range(height):
                        tile = panorama_tile(dict(params, zoom=level, x=x, y=y))
                        (column / f"{y}.jpg").write_bytes(tile)
            scene["cacheKey"] = key
            return key, {"status": "google", "panorama": pano_id,
                         "date": scene["Data"]["image_date"], "links": len(scene["Links"])}, scene
        except (requests.RequestException, OSError, ValueError) as error:
            shutil.rmtree(folder, ignore_errors=True)
            failures.append({"pano_id": pano_id, "error": str(error).split(" for url:")[0]})
            if isinstance(error, requests.HTTPError) and error.response.status_code in (401, 403):
                google_denied.set()
    return key, {"status": "google-denied" if google_denied.is_set() else "unavailable",
                 "attempts": failures}, None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stock-v96", type=Path, required=True)
    parser.add_argument("--catalog", type=Path,
                        default=Path(__file__).resolve().parent / "payload/archive-locations.json")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--wayback-pack", type=Path, help="Verified Wayback panoramas with tiled imagery and provenance")
    parser.add_argument("--google-fallback", action="store_true", help="Try Google where offline storage is authorized")
    parser.add_argument("--preserved-responses", type=Path, help="Previously saved provider responses, keyed by request path")
    parser.add_argument("--resume", action="store_true", help="Reuse complete scenes in the output and retry missing locations")
    parser.add_argument("--include-travelers", action="store_true",
                        help="Also cache the 28 documented traveler arrival positions; does not restore encounter definitions")
    args = parser.parse_args()
    catalog = json.loads(args.catalog.read_text(encoding="utf-8"))["locations"]
    stock = args.stock_v96 / "content/app/HexagonRe/js/gm/resource/Recommend.json"
    recommendations = json.loads(stock.read_text(encoding="utf-8"))["spot"]
    if args.include_travelers:
        recommendations.extend(traveler_cache_spots(catalog))
    archive = None
    if args.wayback_pack:
        archive = json.loads((args.wayback_pack / "recommendations.json").read_text(encoding="utf-8"))
        if archive.get("version") != 1:
            raise ValueError("Unsupported Wayback cache.")
    scenes, report = {}, {}
    if args.resume:
        previous = json.loads((args.output / "recommendations.json").read_text(encoding="utf-8"))
        if previous.get("version") != 1:
            raise ValueError("Unsupported recommendation cache.")
        for spot in recommendations:
            key = spot["ID"]
            scene = previous["scenes"].get(key)
            if scene and complete_scene(args.output, key, scene):
                scenes[key] = scene
                report[key] = previous["report"][key]
    else:
        args.output.mkdir(parents=True, exist_ok=False)
    google_denied = Event()
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = [pool.submit(capture, args.output / "tiles", spot["ID"], catalog[spot["ID"]], spot,
                            args.wayback_pack, archive, args.google_fallback, google_denied)
                for spot in recommendations if spot["ID"] not in scenes]
        for job in jobs:
            key, status, scene = job.result()
            report[key] = status
            if scene:
                scenes[key] = scene
            print(key, status["status"], status.get("date") or "", flush=True)
    previews = {}
    if args.preserved_responses:
        responses = json.loads(args.preserved_responses.read_text(encoding="utf-8"))
        for spot in recommendations:
            key = spot["ID"]
            for pano_id in candidates(catalog[key], catalog[key].get("google_survey", {})):
                route = f'thumb/{pano_id}/240/190/{spot["yawsv"]}/{spot["pitch"]}'
                if not responses.get(route):
                    continue
                raw = base64.b64decode(responses[route], validate=True)
                if not jpeg(raw, (240, 190)):
                    continue
                folder = args.output / "previews"
                folder.mkdir(exist_ok=True)
                (folder / f"{key}.jpg").write_bytes(raw)
                previews[key] = {"panorama": pano_id, "source": "preserved-google-response", "request": route}
                break
    (args.output / "recommendations.json").write_text(json.dumps({
        "version": 1, "scenes": scenes, "previews": previews, "report": report,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
