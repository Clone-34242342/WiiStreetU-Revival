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

For troubleshooting, `pano-tiles-ready` marks completion of the image tile load. The separate `pano-detail-displayed` event marks when the renderer enables the sharpened sphere. A foreground Cemu live sample reached level-3 tile readiness and spent another 3,274 ms before enabling the sharpened view. This is an emulator sample and includes decode, cache insertion and renderer work. On archived Shibuya, both the old and same-capture paths completed the 28-tile level-3 load during testing. The intermittent hardware failure remains unconfirmed.

In the 3,274 ms foreground sample, the native cache accepted all 28 level-3 images on the first enqueue attempt. The trace includes 204 sampled incomplete decode checks, 28 successful decode observations, 28 cache commits and 28 texture uploads. The `pano-detail-decoded` marker separates completion of decode/cache insertion from the renderer enabling the new sphere on subsequent runs.

One instrumented Merlion Park run spent 4,515 ms between first display and level-3 display. This breaks down into 1,005 ms to level-3 tiles ready, 3,466 ms from tile readiness to decode/cache completion, and 44 ms to bind the textures and enable the sharper sphere. The first interval also includes the idle timer, whose configured delay is 500 ms. These are Cemu timings with detailed tracing enabled.

### CPU audit

Use a low-volume timing trace for hardware measurements. Detailed tile tracing issues a synchronous local XHR for each breadcrumb and reports through OSReport. In the live level-3 sample, the trace recorded 204 incomplete decode observations for 28 completed tiles. The 3.47 s decode/cache interval includes the cost of polling and tracing, so it cannot be interpreted as CPU time spent decoding JPEGs.

Each pending image is checked against the native decoder every 35 ms. Successful images each call the native cache update. If one more comparison is possible, first measure with the phase markers alone, then compare the number and total duration of native checks and cache updates. Delaying checks or batching updates without verifying the native cache semantics may delay visibility or introduce a stall.

The HTTPS bridge encodes images as Base64 JavaScript, copies the response for the virtual file, and hands WebKit a data URL. Base64 alone increases the payload by about a third and creates transient allocations. Native encode rounded to 0 ms in sampled Cemu tile requests, but that does not include WebKit parsing or data URL decoding. Measure those separately before changing the bridge.

With per-tile JavaScript breadcrumbs suppressed, a second live run at the same Merlion Park panorama sharpened in 3,296 ms. The breakdown was 827 ms to level-3 tile readiness, 2,463 ms to decode/cache completion, and 6 ms to enable the sharpened view. Native request logging remained enabled. This is a single matched-location comparison, so the difference includes run-to-run variation as well as any trace overhead.

A phase-only run compared live Merlion Park and archived Shibuya within the same Cemu session. The live view took 3,656 ms from first image to level 3 (938 ms to tiles ready, 2,712 ms to decode/cache completion, 6 ms to enable). Archived Shibuya took 3,697 ms (915 ms, 2,779 ms, and 3 ms respectively). Both sets contained 28 tiles and reached the renderer's level-3 enable point. Shibuya's tiles came from local storage, yet its decode/cache interval was similar to the live scene. The result favors investigating that shared work over more network tuning.

Aggregate instrumentation at the same live stop observed 474 native decode-status calls at 100 ms total elapsed time and 28 cache updates at 26 ms total. The complete tile-ready-to-decoded interval was 2,882 ms, followed by 5 ms to enable level 3. The aggregate uses millisecond-resolution JavaScript wall time, so these are approximate synchronous call costs, not a hardware CPU profile. Even reducing both call totals to zero would explain only a small fraction of the measured delay. The pending decoder and when it receives input are stronger candidates for the next comparison.

A foreground experiment queued level-3 decode as each WebKit image loaded. At live Merlion Park it issued 314 native decode checks, versus 474 in the previous aggregate run. The experiment emitted two display events for the same set, so its apparent latency must not be used as a verified result. The early completion check now uses the completed native cache count. That revision still needs a repeat on both scenes and checks for cancellation and native enqueue failures before release.

