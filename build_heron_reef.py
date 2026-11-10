#!/usr/bin/env python3
"""Build local Wii Street U tiles from the recovered Catlin survey imagery."""

import argparse
from io import BytesIO
import json
from math import atan2, cos, degrees, radians, sin
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parent
TURTLE_ID = "CWskcsTEZBNXaD8gG-zATA"
TURTLE_URL = (
    "https://lh3.googleusercontent.com/p/"
    "AF1QipMOcfZ0sPanwqBVgnIa5zlmoEHP2RP8y5xTdwaI=s0"
)
CREDIT = "© Underwater Earth / XL Catlin Seaview Survey"
TURTLE = {
    "id": TURTLE_ID, "lat": -23.442896, "lng": 151.906584,
    "heading": 282, "view": 343, "pitch": -16, "date": "2012-05",
    "description": "French Bommie, Heron Island",
}


def bearing(source, target):
    a, b = radians(source["lat"]), radians(target["lat"])
    d = radians(target["lng"] - source["lng"])
    return degrees(atan2(sin(d) * cos(b), cos(a) * sin(b) - sin(a) * cos(b) * cos(d))) % 360


def preview(image, yaw, pitch, width=240, height=190):
    focal = width / (2 * np.tan(np.radians(75 / 2)))
    x, y = np.meshgrid((np.arange(width) + .5 - width / 2) / focal,
                       (height / 2 - np.arange(height) - .5) / focal)
    p = radians(pitch)
    forward = cos(p) - y * sin(p)
    up = sin(p) + y * cos(p)
    lon = np.arctan2(x, forward) / (2 * np.pi) + .5 + yaw / 360
    lat = np.arctan2(up, np.hypot(x, forward)) / np.pi
    sx = (lon * image.width).astype(int) % image.width
    sy = np.clip(((.5 - lat) * image.height).astype(int), 0, image.height - 1)
    return Image.fromarray(np.asarray(image)[sy, sx])


def render_tiles(image, folder, point):
    if image.width != 2 * image.height or image.width < 2000:
        raise ValueError(f"Expected a full equirectangular image for {point['id']}.")
    folder.mkdir(parents=True)
    image = image.convert("RGB")
    preview(image, point["view"] - point["heading"], point["pitch"]).save(
        folder / "preview.jpg", quality=87
    )
    preview(image, point["view"] - point["heading"], point["pitch"], 340, 251).save(
        folder / "preview-tv.jpg", quality=87
    )
    for level in range(4):
        width = 512 << level
        panorama = image.resize((width, width // 2), Image.Resampling.LANCZOS)
        for x in range(width // 512):
            column = folder / str(level) / str(x)
            column.mkdir(parents=True)
            for y in range(max(1, width // 1024)):
                box = (x * 512, y * 512, (x + 1) * 512, (y + 1) * 512)
                panorama.crop(box).save(column / f"{y}.jpg", quality=85)


def read_image(url):
    with urlopen(url, timeout=30) as response:
        return Image.open(BytesIO(response.read()))


def scene_data(point, neighbors):
    heading = point["heading"] % 360
    credit = CREDIT + (" / Christophe Bailhache" if point["id"] == TURTLE_ID else "")
    return {
        "previewTV": True,
        "Location": {
            "panoId": point["id"], "lat": point["lat"], "lng": point["lng"],
            "country": "Australia", "region": "Queensland", "description": point["description"],
        },
        "Data": {
            "image_width": 4096, "image_height": 2048, "tile_width": 512, "tile_height": 512,
            "copyright": credit, "image_date": point["date"], "scene": 1, "info_level": 0,
        },
        "Projection": {
            "pano_yaw_deg": heading, "tilt_yaw_deg": 0, "tilt_pitch_deg": 0,
            "best_view_direction_deg": point["view"],
        },
        "Links": [
            {"panoId": target["id"], "yawDeg": round(bearing(point, target), 3),
             "scene": 1, "description": target["description"]}
            for target in neighbors
        ],
    }


def build(output, turtle_file, source_dir):
    route = json.loads((ROOT / "payload/heron-transect.json").read_text(encoding="utf-8"))
    for index, point in enumerate(route):
        point.update(id=f"wsu-heron-{point['frame']}", date="2012-11",
                     description="Heron Reef, Catlin transect 13-002", pitch=0)
        target = route[index + 1] if index + 1 < len(route) else route[index - 1]
        point["view"] = round(bearing(point, target), 3)
    if output.exists():
        raise ValueError("Choose a new output directory.")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".heron-reef-", dir=output.parent) as temporary:
        pack = Path(temporary) / "pack"
        scenes = {}
        if source_dir:
            turtle_file = source_dir / "French-Bommie-turtle-2012.jpg"
        with (Image.open(turtle_file) if turtle_file else read_image(TURTLE_URL)) as image:
            render_tiles(image, pack / "tiles" / TURTLE_ID, TURTLE)
        scenes[TURTLE_ID] = scene_data(TURTLE, [])
        for index, point in enumerate(route):
            url = ("https://grr-images-us.s3.amazonaws.com/13002/"
                   f"0{point['frame']}-still2.jpg")
            local = source_dir / "transect-13-002" / f"{point['frame']}.jpg" if source_dir else None
            with (Image.open(local) if local else read_image(url)) as image:
                render_tiles(image, pack / "tiles" / point["id"], point)
            neighbors = route[max(0, index - 1):index] + route[index + 1:index + 2]
            scenes[point["id"]] = scene_data(point, neighbors)
        (pack / "reef.json").write_text(json.dumps({
            "version": 1, "dive": route[0]["id"], "scenes": scenes,
        }, ensure_ascii=False) + "\n", encoding="utf-8")
        pack.rename(output)
    print(f"Prepared the original turtle panorama and {len(route)} Heron Reef survey stops in {output}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    sources = parser.add_mutually_exclusive_group()
    sources.add_argument("--turtle-file", type=Path, help="Use an existing local copy of the turtle panorama")
    sources.add_argument("--source-dir", type=Path, help="Read all original images from a local source archive")
    args = parser.parse_args()
    build(args.output, args.turtle_file, args.source_dir)


if __name__ == "__main__":
    main()
