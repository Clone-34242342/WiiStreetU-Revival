# Panorama detail on Wii U

**Initial Panorama Detail** is the tile level used when a new live panorama first appears. **Sharpen Panorama To** is the detail requested once you stop moving. Nintendo's defaults are 2 and 3. Level 1 is useful for faster uncached walking. A completed level-2 neighbor can still appear immediately at level 2. An offline arrival uses the levels available in its SD pack.

The settings appear at the top of the Aroma plugin menu. Changes take effect in the running app. Initial detail applies to the next panorama. Changing the sharpening target also updates the current panorama when it is idle, within the levels it supports. If the target is lower than the initial view, the app keeps the initial view.

**Gradual Sharpening** defaults to Off. Turn it on to show every intermediate tile level before requesting the next. With an initial level of 1 and a target of 3, the app shows 1 → 2 → 3. The loader allows up to two sharpening tiles at once. With the matching Aroma plugin, the two walking workers fetch visible detail while stationary. Each worker keeps separate HTTPS connections for walking and sharpening when resources permit. Holding forward or back defers sharpening for up to three seconds per arrival so it can still start at a dead end. The next street can load separately. Movement takes priority over queued detail requests. Older plugins retain the wait for forward prefetch. If you move away, pending sharpening for the previous stop is canceled. Intermediate levels can improve the view sooner on a slow connection and use additional data if you stay long enough to reach the final level.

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

### Four concurrent visible downloads (Cemu experiment)

The plugin advertises four slots only when both additional workers start.
Two dedicated workers take the first two detail jobs. The walking pair can
help with two more on separate HTTPS handles. Walking always uses the
original pair. The extra stacks cost 192 KiB before transfer buffers and TLS.
Older plugins retain the two-slot limit and 500 ms timer. The four-slot
build checks after 250 ms and retains the held-button deadline of 3 s.

Run `python3 tests/detail_model.py console.log` on a detailed hardware log.
The model replays completed sets of 28 transfers in completion order, with
73 ms pickup, an assumed 30 ms serialized image stage and measured final
decode/presentation. It charges each extra worker 1.6 s for cold startup.
The shared-bandwidth scenario lengthens fetches as concurrency rises.
Doubling image and presentation times stress-tests slower processing.
This is a sensitivity test. It cannot predict console CPU scheduling,
TLS cost, GPU contention, or actual available bandwidth.

In the three captured Wii U batches the median modeled time went from
7.56 s (two, 500 ms) to 4.91 s (four, 250 ms) with independent downloads.
Under bandwidth pressure and doubled processing cost, it went from
7.82 s to 7.59 s. The hardware reference median was 8.21 s with two workers.
These estimates exclude held-input deferral and incomplete batches.

In visible Cemu, identical held-forward runs to panorama 3040094774 took
7.086 s from arrival to level 3 with two workers, 6.580 s with four shared
workers, and 7.243 s with the dedicated pair and shorter timer. The last
configuration kept all six step requests on workers 2 and 3. Its median
walk was 740 ms versus 955 ms in the baseline, but its slowest step
was 1.644 s versus 1.112 s. Three steps per run cannot establish a gain.

A separate tap run interrupted refinement of 1967155867. The next view
3935408593 appeared in 609 ms and reached level 3 in another 4.926 s.
No old detail display followed the move. Only two of three scripted taps
produced walk events. GamePad inspection showed the road and navigation
overlay. These runs do not establish a real-console speedup.

### Matched Cemu test with delayed network responses

Two temporary plugin copies imposed a minimum 465 ms elapsed time on
detail and step transfers, checking cancellation every 10 ms. Metadata,
level 2 previews and archived imagery were unchanged. CPU and GPU costs
were varied in the separate model above. Cemu ran at normal speed.
The script sent a forward tap after each level 3 display and retried missed
input. Compare complete runs with `python3 tests/compare_detail_runs.py two.log four.log`.

