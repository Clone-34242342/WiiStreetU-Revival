# Add or update offline imagery

The ready-to-copy ZIPs include a complete SD card layout. Extract `wiiu` to the root of the SD card. Launch the installed Wii Street U v144 through Aroma with SDCafiine and select **Wii Street U Revival**.

Offline data updates go in the existing **Wii Street U Revival** SDCafiine folder. A compatible prepared data pack can be installed without replacing the Aroma plugin or running Python on the console.

| Game region | Folder under `wiiu/sdcafiine` |
| --- | --- |
| North America | `0005000010132000` |
| Europe | `0005000010132100` |
| Japan | `000500001012D300` |

Close Wii Street U first and back up the existing data folders. In your region's folder, open `Wii Street U Revival/content/app/HexagonRe_for_1.0j`. Copy each prepared folder below into it as a unit, then relaunch Wii Street U.

| Folder | Files the game uses |
| --- | --- |
| `records-map-2025` | 16 EOX Sentinel-2 cloudless 2025 world tiles at zoom 2, named x-y.jpg. Missing or unreadable tiles fall back to the network individually. |
| `offline-reef` | `reef.js` and `tiles/` for the underwater panoramas and walking links |
| `recommendation-cache` | `scenes.js`, `tiles/` and optional `previews/` for arrivals and recommendation cards |
| `location-metadata` | `metadata.js` for panorama coordinates and links |

The JavaScript catalogs and image files must come from the same prepared pack. Adding a loose JPEG does not add a location. A new recommendation card also needs an entry in `js/gm/resource/Recommend.json`. Cached Traveler arrivals use their documented locations and require no recommendation card.

For pack authors, the source inputs are `reef.json`, `recommendations.json`, or `metadata.json` plus the associated files. The corresponding installer options in [the source setup guide](README.md) validate and convert them into the folders above. Publish the generated folders as data updates for existing installations. Use a complete regional layout update if you also change the title's recommendation catalog.

## Records map imagery

EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2025)

The 16 JPEGs in `records-map-2025` are unmodified zoom 2 tiles from the [EOX service](https://cloudless.eox.at/license-non-commercial), licensed separately under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). These are replacement images for the revival.
