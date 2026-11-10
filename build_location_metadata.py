#!/usr/bin/env python3
"""Cache original provider metadata for saved arrival panoramas and their links."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import json
from pathlib import Path

from build_recommend_cache import ID, metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True, help="Prepared recommendation/traveler image cache")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--include-neighbors", action="store_true", help="Also cache immediate linked panorama metadata, without downloading their images")
    args = parser.parse_args()
    image_cache = json.loads((args.cache / "recommendations.json").read_text())
    seeds = image_cache["scenes"].values()
    ids = {scene["Location"]["panoId"] for scene in seeds}
    if args.include_neighbors:
        ids.update(link["panoId"] for scene in seeds for link in scene["Links"])
    if not all(ID.fullmatch(pano_id) for pano_id in ids):
        raise ValueError("Invalid panorama ID in source cache")
    args.output.mkdir(parents=True, exist_ok=True)
    raw = args.output / "raw"
    raw.mkdir(exist_ok=True)
    manifest = args.output / "metadata.json"
    data = json.loads(manifest.read_text()) if manifest.exists() else {
        "version": 1, "scenes": {}, "report": {}, "source": "Google panorama metadata",
    }
    if data.get("version") != 1:
        raise ValueError("Unsupported metadata cache")

    def capture(pano_id):
        try:
            scene = metadata(pano_id, raw / (pano_id + ".json"))
            return pano_id, scene, {"status": "available", "retrieved_at": datetime.now(timezone.utc).isoformat()}
        except Exception as error:
            return pano_id, None, {"status": "unavailable", "error": str(error).split(" for url:")[0]}

    print(f"Metadata targets: {len(ids)}, previously cached: {len(ids.intersection(data['scenes']))}", flush=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = [pool.submit(capture, pano_id) for pano_id in sorted(ids) if pano_id not in data["scenes"]]
        for job in as_completed(jobs):
            pano_id, scene, report = job.result()
            if scene is not None:
                data["scenes"][pano_id] = scene
            data["report"][pano_id] = report
            temporary = manifest.with_suffix(".tmp")
            temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
            temporary.replace(manifest)
            print(pano_id, report["status"], len(data["scenes"]), flush=True)


if __name__ == "__main__":
    main()
