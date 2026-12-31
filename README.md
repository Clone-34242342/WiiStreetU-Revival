# Wii Street U Revival

Wii Street U is a way to explore Street View on a Wii U. The TV can show a map while you look around on the GamePad, and the Wii Balance Board lets you walk between panoramas. Revival brings back the Wii U app and connects it to live imagery, maps, search, weather, and elevation. Once it’s installed, you can run it directly on the console.

## Download and install

You’ll need Wii Street U **v144**, Aroma, and SDCafiine. Pick the download for the region of your installed game.

| Game region | Full Archive |
| --- | --- |
| United States | [USA ZIP](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/latest/download/Wii-Street-U-Revival-Archive-USA.zip) |
| Europe | [EUR ZIP](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/latest/download/Wii-Street-U-Revival-Archive-EUR.zip) |
| Japan | [JPN ZIP](https://github.com/Clone-34242342/WiiStreetU-Revival/releases/latest/download/Wii-Street-U-Revival-Archive-JPN.zip) |

Each archive includes the full regional overlay, the Aroma plugin, and offline imagery for the recommended spots and documented Mysterious Traveler locations. A few spots use replacement imagery.

Extract the ZIP and merge its `wiiu` folder into the root of your SD card. If you’re updating, close Wii Street U first, allow matching files to be replaced, and reload Aroma so it picks up the new plugin. Launch the game and choose **Wii Street U Revival** in SDCafiine.

Both normal and debug Aroma are included. For extra imagery or a separate cache update, see [Offline data](OFFLINE-DATA.md).

## Using Revival

Press **A** at startup for GamePad mode or **X** for Wii Balance Board mode. While exploring, press **L** for the map. Tap a spot on the GamePad map to center the magnifier there, then use **Go here** when a panorama is available.

**Auto-enter Street View** skips the opening location banner and GamePad tutorials on the first Street View entry with the setting enabled. With the setting off, the usual prompts remain. Later destinations keep their location banners.

The **Street View Guide** uses Google's coverage image, with panorama links as a fallback at zoom 17 and above. On both screens, isolated photo dots appear progressively from zoom 17 after both preview tiles decode. Tap a verified dot or center it and press A to open its exact panorama. Dotted Photo Paths are excluded from the guide. The guide checks candidates near the center first and reuses successful Photo Sphere checks for up to five minutes. Some photos may be missing, and higher-resolution tiles can still fail. Update the Aroma plugin and overlay together.

**Hardware testing in progress.** Some Wii U systems report a certificate failure when looking up panoramas. The plugin retries through an alternate Google connection while verifying the original hostname. Street selection can also use nearby road coverage. The alternate connection succeeded during Wii U testing. Populating a dense map can still take time.

For the underwater tour, choose **Great Barrier Reef** for the original turtle panorama or **Heron Reef survey dive (offline)** to move through 52 linked survey stops. The two recommendations open different parts of the reef. [Recovery notes and credits](LOCATION-EVENTS.md#heron-island-recovery)

### Aroma settings

- **Original Game Asset Menus** is off by default, which loads the later menus with Route View and Slideshow. Turn it on to use the legacy menus. Relaunch Wii Street U after changing it.
- **Initial Panorama Detail** and **Sharpen Panorama To** default to **2** and **3**. Try initial level **1** if uncached steps feel slow. **Gradual Sharpening** is off by default. When enabled, it displays the levels in between. These settings can be changed while the app runs. [Panorama detail and GamePad zoom](PANORAMA-DETAIL.md)
- **TV Street View Coverage** and **TV Map and Satellite** are on by default. Both can be disabled in the plugin settings.
- **Detailed logging** is off by default.
- **Historical event imagery** is on by default for known recommendation and Traveler locations. **Prefer pre-v96 Google imagery** is on by default. When enabled, it looks for captures before the September 18, 2013 Balance Board update. The link between that date and raw title version 96 is still unverified. Offline panoramas take priority. Relaunch after changing either setting. [Nintendo’s update history](https://www.nintendo.co.jp/wiiu/whxj/softupdateinfo/index.html)

The USA, EUR and JPN v144 games have all run on a North American Wii U. The European game was tested with both standard SDCafiine and Cake. The latest Photo Sphere scheduling changes passed local tests. A matched console timing comparison is still pending.

## Build or debug locally

Use a clean North American v96 dump for the original client scripts and a v144 dump for your target region. The v144 app originally downloaded those scripts from Nintendo’s CDN. The installer reads both dumps locally.

```sh
python3 prepare.py --stock-v96 /path/to/v96 --title /path/to/v144 --output ./sd-layout
```

For the restored server-era menus in any of the three regions, add
`--recovered-catalog /path/to/resource/data.json` and
`--recovered-menu-css /path/to/css/network.css` from your local SaveMii
cache. Leave **Original Game Asset Menus** off and relaunch to load the later
templates and catalog. See [the restoration audit](NINTENDO-FEATURE-AUDIT.md)
for the recovered features and remaining gaps.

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

For local checks, run `python3 tests/check_native_runtime.py`, `node tests/tile_request_queue.js`, `node tests/route_playback.js`, and `node tests/records_persistence.js`. The tile loader cancellation check also takes the path to the prepared app’s `js/gm/data/TileLoader.js`. In the custom Cemu adapter, `CEMU_WII_STREET_U_RESTORED_MENUS=1` enables the later menus.

Publish three full Archive ZIPs per release, one each for the United States, Europe, and Japan. Use the filenames in the download table so the latest links continue to work.

## Research and credits

- [Original North American SaveMii backup](research/original-save/README.md) includes the unmodified save files and cached Nintendo menu resources in a ZIP for research.
- [Location events](LOCATION-EVENTS.md) records recommendation cues, imagery sources, and the underwater recovery.
- [Mysterious Travelers](MYSTERIOUS-TRAVELERS.md) lists documented destinations and what we know about the encounters.
- [Nintendo feature audit](NINTENDO-FEATURE-AUDIT.md) tracks which original features are working and what’s still missing.