| Destination | Two workers, 500 ms | Four workers, 250 ms, preview slot |
| --- | ---: | ---: |
| 1967155867 | 9739 ms | 5916 ms |
| 3935408593 | 8829 ms | 4990 ms |
| 3040094774 | 8601 ms | 5021 ms |

Both runs completed all 84 requested detail tiles. Each destination displayed
its own level 3 after the matching preview. The final GamePad image showed
the same road, guide and controls as the earlier unthrottled run. This was
a visual check, not a pixel comparison.

Four slots alone delayed the next preview until after sharpening. A fifth
slot for non-detail work let both forward previews finish downloading
before movement. The second preview had yet to finish renderer warm-up.
Walking took 1862, 101 and 924 ms versus 1329, 87 and 77 ms on the baseline.
The baseline allowed more time to warm previews. The first move had no
warm preview in either run. No walking speedup is established. The fifth
slot is local only. The console received the four-slot variant by request.

### Hardware recovery and connection scheduling

Four simultaneous cold connections repeatedly timed out on the Wii U.
The first hardware run recorded 21 walks, three explicit 3-to-2 fallbacks
and no completed level 3. The revised overlay starts one visible request
and permits two after success. A separate forward preview can run at the
same time. A failed batch backs off, retries at 750 and 2500 ms, and
abandons the retry when moving. A busy renderer gets a bounded recheck.

On the following hardware run, five views reached level 3 in 6.27–9.98 s.
Among 18 walks the median was 789 ms. One took 5938 ms after both preview
requests timed out and the client switched to eight tiles. Median detail
delivery fell from 126 to 79 ms and regular tile delivery from 289 to
90 ms. The routes and connection state differed across runs.

The next revision retries only failed level-one tiles once while the
destination is current. Cemu fault injection confirmed three total requests
for one failed and one successful preview tile, followed by level 3.
The tile connection timeout is 3800 ms within the existing 5000 ms total.
Canceled detail-only workers can finish a partially received JPEG with
up to 32 KiB remaining for 250 ms, subject to curl callback frequency.
The result is discarded. Speculative checks of unchanged cached previews
are limited to once per three seconds. Display checks remain unconditional.

### Wii U test after reboot, December 17, 2026

US title, recorder session 18-36-12-646494, trace starting at console
00;00;58;865. Ten walks took 893 ms median and 2770 ms maximum.
All 16 walking tile requests reported zero queue delay. Five walks
interrupting detail took 937 ms median and 1031 ms maximum.
Four views reached level 3 in 7387, 10255, 10038 and 9339 ms including
the initial wait. No downgrade was observed. View 547770245 took 9979 ms
in the preceding test and 10038 ms here, so faster sharpening is unproven.

On the first two complete 28-tile batches, median gaps between requests
on the same worker were approximately 116 and 187 ms. Estimate each gap
from completion timestamps minus the later fetch and encode times.
Logging jitter and scheduling contribute. Test one queued detail tile
behind the dedicated pair before considering extra connections.

Through event 4512 the same run reached 14 walks, 22 walking requests
with zero queue delay, and five upgrades (median 9338 ms). Eight walks
interrupted detail and took at most 1113 ms. All five completed upgrades
matched the current panorama ID, as did six across the Cemu cancellation
and recovery runs. The last hardware view took 8657 ms from initial
display through sharpening, including 155 ms from decode to display.
The concurrent elevation timeout did not prevent that upgrade.

### Queuing the next sharpening tile

With settings.pipelined-detail.txt enabled the client starts with one
cold request, then allows three outstanding detail requests on exactly
two dedicated workers. One forward preview and two walking tiles can
still be admitted. A queued cancellation frees its job before download.
Older plugins retain the two-request warm limit.

Run python3 tests/detail_gaps.py on the extracted WSU session. Only
complete batches with 28 timestamped transfers are counted. The previous
session through event 4512 had 104 gaps, median 129 ms across four
complete batches. One additional view had a missing timestamp.

