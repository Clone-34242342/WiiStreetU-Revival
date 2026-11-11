# Wii Street U Revival

Runs the recovered Wii Street U interface on Aroma and supplies live Street View, maps, search, weather, and elevation from the Wii U itself.

## Wii U setup

Download the ZIP for your installed game region.

| Game region | Standard | Archive | Update |
| --- | --- | --- | --- |
| North America | [Standard](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Standard-USA.zip) | [Archive](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Archive-USA.zip) | [Update](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Update-USA.zip) |
| Europe | [Standard](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Standard-EUR.zip) | [Archive](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Archive-EUR.zip) | [Update](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Update-EUR.zip) |
| Japan | [Standard](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Standard-JPN.zip) | [Archive](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Archive-JPN.zip) | [Update](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-Update-JPN.zip) |

- **Standard** includes the underwater panoramas and offline previews for all 96 Nintendo recommendations.
- **Archive** adds cached arrivals for all 96 recommendations and all 28 documented Traveler sites. Some locations use replacement imagery.
- **Update** refreshes the plugin and interface files on an existing November 11 Standard or Archive install and keeps the imagery and audio already on the SD card.

### Install Standard or Archive

1. Have Wii Street U **v144**, Aroma, and SDCafiine installed.
2. Extract the ZIP and copy its `wiiu` folder to the root of your SD card. Merge it with the existing `wiiu` folder if prompted.
3. Launch Wii Street U and select **Wii Street U Revival** in SDCafiine.

### Update an existing SD install

Close Wii Street U. Extract the Update ZIP and merge its `wiiu` folder into the SD card root, allowing matching files to be replaced. Keep the existing imagery and audio folders. This Update requires a November 11 Standard or Archive install. A fresh install already has the same runtime files.

See [offline data updates](OFFLINE-DATA.md) to add imagery separately.

## Python setup for debugging

Classic Python ZIPs (169 KiB each) for [North America](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-v0.4.8-USA.zip) · [Europe](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-v0.4.8-EUR.zip) · [Japan](https://github.com/Littlemac123/WiiStreetU-Revival/releases/download/sd-packs-regional-2026-11-11/Wii-Street-U-Revival-v0.4.8-JPN.zip).

The regional source ZIPs contain the Aroma plugin, patch data, and setup script. The [v0.4.13 Python packages](https://github.com/Littlemac123/WiiStreetU-Revival/releases/tag/v0.4.13) are also available. Follow the instructions included with the ZIP you choose.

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

To cache the full provider metadata and the next road connections, run `build_location_metadata.py --cache /path/to/cache --output /path/to/metadata --include-neighbors`, then pass `--location-metadata /path/to/metadata` to the installer. Linked panorama images continue to load from Google unless separately cached.

The v0.4.13 native sprite-initialization and camera-alignment patches were readback-verified on a North American Wii U. Street View started, panoramas rendered, and the user confirmed joystick snapback was gone. The patch runs before the renderer entry point using cache operations compatible with protected code memory. A separate sprite test plugin is unnecessary. `patch_native.py` applies the same version-checked fixes to a separate local RPL copy for Cemu.

Developer check on Linux: `python3 tests/check_native_runtime.py`. This exercises the actual native installer with mocked loader/cache APIs; it does not establish hardware cache behavior.

The movement-loading script limits tile requests to three, permits one background detail fetch, and retains the original 30-second tile timeout. Canceled queued work is removed and completed tiles are reused. Run `node tests/tile_request_queue.js` and `node tests/tile_loader_cancel.js /path/to/prepared/app/js/gm/data/TileLoader.js` for the loader checks. Hardware testing of this script update is pending.

## Publishing updates

Build and verify all three formats from the release being published. Attach a Standard, Archive, and small Update ZIP for each game region, alongside the regional Python setup ZIPs, on the same GitHub release. State which existing installations the update supports. Include every file changed since that baseline, including new artwork or audio when required. Build the Python packages for North America, Europe, and Japan so the small packages stay useful for debugging and updates. Update the download links after the release assets are available.