The corrected early-decode experiment enabled level 3 exactly once on each matched scene. Merlion Park took 3,356 ms from first display to level 3, versus 3,656 ms in the phase-only control. Archived Shibuya took 3,255 ms versus 3,697 ms. The post-tile-readiness interval fell from 2,718 to 1,764 ms and from 2,782 to 1,850 ms respectively. Time to tile readiness was about 0.5–0.7 seconds longer in the experimental run, so the observed end-to-end gain was smaller than the overlap. This was a single pair of foreground Cemu runs. Enqueue rejection, cancellation and hardware behavior still need verification.

The hardened early-decode path recovered from a forced first enqueue rejection at Merlion Park and enabled level 3 once. In a separate foreground run, a scripted jump to Shibuya began 1,104 ms after Merlion Park's early decode started. The old scene did not emit a level-3 display event. Shibuya displayed and then enabled level 3 once. The test injection and navigation trigger were removed from the prepared files afterward. Physical Wii U verification is pending.

The dedicated walking worker was verified in foreground Cemu on a live cold step. The first preview tile entered service immediately. The second waited 328 ms for the first walking request to finish, then fetched in 67 ms. Both reused a connection. The client collected the completed responses 303 ms and 236 ms after they were ready, and the panorama displayed 1,281 ms after the move started. This establishes that the worker services real step requests and shows remaining serialization and polling delay. A matched Wii U run with this plugin is pending.

With 100 ms polling for the first 1.2 seconds, the same Cemu turn (destination 2135780200) displayed in 958 ms. The two response pickup delays dropped from 303/236 ms to 105/31 ms. The first network fetch also fell from 328 to 149 ms, so the full step improvement cannot be attributed to polling alone. The script is installed on the Wii U US overlay, pending a hardware trace.

Eight uncached Wii U steps in the baseline recording took 2,448–4,865 ms to display, with a median of 3,393 ms. Median time to tile readiness was 3,281 ms, and median time afterward was 113 ms. Two prefetched steps displayed in 156 and 166 ms. The recorded native step requests had a median queue delay of 671 ms and median fetch time of 882 ms. These per-request medians describe overlapping work and should not be added to the per-step median. The run preceded the dedicated walking worker and 100 ms polling build. There is no matched SD-logging-off comparison on hardware yet.

On physical Wii U, the log confirmed the dedicated worker was active. A warm step displayed in 132 ms. Two uncached steps displayed in 824 and 573 ms, with 106 and 98 ms respectively after tile readiness. The four foreground tile requests queued for 0, 0, 0 and 46 ms and fetched in 269, 171, 219 and 151 ms. All four reported zero new connections. The destination hashes differ from the earlier hardware baseline, so the logs show improved observed queue times but do not establish a matched-route speedup.

The extended Wii U run recorded five uncached steps at 573–824 ms and one warm step at 132 ms. Destination 1892992164 displayed its two-tile level-1 preview in 664 ms and reached level 3 another 10,152 ms later. Decode and display took 66 ms after all 28 tiles were ready. The recordings had no common destination hash at the time of comparison.

Across the expanded hardware recordings, median walking-tile queue delay was 658 ms in 18 baseline requests and 0 ms in 34 updated requests. Median HTTPS fetch time was 865 ms and 187 ms respectively. Metadata median queue/fetch times likewise fell from 313/808 ms to 0/132 ms. Because metadata still uses the existing panorama worker and both kinds of fetch sped up, the dedicated walking worker alone cannot explain the full difference. The hardware sessions used different destinations and logging conditions.

A later snapshot of the updated hardware recording contained 20 timed steps. Sixteen steps with tiles loaded after the walk request took 573–929 ms (682 ms median). Four displayed without a new tile-ready event after the walk request and took 61–171 ms (105 ms median). The session also recorded three completed sharpening events. A matched-route comparison with both runs using the same logging settings remains outstanding.