Hardware result, 2026-12-17, session 18-52-18-285453 through 00;04;44;727.
Queue signature 4.2.30000.1. Comparing six complete timestamped batches
per run (156 gaps each), median gap fell from 123 to 11.5 ms. Median
arrival to level 3 across all displays fell from 9052 ms (7) to 7625 ms
(6). The common panorama 1342950597 went from 10255 to 8422 ms.
All 34 walking requests recorded 0 ms queue time, with 21 walks at
936 ms median versus 918 ms previously. Three canceled transfers took
27–53 ms to discard. Routes and network conditions varied. The evidence
supports lower worker idle time, not a walking speed improvement.

Through event 5928, seven displays gave 7658 ms median and 182 gaps at 8.5 ms median.

### Follow-up experiments

The detail-started marker is late. Subtract fetch and encode duration
from each completion and take the earliest successful request per batch.
In the first seven pipelined views this gives 279–367 ms (median 287)
after arrival. Reducing the 250 ms debounce alone could save at most
about a quarter second and increases speculative work while moving.

SvModel submits all tiles via _setSphereTiles before switching spheres.
Renderer.setTile calls setSphereTexture(image,x,y,zoomLevel), and
enableSphere controls a whole level. Sorting alone cannot change when
pixels appear. An incomplete level could expose previous textures, so
keep the complete-level switch until per-tile fallback is verified.
The third-worker experiment keeps the three outstanding requests and
the initial one-request cold start unchanged.

The two-worker session through event 7910 had seven 28-tile and two
32-tile completions. tests/detail_display.py verified one texture-out
per grid position between decode and display, with matching panorama IDs.
This is a submission check only. tests/visible_replay.py simulates a 3x2
viewport at each horizontal column with fixed recorded fetch durations.
Two-worker median viewport availability fell from 4992 to 1812 ms in
simulation. The native level switch still requires the full grid.
The earliest next movement in 26 measured intervals was 826 ms. Moving
the 250 ms timer earlier alone would save at most 250 ms per stationary
view and would start speculative transfers sooner on interrupted views.

### Third worker, hardware through trace 5036

Six 28-tile displays took 6603.5 ms median vs 7658 ms for seven
28-tile displays with two workers. For panorama 1342950597 the times
were 8422 -> 7780 ms, and 3137613690 took 7702 -> 6846 ms (console
timestamps). Different network conditions limit causal attribution.
Worker 6 recorded 57 successful transfers and a 31 ms cancellation.
All six texture grids matched before display. The interrupted view
was replaced in 1008 ms. Eight walks took 846.5 ms median, max 3183 ms.
The slow step fetched two tiles over new connections in 2452/2483 ms.
All step queue waits were zero. Median per-worker gap rose to 159 ms
(125 gaps, five full timestamped batches). Three outstanding jobs now
leave no spare request queued when all three workers are active.

### Three workers with a waiting tile

US overlay queue signature 5.2.30000.1 reserves at most four active
detail requests after warmup plus a preview and two step requests.
The third worker plugin is unchanged. The first detail request still
runs alone when cold. Only the pipeline-capable plugin gets the extra
queue capacity. The native semaphore limits simultaneous detail transfers
to the number of dedicated workers. No partial sphere is enabled.

The initial four displays passed the texture grid check. The two batches
with complete transfer timestamps had 79 ms median idle time (50 gaps)
vs 159 ms (125 gaps) on the preceding three-worker overlay. Matching
panoramas 1342950597, 933672821 and 2356522406 changed by +31, +173
and -174 ms respectively. There is no clear improvement to overall
sharpening from the extra slot. Twelve walking requests had zero queue
wait and a walk interrupting detail displayed in 895 ms.

### Cemu-only progressive experiment

In the US SphereView RPL the JS binding table maps setSphereTexture to
.text+0x3690 and enableSphere to +0x3870. The setter stores a per-tile
image reference and cache generation (+0xf384). The enable path
(+0xf57c) checks completeness (+0xf488), warns for missing assignments
and still writes the enable flag. The per-tile render path at +0x11738
skips null references. This alone does not guarantee previously assigned
textures are cleared on movement.

