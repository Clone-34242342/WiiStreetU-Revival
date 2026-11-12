# Panorama detail on Wii U

**Initial Panorama Detail** is the tile level used when a new live panorama first appears. **Sharpen Panorama To** is the detail requested once you stop moving. Nintendo's defaults are 2 and 3. Level 1 is useful for faster uncached walking. A completed level-2 neighbor can still appear immediately at level 2. An offline arrival uses the levels available in its SD pack.

The settings appear at the top of the Aroma plugin menu. Changes take effect in the running app. Initial detail applies to the next panorama. Changing the sharpening target also updates the current panorama when it is idle, within the levels it supports. If the target is lower than the initial view, the app keeps the initial view.

**Gradual Sharpening** defaults to Off. Turn it on to show every intermediate tile level before requesting the next. With an initial level of 1 and a target of 3, the app shows 1 → 2 → 3. The loader allows one background sharpening tile at a time and prioritizes tiles needed for movement. If you move away, pending sharpening for the previous stop is canceled. Intermediate levels can improve the view sooner on a slow connection and use additional data if you stay long enough to reach the final level.

With Gradual Sharpening off, the app still respects the panorama's maximum tile level. For example, 1 → 3 becomes 1 → 2 when the provider offers only level 2. If a requested sharper tile set fails, the app tries the next available lower level and keeps the panorama visible while it loads.

**TV Street View Coverage** controls the blue lines on the TV map and the road line in the TV panorama independently of the GamePad guide. **TV Map and Satellite** turns off the TV map tile requests and uses the panorama on the TV in ordinary Street View. Both options default to On.

## GamePad zoom

The GamePad screen is 854 × 480. Nintendo's original right-stick zoom narrows the view across its camera's 30-to-10 field-of-view setting. At a narrower view, fewer source pixels span the same 854 output pixels. Higher-detail tiles can therefore help more when zoomed in. [Nintendo's Wii U manual](https://support.nintendo.com/jp/wiiu/pdf/wiiu_emanual.pdf)

For the September 2026 Market Street capture used in Cemu, the source was 16,384 pixels wide. The following is a center-view sampling estimate. Panorama projection, tilt, compression, and source sharpness affect what is visible.

| Tile level | Panorama width | Horizontal span containing about 854 source pixels | GamePad use |
| --- | ---: | ---: | --- |
| 2 | 2,048 px | 150° | Initial view |
| 3 | 4,096 px | 75° | Good default for normal, wide viewing |
| 4 | 8,192 px | 38° | Can help in wide views with fine detail and is more useful when zoomed in |
| 5 | 16,384 px | 19° | Most useful at tight zoom if the source has extra detail and the renderer can load it |

These are estimates from the pixel budget and the original zoom controls. They do not establish a hard cutoff for what a player can distinguish on a physical GamePad.

## Cemu results

Google provides Street View tiles at levels 0–5. The September 2026 Market Street imagery returned valid level-4 and level-5 tiles. Cemu displayed level 4 on that street after loading 128 tiles. The level-5 test loaded all 512 JPEGs from a temporary local copy of the same provider imagery. The stock native cache decoded 170 and never enabled the level-5 view. Revival reserves cache space for the current view and falls back to the highest level that fits its 128-tile detail budget. Selecting 5 on that capture therefore uses level 4. These results are from Cemu. The new settings and higher detail still need a physical console test. [Google's Street View tile documentation](https://developers.google.com/maps/documentation/tile/streetview)
