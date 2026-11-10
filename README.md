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
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD/plugin:/src" wii-street-u-sdk
```

The build writes `plugin/WiiStreetU-Direct.wps`. A regular devkitPPC environment with WUT, WUPS, WUMS, libcurlwrapper and libcontentredirection can also build it with `make -C plugin`.

[Location events](LOCATION-EVENTS.md) lists the 96 recommendation cues and their capture availability. [Mysterious Travelers research](MYSTERIOUS-TRAVELERS.md) lists the 28 reported destinations and separates verified panorama imagery from encounter data still missing.