tests/progressive_probe.py is limited to a disposable validation copy.
It uses the game's _getStartTileX for yaw, wraps around the seam, and
keeps the original x-major tile array indexing. The probe submits decoded
level 3 tiles individually and leaves the base level enabled. Do not package
the test overlay directly. The probe does not yet prove fallback safety.

The guarded overlay uses the live camera yaw for the initial request
order. It keeps the base enabled and binds tiles only while their list,
parent sphere and displayed/current/processing panorama IDs agree. On
cancellation it disables level 3 before releasing native cache entries.
The complete-level bind remains as a fallback for mixed cache hits.
tests/progressive_cancel.js exercises these guards on a generated SvModel.
tests/progressive_times.py separates first submission from full display.
The partial marker does not prove a tile was in the viewport.

Cemu fixed-camera captures at Merlion Park showed a partial image update
before the full switch. Normal-camera tests submitted the first tiles in
717 and 921 ms. The hardware baseline before this change was 6402 ms
median across seven full displays. The first hardware match (4144544521)
submitted detail at 2361 ms and completed at 7016 ms vs 6576 ms before.

Hardware through event 3310, US title. On four completed panoramas the
first tile was submitted at 2361, 1320, 733 and 683 ms. Full display
took 7016, 4357, 4568 and 4226 ms. All four had complete 28-tile final
grids. A step away from 1968312492 after its first partial upload took
708 ms to show 1275663725. No late full display from the old location was
logged. Twelve walking tiles had zero queue delay. Only one panorama
matched the prior session, so this is not evidence for a blanket reduction
in total download time. The final full bind cost 110 ms on that match.

### Holding detail across a D-pad step

Moving used to disable level 3 and release the partial list before the
next location arrived. Walking now disconnects the upload callback while
the outgoing sphere retains its tiles. The normal download cancellation
still runs. Once the replacement is bound, retire the old list after the
maximum transition window. A same-list retry revokes delayed cleanup.
Cemu held 1967155867 during the 1080 ms step to 3935408593, canceled
a detail transfer and released the former list after movement unlocked.

### Detail level coverage and hardware follow-up

The overlay applies camera-first ordering, early decode, partial binding,
two bounded retries and D-pad hold to refinements at levels 1–5. A
complete same-location lower layer must exist for partial binding. Initial
arrivals still wait for a complete base. Warm-up keeps its smaller budget.
The detail-plan trace records requested, supported, target and currently
shown levels. Gradual sharpening can take intermediate steps to the target.
The 128-tile ceiling still applies. A setting of 5 does not guarantee a
native level 5 sphere.

On the US Wii U, the level 3 hold test retained 1985854800 at event
1216, displayed 567366427 at 1271 after 2405 ms, unlocked at 1322 and
retired the outgoing list at 1432, 300 ms after unlock. The first
submission on 629399697 took 2360 ms before the level expansion and
2357 ms after. Full binds took 6727 and 7132 ms respectively. One pair
cannot establish a speed change. These timings measure submission, not
scanout. Run tests/detail_order.js with TileListLoader.js and
tests/progressive_cancel.js and tests/retry_detail.js with SvModel.js.
tests/higher_detail_trace.py checks final grid coordinates from a full
trace and prints panorama ID, level, tile count, first submission and
full bind times in milliseconds from arrival.

The next US run requested 5 and resolved to 4. The first partial bind
on 3256511862 took 927 ms. Event 2214 held it through movement and 2311
retired it after unlock (2292). On 485184820 and 1226213844 the final
grids each contained all 13 by 7 positions. First submissions took 1057
and 1080 ms, full binds 9636 and 9984 ms. GamePad captures 6 and 7
showed continuous street imagery at two headings. The camera direction
seeds the initial order only. Turning before completion may reveal
lower-detail areas. No native level 5 bind was observed.
