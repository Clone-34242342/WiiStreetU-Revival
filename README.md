# Wii Street U Revival

Wii Street U is a way to explore Street View on a Wii U. The TV can show a map while you look around on the GamePad, and the Wii Balance Board lets you walk between panoramas. Revival brings back the Wii U app and connects it to live imagery, maps, search, weather, and elevation. Once it’s installed, you can run it directly on the console.

## Download and install

You’ll need Wii Street U **v144**, Aroma, and SDCafiine. Pick the download for the region of your installed game. The latest recovered complete release is **v0.4.16**.

| Game region | Standard | Archive | Update |
| --- | --- | --- | --- |
| North America | [Standard](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Standard-USA.zip) | [Archive](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Archive-USA.zip) | [Update](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Update-USA.zip) |
| Europe | [Standard](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Standard-EUR.zip) | [Archive](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Archive-EUR.zip) | [Update](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Update-EUR.zip) |
| Japan | [Standard](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Standard-JPN.zip) | [Archive](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Archive-JPN.zip) | [Update](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Update-JPN.zip) |

- **Standard** is the usual download. It includes the underwater panoramas and offline previews for Nintendo’s 96 recommended spots.
- **Archive** also includes an arrival panorama for each recommended spot and each of the 28 documented Mysterious Traveler locations. A few spots use replacement imagery.
- **Update** is the small download for anyone who already installed the v0.4.15 Standard or Archive pack. Your existing offline imagery stays on the card.

Extract the ZIP and merge its `wiiu` folder into the root of your SD card. If you’re updating, close Wii Street U first, allow matching files to be replaced, and reload Aroma so it picks up the new plugin. Launch the game and choose **Wii Street U Revival** in SDCafiine.

Both normal and debug Aroma are included. For extra imagery or a separate cache update, see [Offline data](OFFLINE-DATA.md).

## Using Revival

Press **A** at startup for GamePad mode or **X** for Wii Balance Board mode. While exploring, press **L** for the map. Tap a spot on the GamePad map to center the magnifier there, then use **Go here** when a panorama is available.

The **Street View Guide** shows the coverage Google supplies for the area. Close-up road coverage can fall back to a separate Google data source. Some areas may still be blank if Google refuses an overview tile, and a visible photo-sphere dot may point to imagery the game cannot open.

For the underwater tour, choose **Great Barrier Reef** for the original turtle panorama or **Heron Reef survey dive (offline)** to move through 52 linked survey stops. The two recommendations open different parts of the reef. [Recovery notes and credits](LOCATION-EVENTS.md#heron-island-recovery)

### Aroma settings

- **Original Game Asset Menus** is on by default. Turn it off to try the later menu recreation, Route View, and Slideshow. Relaunch Wii Street U after changing it.
- **Initial Panorama Detail** and **Sharpen Panorama To** default to **2** and **3**. Try initial level **1** if uncached steps feel slow. **Gradual Sharpening** displays the levels in between. These settings can be changed while the app runs. [Panorama detail and GamePad zoom](PANORAMA-DETAIL.md)
- **TV Street View Coverage** and **TV Map and Satellite** are on by default. Both can be disabled in the plugin settings.
- **Historical event imagery** is on by default for known recommendation and Traveler locations. **Prefer pre-v96 Google imagery** is off by default. When enabled, it looks for captures before the September 18, 2013 Balance Board update. The link between that date and raw title version 96 is still unverified. Offline panoramas take priority. Relaunch after changing either setting. [Nintendo’s update history](https://www.nintendo.co.jp/wiiu/whxj/softupdateinfo/index.html)

North American hardware has been used for gameplay tests. European v144 displayed a live Street View panorama in Cemu with the Revival Aroma plugin. Japanese v144 booted with the same plugin, delivered live map tiles, and displayed Japanese text after the Wii U system fonts were installed in the test profile. Both Cemu tests applied the regional content overlay to a temporary title copy. European and Japanese installs through SD Cafiine on physical hardware are still pending.

## Build or debug locally

The ready-to-copy ZIPs are all you need for a normal install. The Python packages are for preparing your own layout or working on the patch. [North America](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Python-USA.zip) · [Europe](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Python-EUR.zip) · [Japan](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/download/v0.4.16/Wii-Street-U-Revival-v0.4.16-Python-JPN.zip)

Use a clean North American v96 dump for the original client scripts and a v144 dump for your target region. The v144 app originally downloaded those scripts from Nintendo’s CDN. The installer reads both dumps locally.

```sh
python3 prepare.py --stock-v96 /path/to/v96 --title /path/to/v144 --output ./sd-layout
```

Merge the generated `sd-layout/wiiu` folder into the SD card. To reuse a local imagery bundle, add `--data-pack /path/to/offline-bundle.zip`. The same imagery bundle works across regions. The [offline data guide](OFFLINE-DATA.md) covers preparing reef imagery, recommendation previews, panorama metadata, and neighboring links.

The plugin is shared by all three regions. To build it with Docker:

```sh
docker build -t wii-street-u-sdk plugin
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/src" wii-street-u-sdk
```

The output is `plugin/WiiStreetU-Direct.wps`. You can also run `make -C plugin` with devkitPPC, WUT, WUPS, WUMS, libcurlwrapper, libcontentredirection, and the `ppc-libpng` and `ppc-zlib` portlibs.

| Region | Title ID |
| --- | --- |
| North America | `0005000010132000` |
| Europe | `0005000010132100` |
| Japan | `000500001012D300` |

For local checks, run `python3 tests/check_native_runtime.py`, `node tests/tile_request_queue.js`, and `node tests/route_playback.js`. The tile loader cancellation check also takes the path to the prepared app’s `js/gm/data/TileLoader.js`. In the custom Cemu adapter, `CEMU_WII_STREET_U_RESTORED_MENUS=1` enables the later menus.

When publishing an update, put the regional Standard, Archive, Update, and Python ZIPs on the same release. Check the Update against both supported SD packs and state which release users need to have installed.

## Research and credits

- [Location events](LOCATION-EVENTS.md) records recommendation cues, imagery sources, and the underwater recovery.
- [Mysterious Travelers](MYSTERIOUS-TRAVELERS.md) lists documented destinations and what we know about the encounters.
- [Nintendo feature audit](NINTENDO-FEATURE-AUDIT.md) tracks which original features are working and what’s still missing.
