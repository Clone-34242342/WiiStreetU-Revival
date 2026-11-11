#!/usr/bin/env python3
"""Package preserved imagery locally, with full and essential cache profiles."""
import argparse
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import shutil
from zipfile import ZipFile, ZIP_DEFLATED

from PIL import Image
from build_recommend_cache import complete_scene


def image_size(path, size):
    with Image.open(path) as image:
        image.load()
        if image.format != "JPEG" or image.size != size:
            raise ValueError(f"Invalid preview: {path}")


def build(reef, cache, metadata, output, essential_ids):
    if output.exists():
        raise ValueError("Choose a new output directory.")
    manifest = json.loads((cache / "recommendations.json").read_text())
    reef_manifest = json.loads((reef / "reef.json").read_text())
    if manifest.get("version") != 1 or reef_manifest.get("version") != 1:
        raise ValueError("Unsupported source cache.")
    missing = essential_ids - manifest["scenes"].keys()
    if missing:
        raise ValueError(f"Essential scenes not present: {sorted(missing)}")
    for key, scene in manifest["scenes"].items():
        if not complete_scene(cache, key, scene):
            raise ValueError(f"Incomplete source scene: {key}")
        image_size(cache / "tiles" / key / "preview.jpg", (240, 190))
        image_size(cache / "tiles" / key / "preview-tv.jpg", (340, 251))
    output.mkdir(parents=True)
    reports = []
    for profile in ("full", "essential"):
        root = output / profile
        shutil.copytree(reef, root / "offline-reef")
        shutil.copytree(metadata, root / "location-metadata")
        if profile == "full":
            shutil.copytree(cache, root / "recommendation-cache")
            selected = manifest
        else:
            target = root / "recommendation-cache"
            selected = {"version": 1, "scenes": {}, "previews": {}, "report": {}}
            for key, scene in manifest["scenes"].items():
                if key in essential_ids:
                    shutil.copytree(cache / "tiles" / key, target / "tiles" / key)
                    selected["scenes"][key] = deepcopy(scene)
                    selected["report"][key] = deepcopy(manifest["report"][key])
                elif key.startswith("S"):
                    previews = target / "previews"
                    previews.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(cache / "tiles" / key / "preview.jpg", previews / f"{key}.jpg")
                    shutil.copyfile(cache / "tiles" / key / "preview-tv.jpg", previews / f"{key}-tv.jpg")
                    selected["previews"][key] = {
                        "panorama": scene["Location"]["panoId"], "tv": True,
                        "source": "preserved-full-cache-preview",
                    }
            (target / "recommendations.json").write_text(json.dumps(selected, ensure_ascii=False, indent=2) + "\n")
        notes = ("These are locally preserved surviving Google and survey images. "
                 "They are not complete Internet Archive recoveries.\n"
                 "The Heron survey route contains authentic source triangle masks. "
                 "The original turtle panorama is a separate site. "
                 "S113 uses a September 2012 alternative about 33 metres from the original.\n\n"
                 "Install using the latest source setup script, adding:\n"
                 "  --offline-reef /path/to/offline-reef\n"
                 "  --recommendation-cache /path/to/recommendation-cache\n"
                 "  --location-metadata /path/to/location-metadata\n\n")
        if profile == "essential":
            notes += ("Essential profile: all preserved reef scenes, the selected underwater arrivals, "
                      "and both original preview sizes for every cached recommendation. "
                      "Other arrival images load online. Missing Google locations beyond those "
                      "already documented are not assumed recovered.\n")
        else:
            notes += "Full profile: all currently preserved arrival images, previews and metadata.\n"
        (root / "README.txt").write_text(notes)
        files = sorted(p for p in root.rglob("*") if p.is_file())
        integrity = [{"path": p.relative_to(root).as_posix(), "bytes": p.stat().st_size,
                      "sha256": sha256(p.read_bytes()).hexdigest()} for p in files]
        (root / "files.json").write_text(json.dumps(integrity, indent=2) + "\n")
        archive = output / f"Wii-Street-U-offline-{profile}.zip"
        with ZipFile(archive, "w", ZIP_DEFLATED, compresslevel=6) as zipfile:
            for p in sorted(root.rglob("*")):
                if p.is_file():
                    zipfile.write(p, p.relative_to(root).as_posix())
        with ZipFile(archive) as zipfile:
            if zipfile.testzip() is not None:
                raise ValueError(f"Corrupt archive: {archive}")
        reports.append({"profile": profile, "google_scenes": len(selected["scenes"]),
                        "preview_only_recommendations": len(selected.get("previews", {})),
                        "reef_scenes": len(reef_manifest["scenes"]),
                        "unpacked_bytes": sum(p.stat().st_size for p in root.rglob("*") if p.is_file()),
                        "archive_bytes": archive.stat().st_size,
                        "sha256": sha256(archive.read_bytes()).hexdigest(), "archive": str(archive)})
    (output / "bundles.json").write_text(json.dumps(reports, indent=2) + "\n")
    return reports


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reef", required=True, type=Path)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--essential-scene", action="append", default=[],
                        help="Additional recommendation scene to retain fully in the smaller bundle")
    args = parser.parse_args()
    print(json.dumps(build(args.reef, args.cache, args.metadata, args.output,
                           {"S049", "S113", *args.essential_scene}), indent=2))
