# Wii Street U Revival

Runs the recovered Wii Street U interface on Aroma and supplies live Street View, maps, search, weather, and elevation from the Wii U itself.

## Wii U setup

Download the ZIP for **Japan**, **Europe**, or **North America** from [Releases](../../releases). It contains the Aroma plugin, patch data and setup script.

You need Aroma with SDCafiine, an extracted **v144** copy of Wii Street U for your region, and a clean extracted **North American v96** copy for the older client scripts. The v144 release fetched those scripts from Nintendo's retired CDN. The installer uses both dumps locally.

```sh
python3 prepare.py --stock-v96 /path/to/v96 --title /path/to/v144 --output ./sd-layout
```

Copy the generated `sd-layout/wiiu` directory to the root of the SD card. Launch the installed regional game and select **Wii Street U Revival** in SDCafiine.

In Aroma's plugin settings, **Historical event imagery** is on by default. It applies to known recommendation and Traveler locations, including their previews. Turn it off to use Google's default capture. Relaunch Wii Street U after changing the setting.

**Prefer pre-v96 Google imagery** currently uses September 18, 2013, the Balance Board update date, as its cutoff. Its correspondence to raw title version 96 remains unverified. The game tries the newest qualifying nearby capture and falls back to the normal result if it cannot load one. A September 2013 capture needs a day earlier than the 18th to qualify. Installed offline panoramas take priority. The option is off by default and is read when the game starts. [Nintendo's update history](https://www.nintendo.co.jp/wiiu/whxj/softupdateinfo/index.html)

### Optional offline Heron Reef dive

Run `python3 build_heron_reef.py --output ./heron-reef` with Pillow and NumPy to download and tile the survey imagery. Add `--offline-reef ./heron-reef` to the installer command. For an entirely local rebuild, pass the preserved source directory to the builder with `--source-dir`.

The original **Great Barrier Reef** recommendation opens the standalone 2012 turtle panorama from the SD card. The **Heron Reef survey dive (offline)** recommendation opens a separate 52-stop Catlin transect about 6.6 km east of the turtle. Use the normal Street View arrows to move along the transect. The Catlin source images include a visible triangle in some views. Panorama previews and tiles are local. Other places, map layers, search and weather still use their usual services. [Recovery sources and credits](LOCATION-EVENTS.md#heron-island-recovery)

### Optional recommendation cache

Add `--recommendation-cache /path/to/cache` to the installer to load cached previews and one arrival panorama per included recommendation. Cached cards appear while online requests are pending. Packs can include separate GamePad and TV previews at Nintendo's original sizes. The panorama retains its recorded walking links. Uncached destinations use the live service.

`build_recommend_cache.py` accepts a tiled `--wayback-pack` with capture dates and an Archive.org replay URL per scene. It selects verified imagery from before September 18, 2013 first. The `--google-fallback` option is for imagery you are authorized to store offline. Use `--resume` to retain complete scenes and retry missing locations. The generated report records which scenes could be included. Add `--include-travelers` to cache arrival imagery at the 28 documented traveler positions as well. This does not restore their missing encounter definitions or add recommendation cards.

### Full and smaller local data bundles

From the current source checkout, run:

```sh
python3 build_offline_bundle.py --reef /path/to/heron-reef --cache /path/to/cache --metadata /path/to/metadata --output ./offline-bundles
```

The full bundle retains all preserved arrivals. The essential bundle keeps the reef pack, Apo Island and the historical Hanauma alternative, plus GamePad/TV previews for the other recommendations. Use the current source installer for its preview-only TV support. Add `--essential-scene Sxxx` to retain another known unavailable location. These bundles are created locally and contain surviving Google/survey files; they are not complete Internet Archive recoveries.

| Region | Title ID |
| --- | --- |
| Japan | `000500001012D300` |
| Europe | `0005000010132100` |
| North America | `0005000010132000` |

The regional installers were tested against all three title dumps. The Japanese and European packages still need a console playthrough. The plugin uses live imagery endpoints whose availability can change.

## Build the plugin

The same plugin recognizes all three titles.

```sh
docker build -t wii-street-u-sdk plugin
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/src" wii-street-u-sdk
```

The build writes `plugin/WiiStreetU-Direct.wps`. A regular devkitPPC environment with WUT, WUPS, WUMS, libcurlwrapper and libcontentredirection can also build it with `make -C plugin`.

[Location events](LOCATION-EVENTS.md) lists the 96 recommendation cues and their capture availability. [Mysterious Travelers research](MYSTERIOUS-TRAVELERS.md) lists the 28 reported destinations and separates verified panorama imagery from encounter data still missing.

The direct canvas Guide renderer and native static-map JPEG export are currently Cemu tests. The normal Wii U adapter keeps its existing drawing path. These changes have not been verified on hardware.

The v0.4.10 queue fix prioritizes movement metadata and initial panorama tiles over detail downloads. It is built and tested locally; verification on a freshly loaded Wii U plugin is pending.

To cache the full provider metadata and the next road connections, run `build_location_metadata.py --cache /path/to/cache --output /path/to/metadata --include-neighbors`, then pass `--location-metadata /path/to/metadata` to the installer. Linked panorama images continue to load from Google unless separately cached.

The native stick/gyro handoff fix passed a live Cemu WASD test and user verification, but jitter was subsequently reported on Wii U with v0.4.10 loaded. The v0.4.11 installer also handles SphereView loaded before plugin startup and reports patch application; a fresh hardware retest is pending. It uses the game’s one-shot alignment reset for instant realignments. The plugin also includes the sprite-reference initialization fix, so a separate sprite test plugin is unnecessary. Hardware testing of the new combined build is pending. `patch_native.py` can patch a separate local RPL copy for Cemu after checking code signatures and checksums.

The v0.4.12 hardware test captured a startup fault in the installer’s `DCInvalidateRange` on protected renderer text. v0.4.13 uses the kernel-copy/flush/instruction-invalidate sequence instead. Hardware retesting remains pending; the earlier Cemu tests did not reproduce this memory-protection fault.

Developer check on Linux: `python3 tests/check_native_runtime.py`. This exercises the actual native installer with mocked loader/cache APIs; it does not establish hardware cache behavior.

The movement-loading script limits tile requests to three, permits one background detail fetch, and retains the original 30-second tile timeout. Canceled queued work is removed and completed tiles are reused. Run `node tests/tile_request_queue.js` and `node tests/tile_loader_cancel.js /path/to/prepared/app/js/gm/data/TileLoader.js` for the loader checks. Hardware testing of this script update is pending.
