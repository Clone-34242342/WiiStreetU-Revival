# Panorama detail on Wii U

**Initial Panorama Detail** is the tile level used when a new live panorama first appears. **Sharpen Panorama To** is the detail requested once you stop moving. Nintendo's defaults are 2 and 3. Level 1 is useful for faster uncached walking. A completed level-2 neighbor can still appear immediately at level 2. An offline arrival uses the levels available in its SD pack.

The settings appear at the top of the Aroma plugin menu. Changes take effect in the running app. Initial detail applies to the next panorama. Changing the sharpening target also updates the current panorama when it is idle, within the levels it supports. If the target is lower than the initial view, the app keeps the initial view.

**Gradual Sharpening** defaults to Off. Turn it on to show every intermediate tile level before requesting the next. With an initial level of 1 and a target of 3, the app shows 1 → 2 → 3. The loader allows one background sharpening tile at a time and prioritizes tiles needed for movement. If you move away, pending sharpening for the previous stop is canceled. Intermediate levels can improve the view sooner on a slow connection and use additional data if you stay long enough to reach the final level.

With Gradual Sharpening off, the app still respects the panorama's maximum tile level. For example, 1 → 3 becomes 1 → 2 when the provider offers only level 2. If a requested sharper tile set fails, the app tries the next available lower level and keeps the panorama visible while it loads.

**TV Street View Coverage** controls the blue lines on the TV map and the road line in the TV panorama independently of the GamePad guide. **TV Map and Satellite** turns off the TV map tile requests and uses the panorama on the TV in ordinary Street View. Both options default to On. Slideshow temporarily hides the guide on both displays. On return to Street View, the app uses the saved guide settings.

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

### Forward movement at Merlion Park

In foreground Cemu, two consecutive steps with directional prefetch already complete took 72 ms and 37 ms from the walk request to the display callback. The level-2 destinations were ready before each tap. These are warm-path samples from one route. They do not measure panel presentation, uncached jumps, or sustained movement.

The earlier matched traces delivered all eight forward level-2 tiles before level-3 refinement with the refinement hold enabled. Worst observed queue time was 411 ms with the hold and 381 ms in the earlier run, so the trace has yet to show a queue-time improvement. With the rebuilt Aroma plugin on the same Cemu route, median fetch time for successful priority-2 tile requests was 72.5 ms across 30 requests, compared with 179.5 ms across 32 requests in the earlier plugin session. Median native queue time was 51.5 ms versus 150.5 ms. All 30 requests reported zero new connections. These are session-level comparisons on a live provider.

In that rebuilt session, the same two destinations took 103 ms and 860 ms from walk request to display callback, with about two seconds between taps. The earlier run allowed over eight seconds between taps. Faster tile requests do not yet establish faster continuous movement. Next-step readiness, client decoding, uncached area changes and physical Wii U timing need matched measurements.

An eight-second D-pad Up hold from the loopback Python controller produced multiple requests before the intermediate panoramas displayed. The first three destinations were requested within 599 ms and only the third reached the display callback. Its request-to-display delay was 2,330 ms. A held-input benchmark must count which destinations display as well as elapsed time, since the app can skip intermediate destinations during a hold.

A repeat with the same eight-second virtual D-pad hold and the same Merlion Park start advanced one panorama at a time. Its first three requests all displayed, in order, after 2,523 ms, 1,634 ms and 1,668 ms. The previous hold skipped the first two. This verifies sequential movement, with substantial decode and display latency still visible.

The timed eight-second hold split the first three steps into 1,457 / 1,132 ms, 799 / 1,056 ms, and 727 / 872 ms before and after tile readiness. The latter interval includes decode, cache insertion and display. The client originally discarded canceled sharpening callbacks while allowing active native requests to finish. The updated plugin forwards cancellation to the native job and aborts an active download when its progress callback runs. Foreground Cemu logged active tile cancellations during the transition and continued displaying new panoramas. The queue now defers dispatch after cancellation so canceling a batch does not start another abandoned tile between cancellations.

A cold turn at Merlion Park in foreground Cemu displayed the level-1 panorama after 683 ms. Its two tiles were ready after 558 ms, leaving 125 ms to decode and display. The preceding warm step displayed in 96 ms. The renderer then requested level-3 refinement for the cold turn. These samples establish that the low-detail and warm paths both work, but the cold turn still needs a level-2 comparison at the same destination.

The level-2 control reached the same cold Merlion Park destination in 2,026 ms, with 1,179 ms to eight tiles ready and 847 ms afterward. The level-1 preview took 683 ms, about 66% less time in this matched destination pair. The preceding warm step took 112 ms in the control and 96 ms in the preview run. These are single samples on the live provider. They establish a benefit for the observed cold turn, with direct area changes and console timings still to verify.

A direct map jump via Go here displayed destination 705179480 about 3.34 seconds after the mouse release, with all eight level-2 tiles ready after 2.31 seconds and another 1.03 seconds to display. This is a separate foreground Cemu sample, with the configured initial level and historical imagery selection in effect. It shows why the walking result does not yet establish a gain for map jumps.

A direct Go here jump with the preview enabled reached panorama 1466849535 in 633 ms. Its two tiles were ready in 292 ms, followed by 341 ms to display. This jump resolved a different panorama from the earlier level-2 map sample, so the results establish that the feature works for direct jumps but cannot quantify the speedup for a matched destination. Explicit initial detail levels other than the default level 2 continue to govern map jumps.

A fixed-coordinate area jump from the same launch panorama resolved to 4117568557 with both builds. Using the normal view-model navigation path, the level-2 control took 2,799 ms and the level-1 preview took 1,362 ms (51% less time). Time to tile readiness was 989 ms for the preview. It took a further 373 ms to display. The temporary benchmark trigger was removed from the foreground profile afterward.
