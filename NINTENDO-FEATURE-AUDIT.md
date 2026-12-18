# Wii Street U Revival compared with Nintendo’s original

Audited November 10, 2026. The installed North American build uses the recovered v96 client with selected regional v144 assets and Revival service adapters. The late retail dump retains additional screens and artwork. Its launcher references scripts formerly hosted on Nintendo’s CDN. A screen or script reference in the retail dump does not establish that the feature runs in Revival.

## Restoration status

| Area | Verified | Open |
| --- | --- | --- |
| Source archive | All 17 ZIP entries match the SaveMii cache. Three additional payloads document earlier client behavior, including a 20-Traveler catalog. The later 28-Traveler catalog is the restoration reference. | Exact behavior of responses absent from the archive. |
| Menu modes | Cemu displayed the updated carousel, D-pad selection, Settings and Records. The legacy mode reached Street View and returned from its pause menu. The new default selects the updated menus in source and in the staged Cemu configuration. | A rebuilt Wii U plugin with the new defaults and a full test of consent on a fresh profile. |
| Recommendations and startup | The later list contains 99 public spots. Cemu verified Shibuya arrival and the TV display switch. A controller check covered all 60 startup seconds against the recovered catalog order. | Full arrival coverage, live lookup for destinations without a matching offline scene, and working background TV map tiles in the isolated fixture. |
| Slideshow | Cemu verified both displays, automatic advance, seeded favorite playback, failed-playlist return, and Go here. The camera timing and tilt are grounded in the recovered client. Guide lines disappear during playback and return afterward when enabled. | GamePad roll after Go here, audible confirmation of transition cues, and an on-screen check of the temporarily disabled Guide setting. |
| Route View | Cemu verified endpoint selection, alternatives, preview, playback and pause. | Save Route, Miiverse posting and the original toll and highway exclusions remain unavailable. |
| Records and discovery | The later catalog contains 28 Travelers and eight fragments. Cemu verified discovery, the numbered stamp prompt on both screens, Back and B navigation, and French labels in a forced-locale test. The original save format accepted a test discovery in memory. | Restart persistence, all encounter poses and clues, and the original Miiverse stamp composer. |
| Walking performance | Faster local polling and base-detail arrival are staged. Queue and generated-code tests passed. A host libcurl test verified connection reuse, and the staged overlay booted with the existing Aroma plugin. | Rebuilding the plugin with connection reuse and timing the same walking route in Cemu and on Wii U. |

The Half Moon Island Go here retest still showed steep GamePad roll
after realignment was moved before gyro restoration. That ordering
change was reverted. See `prompt-check.eIW2Cq/roll-retest.png`.

## Nintendo references reviewed

- [Japanese product site](https://www.nintendo.co.jp/wiiu/whxj/index.html), including all nine feature sections and the April 1, 2016 service closure notice.
- [Software update history](https://www.nintendo.co.jp/wiiu/whxj/softupdateinfo/index.html), covering March 2013 through April 2015. Its feature links return to sections of the product site.
- [Wii Balance Board instructions](https://www.nintendo.co.jp/wiiu/whxj/balancewiiboard/index.html) and [Japanese electronic manual](https://www.nintendo.co.jp/wiiu/whxj/manual_whxj_02.pdf). The manual directs users to in-app Help for detailed controls. The recovered Help has 20 topics in `js/gm/resource/Help.json` and `messages.json`.
- [Iwata Asks](https://www.nintendo.co.jp/wiiu/interview/hardware/vol12/index.html), chapters 1–6. The interview describes the GamePad as a window into the scene, including gyro and geomagnetic tracking and high-detail TV viewing. It does not specify the app’s tile scheduler or cache policy.
- [Nintendo’s Mysterious Travelers announcement](https://www.nintendo.co.jp/nintendo_news/sp/140806/wii_street_u/index.html), including the August 20 follow-up and Nintendo’s illustrated instructions for opening Records and using the clues.

## Feature-by-feature comparison

| Feature | Nintendo behavior | Revival evidence and remaining gaps |
| --- | --- | --- |
| Street View and walking | Look 360° with the GamePad and advance in the viewing direction. March 2013 added D-pad movement. | Recovered Nintendo renderer and controls run with replacement imagery and link data. Cemu and Wii U have shown successful walking. Hardware stalls and failed transitions remain reported. The latest prefetch fix passed local validation and still needs a console walk. |
| Gyro and stick | Motion follows the GamePad’s orientation. Stick and motion both form part of the original controls. | Wii U user confirmed the stick-release snapback fix. Repeated zoom, recalibration and long-session yaw/pitch behavior remain unverified across all paths. |
| TV and GamePad | Map on the TV while browsing the panorama on the GamePad. Panorama can also be shown on the TV. GamePad map supports pan and zoom. | Recovered dual-screen modes and Map/Satellite switching work in tested cases. Intermittent TV display and map stalls have been reported. Full TV/GamePad transition and imagery detail parity remain unverified. |
| Map Guide and interiors | Coverage lines show where Street View is available. March 2013 added orange circles at enterable businesses/interiors. | Replacement coverage tiles render progressively at zoom 16 and above. Exact line styling, coverage completeness and the original orange entrance circles are unverified. Hardware responsiveness still needs measurement. |
| Map preview and coordinates | The original map provides a Street View preview and in-app Help documents reading map coordinates and entering coordinates in search. | Original menu and preview paths have replacement image/data sources. Magnifier targeting, refresh during panning, and the coordinate display-to-search round trip need an end-to-end hardware check. |
| Search and history | Text search and up to 50 history results after May 2013. | Live text search has worked on Wii U. Original search history model and cache code are present. Result selection, cancel/back, clearing, ordering, 50-entry rollover and persistence still need testing. |
| Recommended locations | 84 after March 2013, nine more in May, and three more in February 2014, including the Galápagos. | 96 Nintendo recommendations are inventoried. The prepared SD archive includes arrival data and previews, with alternate captures where originals are unavailable. Verify both screens’ card composition and every arrival before claiming full parity. |
| Special location cues and historical images | Nintendo’s catalog associates some locations with sound or presentation cues. | Cue data survives. The monkey sound has been heard in the revived app. Caching an arrival or choosing an older capture does not establish every cue, neighboring path, original camera angle or encounter. The standalone turtle and the separate offline survey dive are documented in the location inventory. |
| Favorites and photos | Capture or add a location, revisit by tapping its photo, delete with the trash icon. Recovered Help says up to 99. | Original menus remain. Photo UI and Favorites thumbnail/save failures have been reported during development. The local build restores saved yaw, pitch and field of view when reopening the exact saved panorama. Roll stays under the original renderer’s motion control. A staged-code test verified camera values, fallback panoramas and guards against late zoom updates. New Favorites can also keep a small JPEG from Nintendo’s camera preview as a fallback when the remote thumbnail fails. Older saves still use the remote path. A simulated test covered blank frames, remote priority and saving without a thumbnail if storage rejects it. Cemu displayed a new reef Favorite in the list during the same session. The new record was absent from the on-disk WebKit database after Cemu closed. The displayed reef preview came from the existing offline cache. Thumbnail readback, restart persistence, revisit, deletion and limits still need verification. |
| Elevation | May 2013 added the altitude of the viewed location. | The adapter supplies replacement elevation data. Missing readings and consistency between panoramas remain unverified on Wii U. |
| Weather | From June 2013, approximate **current** conditions appeared at zoomed-out map scales. Nintendo removed the layer April 23, 2015, when the data feed ended. | The local update displays current conditions, temperature and city names for up to three visible cities at zoom 11 or lower. The condition icons are drawn by Revival. The exact original marker density and zoom thresholds remain unknown. Celsius, Fahrenheit, off and Nagahama’s Japanese label passed a mock map test. Cemu and Wii U visual verification of this update remain open. |
| Balance Board | Pair with SYNC. Step in place to advance and shift weight left/right to turn. Help also describes diagnostics and deactivation. | Real Wii U stepping and transition audio have been observed. Left/right turning, repeated transitions after failed downloads, diagnostic screen and deactivation still need a complete test. |
| Route search and playback | Choose endpoints, search for routes, review the result and play successive Street View panoramas. | The later title supplies 16 original route templates. Revival uses their controls and artwork with the older Nintendo renderer and a replacement route controller. Cemu verified start and destination map selection, two live walking alternatives, the two-screen endpoint preview, the TV route line and moving marker, panorama inset, GamePad playback, pause and the route menu. |
| Slideshow | Automatically pan through sights and offer an action to enter the currently displayed panorama. | The later title supplies the title selector and slideshow HTML, artwork and sound stream. Revival uses Nintendo’s recommended locations, a 60-second automatic sweep per scene confirmed by the recovered client, and the recovered Go here and Back artwork. Cemu verified selection after Settings, automatic panning and Go here returning to Street View. |
| Miiverse photos, comments and routes | Post locations and routes, discover and revisit others’ posts, filter photos by six reaction categories and mark spoilers. In-app viewers see the images. Nintendo’s community showed comments. The manual describes Mii identity, typed/handwritten posts and parental restrictions. | Older UI and hooks survive. The audit found no verified replacement for the complete Wii Street U posting, browsing, filter, spoiler or route workflow. A functioning generic Miiverse client would not by itself verify this title’s workflow. |
| Travelers and Records | Open Records for illustrated clues, find Travelers, and record encounters. Later updates expanded the hunt. | The North American save provided 28 encounter definitions, eight puzzle fragments, and the original Records controllers and stylesheet. Cemu verified finding and tapping the diver and photographer, opening Records from the title and pause menu, returning with Back, and following a linked fragment. Completion appeared in-session. Restart persistence remains open. |
| Stamps | The November 2014 update made stamps obtainable for use when posting to Miiverse. | Cemu verified the stamp and numbered discovery confirmation on both displays in Street View and TV map modes. The popup uses the recovered timing and input lock with Revival styling. Stamp selection in the Miiverse composer and restart persistence remain open. |
| Main Menu, Help and support | Help also documents distance walked, software version, Balance Board diagnostics and sending a panorama report to Google through the Wii U browser. Nintendo lists one save per Wii U user. | Recovered Help and the original settings UI are present. Distance counting and persistence, accurate version display, current report link behavior, and separation of saves across two hardware users remain unverified. |

## What the SD update verifies

The current North American overlay was prepared from the local v96/v144 dumps. Tile queue, cancellation/retry, mocked native runtime and JavaScript syntax checks passed. The SD was updated with `SvPrecache.js`, `travelers.js` and `PauseMenuViewModel.js` and each file was read back byte-for-byte. Both Aroma modes already had the matching v0.4.13 plugin. The existing offline cache includes were preserved. This verifies installation. Console launch and a live walk with this exact file set remain to be tested.

See [Location events](LOCATION-EVENTS.md), [Mysterious Travelers](MYSTERIOUS-TRAVELERS.md) and [SD panorama inventory](SD-PANORAMA-INVENTORY.md) for asset provenance and capture-level status.

## Weather city data

Revival uses Open-Meteo for current conditions at the city coordinates. The city list ships with the patch, so panning does not require reverse geocoding. It includes English and Japanese names from the public-domain Natural Earth 10m Populated Places v5.1.2 dataset. Nagahama, the city in Nintendo’s example, was added from Wikidata. The patch waits for the map to settle and limits the number of visible city markers to three to reduce requests and overlap. [Natural Earth dataset](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/) · [Nagahama coordinates](https://www.wikidata.org/wiki/Q844130)

## Route data

The original route controllers are referenced by the v144 loader but were not present in the three local v144 dumps. The v96 build includes early route styling, route constants, a camera-mode flag, a panorama cache and a native renderer. Revival connects the later route markup to those components and to OSRM for walking and driving geometry. The TV keeps the whole route in view with Nintendo’s pins, a red route line, a moving location marker and the native inset. The GamePad retains independent look-around controls. Route samples are spaced about 30 m apart on short routes. Samples with indoor floor metadata are skipped, after a Westminster test found an Underground panorama labeled floor −5. Native panorama prefetch has a bounded wait and reuses existing loaded tiles. The original Google routes and tile appearance may differ. Save Route and Miiverse posting remain unavailable, and the replacement routing service does not support the original toll and highway exclusions. [Routing provider](https://routing.openstreetmap.de/)

## Frame-by-frame interface review

Reviewed November 10, 2026. Downloaded the following videos for local frame inspection. The 2014 update capture was sampled across the whole recording, then every five seconds through slideshow and route setup. The earlier review was sampled every 25 seconds. Exact input timing cannot be established from a TV-only capture.

- [NintenDaan, February 12, 2014 update](https://www.youtube.com/watch?v=1wlPWS1PhEI) shows the updated slideshow and route workflow. At approximately 3 minutes 25 seconds it enters start selection on the map. Destination selection follows. Around 3 minutes 55 seconds it offers two route alternatives. Route panorama preparation precedes an endpoint summary with thumbnails and distance around 4 minutes 20 seconds. Playback then shows the map, red route and moving position with a panorama inset. Later sections switch between map and full panorama. The initiating input for that switch is unverified.
- [Domtendo, February 15, 2013 review](https://www.youtube.com/watch?v=scvYZmJlJbk) confirms the older map/panorama arrangement, location arrival card, map inset and reef imagery. Its publication predates slideshow and route playback. It cannot verify the later menus.
- [Nintendo’s route and slideshow demonstration](https://www.nintendo.co.jp/wiiu/whxj/index.html#softsection7) supplies additional paired TV and GamePad frames. Route preparation uses green start and orange destination pins. The GamePad playback image has pause and speed controls. Slideshow has its own location label and clock.
- [Nintendo’s Route View video](https://www.nintendo.co.jp/wiiu/whxj/swf/rootview.f4v) shows the starting location banner on both displays before the red route, position marker and lower-right TV panorama inset. Revival uses the native banner and a 2.6-second hold based on the clip.
- [Nintendo’s Slideshow video](https://www.nintendo.co.jp/wiiu/whxj/swf/slideshow.f4v) shows a location label and clock over a slow panorama sweep. Revival also shows those labels in its map-first TV view and suppresses Guide coverage during Slideshow. The clip does not establish the interval between slides in normal use.

The later retail HTML defines a selected mode carousel with Wii Balance Board, Wii U GamePad and Slideshow. The False branch reuses those mode cards, the later TV title and Y-menu markup, and Nintendo’s button artwork. Their positioning and behavior are reconstructed from the recovered HTML and footage. The True branch restores the earlier A/X startup prompts and Y menu, and is the default in Aroma.

All three later regional dumps include the route and slideshow sound archive and streams under `content/app/assets/sound`. The original sound index labels the slideshow cue `STRM_BGM_SIDESHOW`. The launcher names `SlideShowModel.js`, `SlideShowViewModel.js` and the route models, and the original JavaScript bodies have since been recovered from a local SaveMii cache. See the cache findings below. Cemu initialized the later bank with its full stream set and an 8 MiB sound heap. Both menu modes now reference the installed v144 bank. The SD layout no longer copies either sound bank.

A live Cemu test on Hollywood Boulevard completed a 223 m walking route via Highland Avenue. It switched between two alternatives, displayed both endpoint previews, then showed the moving marker and panorama inset on the TV. GamePad pause and exit worked. The same test returned through Settings, launched Slideshow and entered ordinary Street View using Go here. Hardware verification and full fidelity of unavailable service features remain pending.

The Slideshow TV map default is a requested Revival preference. The original footage shows a full-screen TV panorama during Slideshow. In the False branch, X switches the TV to that panorama view. Guide coverage is hidden for the duration of Slideshow. The Aroma setting is named **Original Game Asset Menus** and now defaults to Off in Aroma source. Earlier captures predate this default change.

The green L Map and R Tour controls are visible in [SNESmapper’s launch-day capture](https://www.youtube.com/watch?v=TyNjlkDsY8w&t=85s), published February 14, 2013. Nintendo lists the addition of photo posting and favorites on May 9, 2013, and Route View and Slideshow on February 12, 2014. The launch controls are earlier than both the recovered v96 Balance Board build and the later retail templates. The later retail launcher loads scripts over the network, so a title version alone cannot identify which interface a connected launch displayed. [Nintendo update history](https://www.nintendo.co.jp/wiiu/whxj/softupdateinfo/index.html)


## Server-delivered menu cache

The SaveMii backup for North American title 0005000010132000 contains a
WebKit disk cache. Each `cache.fat` index associates CDN URLs and response
metadata with numbered `.dcf` payloads. The secure cache includes seven
JavaScript bundles, `resource/data.json` and `css/network.css`.

- `MargeFile04.js` defines the slideshow model and the route search models.
- `MargeFile05.js` defines the slideshow, route, camera and pause view models.
- `MargeFile10.js` defines the play-menu view model and slideshow view.
- `network.css` contains recommendation, route-search, playback and pause-menu selectors.

These are function definitions, beyond the loader references seen in the
installed title. The inspected index has no standalone HTML responses.
Use the later title's templates with the cached controllers and stylesheet
as references. Preserve the 1.0 menu option. Verify dependencies and visual
behavior before substituting any recovered module.

`prepare.py --recovered-menu-css /path/to/network.css` imports the original
GamePad title carousel rules into the later mode and adapts its three slot
classes from the cached TitleViewModel. The 1.0 setting skips those rules.
The original controller bundles are preserved in the local extraction for
dependency tracing. The current build still uses Revival's route and
slideshow controllers. The cached route controller confirms travel mode
0 is driving and 1 is walking.

The first two Cemu runs stopped at the same pre-menu native crash
(IP 0, LR 0x020c13a8), including a run with the local SphereView fix.
The native keyboard library resolved that crash in subsequent runs.

The same null instruction pointer and link register occur with the
unmodified North American v144 dump under the same Cemu binary and
isolated MLC. Installing the local system font titles did not change the
startup failure. The crashing PPC thread is `input_thread`. This control
rules out the recovered carousel CSS as a prerequisite for the crash.

The North American restoration uses the original North American cache.
Cemu reproduced the same crash with `WiiStreetU-Direct.wps` mapped and its
startup hooks running. Python debugger single-stepping showed that the call
at `0x020c13a4` reaches the thunk at `0x020c89d8`, which loads a zero
function pointer from `0x1022cc2c` and branches through CTR. The missing
function's identity is still under investigation.

The thunk belongs to `libplatform_rpl.rpl`. Its relocations lead to the
initializer that resolves `SwkbdIsDecideCancelButton__3RplFPb`. The Cemu
test build had the OK export but lacked the cancel export. The local Cemu
source now answers that query with false, consistent with its current
keyboard UI mapping the controller's cancel input to backspace.

The native North American Cemu profile resolves the startup crash using the
dumped `cafeLibs/swkbd.rpl` alongside the MLC's keyboard resource pack.
The emulator loads Cafe OS libraries from its separate `cafeLibs` path.
The temporary Cemu HLE source change was reverted after the native path
booted with both `swkbd` and `erreula` loaded.

The North American build now positions the original localized terms labels
above the GamePad button art and supplies the original US English text as
fallback. Cemu displayed both Exit and Agree after the fix. The test
profile is still on the terms screen pending an agreement choice.

A separate local title fixture entered the startup menu without invoking
the agreement action or changing the normal overlay. With the Aroma option
off, Cemu rendered the three-mode carousel. That run exposed a CSS scope
mismatch: the GamePad document starts without the original `gp` body class.
The build now attaches the restoration class when the later carousel is
shown and scopes the recovered item rules above the Revival defaults.
Subsequent matched captures verified the later layout and the 1.0 title screen.

The recovered carousel wraps in both directions. The local port now uses
that wraparound order, plays the original switch cue, and clears each
position class individually for older GamePad WebKit. The caption uses
the recovered artwork and selected-card rule. The carousel container
allows the caption to extend above the card.

The recovered slideshow settings specify 50 locations, 60 seconds per
panorama, 0.8 turns per interval, and a 30-minute return to the title.
These values now drive Revival's slideshow controller. A full slideshow
cycle and return still need an in-game check.

Cemu reproduced the selected carousel card drawing over Help. The
card's z-index (10) exceeded the Help overlay's (9). The adapter now
gives the title carousel its own stacking context, while retaining
visible overflow for the caption. A subsequent Cemu capture verified the Help overlay with the carousel behind it.

The follow-up Cemu capture shows Help text and Close above all three title
cards. The faint title artwork visible behind the content is from the
original translucent Help overlay. Settings still needs a full open and
return test.

The North American cache identifies the three modes as Walking, Street
View and Slideshow. The later title now reads their labels and captions
from the recovered US English message table when preparing with the
catalog. The same table identifies the title play button as Records.
The installed title still has both Records templates. Cached
`PlayMenuModel` and `PlayMenuViewModel` link them to the 28 `lab_kun` records and the saved `wataru` completion
state. The eight `nazo_obj` entries are a separate set of in-panorama
fragments. Revival currently exposes their locations.

The cached `RecommendData` initializes the two lists separately via
`getStarData()` and `getFragData()`. Records uses the former. It localizes
hint and completion text through `hexagon_nazo`, filters disabled records,
and reads completion dates from `SaveData.load("wataru", "{}")`. The retail
dump contains both Records templates and the main artwork under
`img/nazomenu`. Live fragment activation and character discovery still need
Cemu verification. The controller preserves existing `wataru` data and
requires a successful tap before writing a completion.

The builder now emits the recovered recommendations alongside the 1.0
catalog. The existing Aroma option selects the original catalog or the
recovered one at runtime. Recovered route presets also follow the setting.
A build fixture verified the original recommendation file was identical
after preparation and the recovered Records catalog contained 28 entries.

Title, Settings, and the GamePad Y menu now have separate templates.
ViewManager chooses a single URL from the Aroma preference before
loading or binding markup. The template split was verified with local
fixtures. Cemu verified title and Settings navigation. Y-menu timing
and overall menu latency remain unmeasured.

A background Cemu test opened Settings from the split North American title
template. The GamePad displayed the v144 Back artwork and localized
settings rows. The fixture's Settings files are 3,696 bytes (1.0) and
3,671 bytes (later), so the later branch now fetches 3,671 bytes of template
markup before binding, instead of both bodies. No wall-clock improvement
has yet been measured. This fixture enters menus without writing an
agreement decision.

A matched background Cemu run rendered the 1.0 title artwork with the
legacy Aroma option and the three-card title with the option off. In
later mode, tapping Settings opened the v144 view and tapping Back
returned to the carousel. The run used the isolated North American title
fixture and the native keyboard library. Later captures verify title labels
and Records rendering. Live Records discovery and Y-menu timing remain open.

The later North American title renders the recovered Walking, Street
View and Slideshow labels and the Select a mode footer in Cemu.
The native-sized Settings and Help art meets the GamePad edges.
The selected Street View caption wraps within the original caption
art without clipping in the captured 854-by-480 GamePad view.

A background Cemu run selected the Slideshow card and opened a live
panorama with the clock, Back, and Go here controls visible. The cached
model shuffles recommendations, hidden spots, and bookmarks together
before choosing up to 50 views. The port now shuffles the recovered
recommendations and hidden spots before applying that limit. Bookmark
inclusion, timed advance, and return still need verification.

The slideshow playlist now includes saved favorites using the recovered
bookmark field mapping. A controller test verified the 60-second
advance and that Back returns both displays to the title and clears
the timers. If every location in a playlist fails consecutively, the
controller returns to the title, matching the cached error limit.

A background North American Cemu run played a land panorama, advanced
automatically to a different underwater panorama, and returned to the
later carousel via the GamePad Back button. The carousel retained the
Slideshow selection. The run did not seed a saved favorite or simulate
a fully unavailable playlist.

The Records data adapter reads saved `wataru` entries without writing
to the save. It follows the cached completion flag (4096) and uses the
recovered US English date pattern. Local checks covered completed and
unfinished entries, invalid save JSON, and write failure with retry.
The GamePad and TV Records views use this adapter.

Cemu opened the later Records screen from the title and showed a
0 / 28 count and the first recovered illustrated hint. The controller
now initializes through Main's view-model dispatcher. The later build
also supplies four recovered Records labels and a page-top callback.
Subsequent captures below cover the TV pin, the restored labels, and both network-backed hint types.

A Cemu fixture with one completed Records entry displayed 1 / 28, the
localized completion date, the illustrated clue, and Go here on the
GamePad. The fixture injects the completion into the Records reader
and lacks the gameplay encounter hooks, so this capture verifies
rendering from supplied data. Its TV view displayed live map tiles and the numbered record
pin. The live map replaces the original server-delivered static image.
The build now copies the corresponding original character icons for
completed records. Those icons and complete map tile coverage remain
to be checked visually.

Cemu displayed the panorama clue for Record 16 using its recovered
heading and pitch. The isolated catalog was reordered to put that clue
at the top for capture. Normal builds preserve Nintendo's record order.
The map clue uses the original 220-by-140 dimensions and recovered
coordinates with Revival's local map renderer.

Cemu also displayed the road-map clue for Record 25 at its recovered
San Francisco location. The fixture promoted that record for capture.

The later panorama view now projects hidden Records characters from
the recovered heading, height and distance, and awards their saved
completion only when the visible character is tapped. The Records view
refreshes when progress changes. Sprite sizing is an approximation
based on the cached scale and the current camera projection. This path
needs a live discovery test. The fragment controller checks follow below.

The isolated controller checks verified Records hit testing and
one-time persistence. The eight fragments now use their recovered
artwork and placement data. A linked fragment requests its recovered
destination and does not update Records progress. A controller fixture
verified that transition and suppression of repeated taps on the same
visit. Cemu verified a live traveler discovery and a linked fragment
traversal. Original capture animation parity remains open.

In the isolated North American v144 Cemu fixture, opening Records and
clicking the GamePad Back arrow returned to the mode selector. The B
shortcut uses the same navigation binding and still needs a controller test.

Record 18 has a recovered availability window of 17:00–23:00. Its
marker and collection now follow the local clock. Controller tests
cover the exact opening and closing minutes and a window that crosses
midnight. Timing and save persistence still need a live Cemu encounter.

The recovered discovery code sets an unread flag and clears it when
Records opens. Revival now uses that flag on the later mode selector.
The controller test verifies that acknowledging the notice preserves
the discovery entries and writes only once. The notice still needs a
visual check in Cemu.

Nintendo’s August 2014 [Mystery Travelers feature](https://www.nintendo.co.jp/nintendo_news/sp/140806/wii_street_u/index.html)
shows three steps on GamePad: inspect an illustrated Records clue,
locate its subject on the map, and look around the corresponding
panorama. The last screenshot shows a green touch prompt and four
corner brackets around the visible traveler. The large speech bubbles
belong to the article’s presentation. The screenshot is evidence of
the pre-collection interaction, with the post-tap animation still
unverified. Revival now displays a “Tap to discover” label above the traveler.
Controller tests verify that the label is shown for travelers and hidden
for fragments. Its positioning has yet to be checked in a live panorama. The isolated notice test stopped at startup
before capturing the mode selector.

Nintendo's [official update history](https://www.nintendo.co.jp/wiiu/whxj/softupdateinfo/index.html)
dates the first hidden-character hunt to February 12, 2014, alongside
route search and slideshows. It records four additional characters on
August 6, two on August 20, and two on April 23, 2015. The April update
also removed live map weather when its data feed ended. The November
12, 2014 stamp update was for Miiverse posts. The update notes do not
identify individual catalog entries by ID or describe the acquisition
animation.

Entering Street View while a slide is loading now waits for that
panorama and initializes the slide heading before switching to
interactive controls. A controller test verified that a queued
entry on the first slide keeps both its panorama ID and its 90°
heading. The TV handoff still needs a current Cemu capture.

The [February 2014 update recording](https://www.youtube.com/watch?v=1wlPWS1PhEI)
provides TV reference footage. Around 0:45–1:35, the panorama pans
beneath the location label at upper left, clock at upper right and
imagery attribution at the bottom. Around 2:40, the TV shows a
controller tutorial. Around 4:50, route playback shows the whole
route, its moving position marker and a panorama inset at lower
right. Later footage also shows a full-screen route panorama. Use
these as TV comparison points independently of the GamePad layout.

The isolated Cemu comparison showed Revival playing the slideshow on
GamePad while the TV kept a satellite map and panorama inset. The 2014
recording shows the panorama filling the TV during slideshow playback.
The controller now selects the TV panorama on entry and requests the
TV map again when entering interactive Street View. The updated
two-screen transition still needs a Cemu capture.

A follow-up Cemu capture still showed the satellite map when the
replacement was requested during view initialization. The controller
now requests the TV panorama after the first slide is displayed,
when the startup view transition has finished. This revised timing
has yet to be verified in Cemu.

A North American Cemu fixture verified the deferred TV transition.
The slideshow filled the TV with Saint Basil’s Cathedral in Moscow,
including the location label and clock. Tapping Go here kept the same
panorama on GamePad, showed navigation controls and returned the TV
to the map and panorama inset. Captures are in the local test folder
`slide-handoff.rnfIJo` under `positioned-*.png`.

The slideshow handoff now respects the user's TV map preference.
Controller checks verified both values, including when Go here is
pressed before the first panorama finishes loading. The TV-map-off
case still needs on-screen confirmation in Cemu.

The Cemu TV-map-off check passed using a separate Aroma plugin config
with `tv_map_and_satellite` set to false. Go here kept the panorama
on both screens, showed GamePad navigation controls and removed the
slideshow clock. Setting the Cemu bridge environment variable alone
left the Aroma plugin's map preference active in this fixture.

A fresh copy of the isolated MLC with a Records notice fixture stopped
on the startup spinner. The save database contained neither the test
seed nor a Records entry. This run provides no evidence about the
notice rendering or persistence.

The Records controller now rechecks the current camera when a tap
arrives. A regression test verifies that turning away before the
next overlay refresh prevents collecting a traveler at the old
screen position. A fixture with directly seeded WebKit storage
still stopped at startup, so the Cemu notice test remains open.

With the isolated MLC and seeded Records save held fixed, Cemu reached
the mode selector with the current Records controller and reached
Records after swapping in the current view model. The startup stall
reproduced with the earlier title notice hook installed. Notice
rendering now runs in the existing title refresh after the GamePad
element is available. A fresh Cemu pass is needed to verify the notice.

Cemu booted to the later mode selector with the revised notice
hook installed. Opening Records rendered the seeded first entry
with Go here. The title capture did not show a notice, the
automated Back tap left Records open, and the copied WebKit database
still showed the seeded unread flag after exit. The complete notice
cycle remains unverified.

The bundled GamePad template references two image fields absent from
the replacement view model. They now have defined empty values.
The catalog currently uses clue types 2, 3, 4 and 6, so this is
defensive binding coverage and does not establish the cause of the
partially rendered fixture. TV map initialization also guards against
a view callback arriving before the TV root exists.

The Cemu lifecycle retest reproduced the partly bound Records screen.
The Back tap left that screen open and the copied save retained
`head.getFlag = 1`. The isolated title now exposes exceptions from
the Records template binding on-screen for the next reproduction.

The synchronous template-binding exception overlay stayed blank
during another reproduction. The isolated fixture now also traces
catalog request failures and exceptions during asynchronous row
population.

The deferred row-population trace caught a WebKit TypeError inside
Records refresh before the count changed from 0 / 0. The earlier
synchronous binding trace did not cover this callback. The fixture
now includes the exception line and stack where WebKit provides them.

With the ES5-compatible controller installed, the same instrumented
Cemu fixture displayed 1 / 28 and the clue list without the TypeError.
The fixture has one seeded discovery and prioritizes the map clue.
This verifies loading and rendering with the revised controller.

Cemu verified the visible Records notice cycle with the ES5
controller. The title showed the unread badge, Records showed 1 / 28
and a rendered map clue, and the GamePad Back arrow returned to the
title with the badge cleared. The test used a seeded discovery.
The disk still held the original unread flag after the automation
terminated Cemu, so persistence through a clean exit remains open.
Captures are `ack-before.png`, `ack-open.png` and `ack-back.png`.

The North American hardware candidate was deployed through FTP to
`wiiu/sdcafiine-cake/0005000010132000/Wii Street U Revival - Current`.
All 774 files were read back and compared before the directory was
made selectable. The Records and slideshow payloads match the
current source. This proves the transfer. Hardware boot, both menu
selections on hardware, and live discovery persistence remain open.

The deployed overlay contains distinct original and later templates
for the TV and GamePad title screens, GamePad Settings and GamePad
pause menu. Each pair was checked against its index references.
ViewManager selects the later template only when original menus are
disabled. This package check supplements the earlier Cemu captures.

The exact hardware overlay booted in Cemu with Original Menus enabled
and displayed the North American terms screen with both button labels
visible. This run stopped at the consent screen. Earlier isolated
menu fixtures cover title and Settings navigation beyond that point.

A second Cemu run used the deployed USA overlay with only a local
startup fixture change that goes to the opening sequence without
recording consent. Original Menus enabled displayed the legacy
GamePad mode selector with Settings and Help. Capture:
`deployed-legacy.5Y2Agp/menu.png`.

On the same deployed-overlay Cemu fixture, disabling Original Menus
displayed the later carousel and Records button. A tap on Records
produced a white GamePad frame at the five-second capture point,
so this run verifies menu selection but not Records navigation with
the deployed package. Earlier Records captures used a separate
instrumented fixture.

Comparing the white-screen build to the passing fixture identified
an old GamePad Back binding that called a removed view-model method.
The USA Cake overlay now uses the same replace binding as the
passing fixture. The corrected file was verified over FTP.

Retesting the corrected deployed USA overlay in the Cemu startup
fixture opened Records at 0 / 28 with the first illustrated clue.
Tapping the GamePad Back arrow returned to the restored selector.
The test used a held mouse press so Cemu sampled both touch edges.
Captures: `deployed-legacy.5Y2Agp/held-records.png` and
`deployed-legacy.5Y2Agp/held-back.png`.

The clean-save live encounter fixture reached the recovered Merlion
Park panorama (Record 5, February 2012 imagery) in Cemu using a
fixture-only entry point. The initial camera was tilted down and
the traveler was outside the captured view. This confirms the
panorama loads and leaves marker interaction and persistence open.

The Merlion fixture still showed the walking guide and a downward
camera after a one-shot gyro realignment. The next test uses the
ordinary manual camera setter and disables the fixture's gyro mode
explicitly. This is test setup only and has not been deployed.

The manual-camera Cemu fixture displayed the actual Record 5
traveler and Tap to discover prompt over the recovered Merlion Park
panorama. The capture showed the prompt shifted to the right.
The controller now includes the prefixed WebKit transform used
by Wii U's renderer. Capture: `live-traveler.XocoxX/manual.png`.
Collection and restart persistence remain to verify.

In the Merlion fixture a GamePad press on the traveler removed its
marker, and the prefixed prompt was centered before the press.
The WebKit database did not yet contain `wataru` after the short
test ended. The visible interaction is confirmed; reopening Records
in the same session and a clean restart are needed to confirm the
save path. Captures: `collect-before.png` and `collect-after.png`.

A fresh Records save and actual GamePad tap at Merlion Park produced
1 / 28 in the same Cemu session. The fixture opened Records
automatically after the normal touch handler reported success. The
fixture did not seed progress and the automatic navigation is test
only. Capture: `live-traveler.XocoxX/count.png`. The same-session
count confirms the discovery reached the Records reader.

The recovered SaveData controller writes Records through
`localStorage`, the same mechanism used by Revival. No separate
Records flush call appears in the recovered controller. The live
Cemu fixture had one local-storage database and no alternate
journal after shutdown. The in-session count proves the write
was visible to the app, but this disk inspection does not prove
a clean title shutdown or persistence.

Cemu displayed the Records icon in the restored Street View pause
menu with the stacked navigation binding present. The first
automated press did not open it and the subsequent upper-left tap
opened Search. Pause-menu navigation is still unverified.

The pause view has z-index 1000 while Records originally had no
explicit layer. That can leave the pause menu above a pushed
Records view. The later-mode stylesheet now places Records
above pause. The revised stack still needs a Cemu test.

Cemu verified the raised Records layer. Tapping Records from
the restored Street View pause menu opened the 0 / 28 clue list
above it. Tapping the GamePad Back arrow returned to the same pause
menu, with Merlion Park still shown in its map. Captures:
`pause-layer-open.png` and `pause-layer-back.png`.

The updated USA Cake overlay was verified over FTP and retested
locally in Cemu. The title Records button still opened the 0 / 28
clue list, and Back returned to the mode selector with the same
stacked binding used by the pause menu. Captures:
`deployed-legacy.5Y2Agp/stack-open.png` and `stack-back.png`.

The local title includes an NWF fallback whose `returnToMenu`
only logs. The native path delegates to the loaded NWF system
object, so merely calling the method does not prove a title exit
in Cemu. In the Merlion run the title stayed live. The restart
test must observe a real shutdown and reload before drawing a
conclusion about disk persistence.

A fixture-only page reload after the live traveler tap returned to
the restored selector. The copied MLC database still had no `wataru`
row after the run. Reloading the local page therefore did not provide
evidence of a durable write in this Cemu setup.

A host-side file trace confirmed Cemu opened the expected isolated
`file__0localstorage` database for reads and for read/write access.
This rules out inspecting an unrelated MLC path in that run.
An O_RDWR open alone does not establish that the discovery was
committed. The next trace needs to observe writes and journal activity.

The targeted host trace of the Merlion test opened the WebKit
database read/write and probed for a rollback journal, but recorded
no database writes, journal creation or sync calls during the
capture. This describes the observed Cemu window only. It does
not establish a hardware save failure.

The next isolated persistence control writes the existing odometer
field after a successful traveler tap. Comparing that field with
`wataru` after the same shutdown can distinguish a general WebKit
write issue from a Records-specific one. This instrumentation exists
only in the local Merlion Cemu fixture.

The odometer control displayed 1.2 km alongside 1 / 28 after the
fixture's page reload and reopening Records. Neither `odometer`
nor `wataru` was in the SQLite database after stopping Cemu.
The observed behavior affects an existing title save field as well
as Records and is not evidence of a Records-specific disk failure.
Capture: `live-traveler.XocoxX/control.png`.

A package audit matched all 28 Records entries and eight fragments
to the unflagged recovered catalog entries by ID. Panorama IDs,
heading, height, distance, time windows and fragment links matched.
Each entry's referenced icon exists, and the packaged JavaScript
catalog matches the JSON used to build it. This verifies catalog
coverage, while only the Merlion encounter has a live tap capture.

The recovered fragment callback plays the collection sound and
waits 600 ms before resolving the link and starting the panorama
transition. The three linked pairs in this catalog are 010-01 to
010, 011-01 to 011, and 015-01 to 015. Revival currently resolves
these links after the recovered 600 ms delay. The target mapping
and delay passed controller checks, and the Everest traversal
passed the live Cemu test below.

The local Cemu fragment fixture loaded the recovered Record 15
source panorama and rendered its linked fragment at the recovered
heading. Capture: `fragment.iQf7CX/fragment.png`. The 600 ms
delay passes controller tests. The live destination transition
still needs a tap capture.

Cemu verified the linked Record 15 fragment traversal. A real
GamePad tap switched from the recovered source to the February
2013 Everest Base Camp panorama at about 5,322 m. The fixture
only set the initial location and camera. The production Records
handler performed the delayed transition. Capture:
`fragment.iQf7CX/destination.png`.

The Cemu-tested 600 ms fragment transition is installed in the
USA Cake overlay. The uploaded controller was read back byte for
byte. A physical Wii U launch and durable Records save test are
still pending.

The recovered Records revisit handler ignores taps after a drag
exceeding 16 pixels and plays the decide and map-jump sounds before
entering Street View. The replacement handler now follows that
behavior and explicitly checks that the entry is complete. The live
Go here transition still needs verification with this revision.

The revisit fixture rendered the seeded Record 5 completion
with its character icon, date and Go here button. The first
automated tap was above the button center, so the screenshot
verifies the entry presentation only. The corrected GamePad
coordinates for the next run are approximately (652, 366).

Cemu verified Go here for the completed Record 5 entry. The centered
GamePad tap loaded the recovered February 2012 Merlion Park panorama.
The fixture seeded the completed entry and leveled the camera.
The ordinary Records handler selected and loaded the destination.
Capture: `live-traveler.XocoxX/revisit-center.png`.

The Cemu-tested Records revisit handler was uploaded to the USA
Cake overlay and verified byte for byte over FTP.

Cemu displayed the Traveler discovered confirmation after a real
tap on the Merlion Park traveler. The message acknowledges the
discovery in Street View. Nintendo's stamp-acquisition animation
and Miiverse posting remain fidelity gaps. Capture:
`live-traveler.XocoxX/notice-catch.png`.

The current USA Cake overlay also includes the Cemu-tested
Traveler discovered message. The recovered controller records
the completion on tap, waits 2,000 ms for the capture animation,
then shows a separate stamp dialog. Revival's confirmation
appears immediately for two seconds. Its timing and presentation
are an approximation of the recovered flow.

Cemu captures at about 0.4, 2.4 and 5.4 seconds after the traveler tap
showed the confirmation absent, present and cleared, respectively.
The revision uses the recovered 2-second delay and 3-second display
duration. The USA Cake overlay was updated and read back over FTP.
The original animation and stamp art presentation remain different.

On physical Wii U, FTP readback from the running title's mounted
content matched the deployed slideshow controller, Records
controller and catalog, pause template and Records view model.
This confirms the USA overlay is mounted. The console repeatedly
returned `450 Device or resource busy` for the WebKit database
while the title was active. Hardware persistence requires observing
a discovery after a full exit and relaunch.

The cached Street View controller limits the undiscovered Traveler prompt
to the center of the GamePad view and sets the prompt scale to 30 divided
by the camera field of view. The later title's GamePad template uses
four copies of the corner texture, and the cached stylesheet supplies
the prompt background and text size. The updated overlay now uses those
assets, message 741, and the recovered center thresholds. The overlay
still projects the character in JavaScript. Its perspective and apparent
size need a same-view comparison in Cemu.

A new isolated Cemu run displayed the legacy selector on both screens
and the later carousel with Records and Slideshow. Opening Records from
the later title reproduced a stuck Back control. The restored close
handler returned both screens to the carousel in the same fixture.
Selecting Slideshow displayed its TV location label, clock, GamePad
Back, and Go here controls. The isolated run showed no panorama imagery,
so slideshow playback and the Traveler's visual alignment remain
unverified in this build.

A follow-up isolated Cemu run loaded the local Heron Reef imagery
manifest and selected S011 as its only slideshow entry. The panorama
rendered on both screens and panned between captures. Go here kept
the reef on the GamePad and brought back the TV map view and panorama
inset. The isolated map background had no tiles. Tapping the GamePad
R Camera control opened the camera panel with a panorama still.
Captures are in `prompt-check.eIW2Cq`, from `reef-enabled.png`
through `reef-camera.png`. The single-entry fixture exercises the
handoff but does not verify transitions between different slides.

A second offline Cemu fixture used two Heron Reef entries and shortened
the interval to nine seconds in the fixture only. Captures show the
slideshow changing between the turtle panorama and Catlin transect
13-002 on both displays, with the TV label changing to match. One
transect capture shows a triangular overlay on both displays, so the
sequence verifies advancement and label synchronization but leaves
the overlay artifact open. See `prompt-check.eIW2Cq/two-cycle-1.png`,
`two-cycle-3.png`, and `two-slides-second.png`.

The Catlin triangle is present in the local panorama imagery itself.
A mosaic assembled directly from the level-3 JPEGs shows both halves
at the horizontal wrap seam. It also appeared in Cemu with navigation
arrow opacity forced to zero for the comparison. The diagnostic
renderer change was discarded. See
`prompt-check.eIW2Cq/catlin-source-tiles.jpg`.

The Heron Reef discovery fixture entered Street View from Slideshow and
set the camera to the recovered Record 1 heading of 252 degrees, with
pitch and roll zero. Cemu displayed the diver and centered Touch prompt.
Tapping the diver removed the prompt and displayed Traveler discovered.
The test used the production encounter catalog and discovery handler.
Only the starting camera and slideshow location were forced in the
fixture. The diver appeared small relative to the prompt. This confirms
visibility and interaction at the recovered heading but does not establish
the exact visual scale or validate the photographer under GamePad roll.
Captures: `prompt-check.eIW2Cq/traveler-manual.png` and
`prompt-check.eIW2Cq/traveler-reef-touch.png`.

The Half Moon Island fixture displayed Record 3 at its recovered
155-degree heading beside the penguin colony. The photographer
appears about 30 pixels tall in the 854×480 GamePad capture. The
Nintendo reference uses a tighter crop, and the exact reference
camera and native sprite projection are still unresolved. The timed
camera changes did not move the Cemu view, so this capture verifies
initial visibility only. The recovered template also confirms a
230-pixel touch target scaled by field of view. Discovery now accepts
taps inside that target when the prompt is visible, and the Records
test checks both inside and outside taps.

A follow-up Cemu fixture fed the same camera angles to the panorama
renderer and overlay. Raising yaw by 0.035 turns moved the photographer
about 91 pixels right along with the scene. Adding 0.1 turns of roll
moved him up and left and tilted the sprite with the terrain. The
prompt stayed upright and centered on the sprite. Captures are
`prompt-check.eIW2Cq/axis-level.png`, `axis-yaw.png`, and
`axis-roll.png`. This checks rendered alignment with controlled camera
angles. It leaves the real GamePad sensor path and reference-size
comparison open.

The native SphereView comparison used the recovered photographer
texture, catalog yaw, altitude, depth, rotation and scale. At the same
Cemu camera as the JavaScript overlay, the native sprite was roughly
twice as tall and about 124 pixels above the overlay sprite. The overlay
had treated the two native scale arguments as full extents and applied
the opposite pitch sign. Corrected both in the source and ran the updated
Records regression checks. See `prompt-check.eIW2Cq/photographer-native.png`.
The native capture precedes those source changes.

The corrected overlay was then captured in the same Cemu view as
the native sprite. Both occupy approximately the same position and
height above the penguin-colony rocks. The fixture switched rendering
methods without changing camera or panorama. See
`prompt-check.eIW2Cq/matched-native.png` and `matched-overlay.png`.
This confirms the size and pitch correction for the photographer at
that camera angle. The comparison does not cover every encounter pose.

The recovered GamePad Street View template uses screen-centered
finder brackets for both Travelers and fragments. Its controller
cancels the projected position in the bracket transforms, while the
invisible touch target follows the sprite. The overlay now follows
that layout and uses the same fixed top instruction position. The
updated layout still needs a new Cemu capture.

Cemu captured the updated GamePad finder before and after a controlled
0.025-turn yaw change. The photographer moved about 65 pixels right
while the brackets and Touch label stayed in the same screen position.
Looking away vertically also hid the finder while leaving the sprite
visible. See `prompt-check.eIW2Cq/finder-level.png`,
`finder-level-yaw.png`, and `finder-centered.png`.

The photographer was tapped after the controlled yaw change. The
GamePad displayed Traveler discovered, and the Street View pause
menu's Records entry showed 1 / 28. Back returned to the pause
menu. Captures are in `prompt-check.eIW2Cq/photographer-discovered.png`,
`photographer-records.png`, and `photographer-records-back.png`.
After exiting via Cemu's File menu, the isolated WebKit database
still contained only the two language keys. This reproduces the
earlier session-only persistence observation with the photographer.

The recovered `MargeFile10.js` catch handler sets discovery flag 4096
and notice flag 1 through `SaveData.setWataruData`. The implementation
in `MargeFile01.js` serializes the same `wataru` key and writes it
directly to WebKit localStorage. There is no additional commit call
on that path. This confirms the Revival's persistence format and
storage API match the recovered code. The standard North American
SDCafiine overlay received and read back the corrected photographer,
finder, and Records navigation files. Physical restart persistence
still needs an observation.

The discovery confirmation now uses the corresponding stamp art
from the local title, matched by the recovered catalog's character
number. The current implementation keeps Revival's confirmation
text and timing. The original modal and its capture animation
remain distinct, and the stamp rendering still needs a Cemu capture.

Cemu displayed the binoculars stamp beside Traveler discovered after
a GamePad tap at Half Moon Island. The capture uses the restored
catalog association from character 10 to `10_sky_camera_stamp.png`.
See `prompt-check.eIW2Cq/photographer-stamp.png`. This verifies the
Revival confirmation, while the original modal and capture animation
remain open.

A four-second Cemu recording shows the finder contracting and fading
after the photographer tap, followed by the stamp confirmation. The
recording is `prompt-check.eIW2Cq/capture-animation.mp4`. The current
effect approximates the recovered timing and corner motion. The
original separate stamp dialog remains a fidelity gap.

The recovered original confirmation is a three-second dialog that
temporarily blocks movement after the two-second acquisition delay.
Its text refers to using the stamp on Miiverse. Revival currently
keeps the verified non-modal Traveler discovered confirmation,
with its styling in the GamePad stylesheet. The blocking dialog and
its behavior on both displays remain open.

Cemu verified the blocking confirmation with TV Street View enabled.
Both displays showed the stamp and Traveler discovered. A GamePad
menu tap during the confirmation did not open the menu. The same tap
opened it after the three-second timeout. See
`prompt-check.eIW2Cq/dual-stamp.png`, `dual-stamp-blocked.png`, and
`dual-stamp-resumed.png`. This uses the original input flags and
timing with Revival's confirmation artwork and text. TV map mode
still needs a comparison.

Cemu's TV map run showed the stamp confirmation on GamePad only,
because the TV map owns a separate view model. The overlay now falls
back to the visible TV map container when the Street View TV pane
is inactive. The baseline capture is
`prompt-check.eIW2Cq/map-stamp.png`. The amended map display needs
a repeat run.

The TV map retest displayed the stamp on both screens while keeping
the TV panorama inset visible. See
`prompt-check.eIW2Cq/map-stamp-retest.png`. The isolated fixture
does not provide background map tiles.

Message 740 supplies the recovered numbered confirmation. The
Half Moon Island replay displayed “Gotcha, Number 3!” below
Traveler discovered on both the GamePad and TV map, with the
binoculars stamp and the TV inset visible. See
`prompt-check.eIW2Cq/numbered-stamp.png`.

Cemu displayed the Record 16 photo clue and scrolled it fully into
view. The isolated fixture moved that entry to the top for testing
and used the existing cached fallback, since it did not run the
live thumbnail bridge. The bridge test separately verifies that the
recovered heading and pitch are requested before fallback. Four of
the five photo clues have an exact panorama match in the inspected
cache index. Record 17 has a nearby Arc de Triomphe cache entry with
a different ID, so the original view remains unverified. See
`prompt-check.eIW2Cq/photo-clue-scroll.png`.

Record 17 now falls back to the curated Traveler 17 Arc de Triomphe
preview when its recovered panorama request fails. The cached image
is from about 14 metres away and has a different panorama ID. Cemu
displayed the fallback in the Record 17 photo card with the original
number and undiscovered state. The fixture moved the entry to the top
for inspection. See `prompt-check.eIW2Cq/photo-clue-17.png`.

The title-origin Back regression was reproduced after scrolling the
Record 17 card. With the explicit title-origin binding installed,
the same GamePad Back action returned to the later carousel.
Captures: `prompt-check.eIW2Cq/back-origin-matched-before.png`
and `back-origin-matched-after.png`.

A Cemu keyboard profile mapped the X11 Left and Right keys to the
emulated GamePad D-pad. From Street View, Right selected Slideshow,
another Right wrapped to Walking, and Left wrapped back to Slideshow.
The selected artwork and caption changed together. See the three
`prompt-check.eIW2Cq/dpad-x11-*.png` captures. The earlier fixture's
wx key constants did not deliver D-pad input under X11.

Cemu also verified the controller B binding after scrolling Records
from the title. The isolated X11 profile mapped the X key to emulated
GamePad B. The Records view closed and the carousel returned. See
`prompt-check.eIW2Cq/b-close-before.png` and `b-close-after.png`.

The same GamePad B binding returned from Records to the Street View
pause menu when Records was opened there. The test entered the Half
Moon Island panorama through Slideshow, opened the pause menu, then
opened Records and pressed B. See `prompt-check.eIW2Cq/pause-b-before.png`
and `pause-b-after.png`.

With Original Game Asset Menus enabled, the current test overlay
booted to the legacy A/X mode selector on both displays. Help opened
on GamePad with the legacy selector behind it, and GamePad B closed
Help and returned to the selector. See
`prompt-check.eIW2Cq/legacy-final-back.png` and
`legacy-final-help-closed.png`.

The legacy Cemu run also entered Street View using emulated GamePad A.
Its Y-menu button opened the original pause layout, with no later
Records or Route View controls. GamePad B returned to the panorama,
and the TV retained the map and panorama inset. The isolated fixture
had no TV background map tiles. See `prompt-check.eIW2Cq/legacy-pause.png`
and `legacy-pause-closed.png`.

A search across the isolated Cemu profile found one WebKit localStorage
database and no alternate database or journal. The file still contains
only the language entries. The prior hardware readback artifact is
zero bytes and contains no SQLite tables, so it cannot establish a
console write or a console save failure.

The recovered North American Records map uses latitude 41.5,
longitude -73.98497 at zoom 2. Its pin calculation explicitly clamps
southern latitudes to -60 degrees. The overlay matches that convention.
Half Moon Island's actual latitude would place its marker at about
y=720 on the 720-pixel display. The original clamp keeps the pin visible.

A French-language Cemu fixture forced the recovered locale in the
localizer and displayed Archives as the Records header without
clipping. The fixture still used the older hardcoded-label HTML,
so its English distance, count and date labels are not evidence
about the newly generated label bindings. The panel capture is
`prompt-check.eIW2Cq/records-fr.png`.

With the updated Records bindings installed, the isolated French Cemu
fixture displayed Archives, Distance parcourue, Secrets découverts, and
Date et heure together. All four labels fit in their existing GamePad
layout. Capture: `prompt-check.eIW2Cq/records-labels-fr.png`. The fixture
forces the locale and opens an undiscovered record, so this run does not
cover system language selection or the discovered-only Go here button.

The slideshow now suppresses Guide coverage in both the map overlay and
the native TV renderer. On entry and exit it refreshes existing TV maps
without changing the saved Guide preference. Both GamePad pause
templates display the original Off label during the slideshow override,
and the controller ignores Guide toggles during that time. Source checks
confirmed the patch points in both isolated Cemu templates. A controller
test confirmed both saved preferences survive a slideshow round trip.
The active slideshow controller normally intercepts pause input, so the
Off label has yet to be observed in an actual slideshow menu render.

The North American cache confirms the normal Slideshow timing directly.
`MargeFile10.js` sets a 60-second pan, 30-minute title return and 50-view
limit. `MargeFile05.js` applies a constant yaw increment while the slide
is playing, for 0.8 panorama turns at the nominal 60 updates per second.
Revival now uses a constant elapsed-time pan. The old one-second ramp was
not present in the recovered update loop. A matched Cemu camera capture
for this change remains open.

The recovered slideshow update loop calls `setLookAt(yaw, 0.025, 0)`.
The model negates pitch before passing it to the renderer, so Revival's
direct renderer override now uses -0.025 turns once the panorama is
ready. The initial loading pose stays with the native renderer. The
visual comparison on both screens is pending.

The isolated Cemu fixture with the constant sweep and recovered tilt
rendered Half Moon Island on both displays. The TV showed the location
and clock, and the GamePad showed its clock, Back and Go here controls.
See `prompt-check.eIW2Cq/slide-camera-check.png`. The fixture pins the
playlist to a known panorama for visual testing.

The recovered Go here handler passes the catalog heading (`yawsv`) into
the Street View entry and plays Decide and Jump Map. The Revival handoff
now uses that heading instead of the current sweep position and dispatches
the same two cues. It keeps the already loaded panorama. The camera and
audio handoff still need an emulator comparison.

Cemu verified Go here from a moving Half Moon Island slide. The GamePad
returned to normal Street View in the same panorama and the TV returned
to the saved map presentation with its panorama inset. The test fixture
does not supply TV background tiles. Captures:
`prompt-check.eIW2Cq/slide-handoff-before.png` and
`prompt-check.eIW2Cq/slide-handoff-after.png`. These images verify the
mode handoff and visible camera change. They do not independently measure
the exact heading or verify the two sound cues.

A controller test independently verified the Half Moon Island handoff
passes the catalog's 155-degree heading in renderer units and dispatches
Decide, Jump Map and Street View music in that order. This verifies the
calls and arguments. The screenshot run did not record audio output.

Both cache variants advance immediately when a slideshow panorama fails
and return to title after exhausting the playlist. Revival now gives
the slideshow controller ownership of those failures, clears the
transition flags and schedules the next panorama on the next event-loop
turn. This prevents ordinary Street View error dialogs from taking over
the slideshow. A controller test exhausted a two-panorama playlist and
returned to title.

Cemu verified the all-failed slideshow exit with an isolated playlist of
two unavailable panorama IDs. A 12 fps recording shows the destination
transition followed by a return to the selected Slideshow card without
a blocking Street View error dialog. See
`prompt-check.eIW2Cq/slide-failure-run.mp4`. The controller test separately
verified that it advances to the second entry before returning. The
fixture playlist file was restored after recording.

Cemu verified Slideshow reads a favorite through the original bookmark
save interface, renders its Half Moon Island panorama on both displays,
and shows the custom name My Antarctic Favorite on the TV. The isolated
fixture supplied one in-memory bookmark and an empty catalog to make
selection deterministic. This tests consumption of saved data, while
restart persistence remains a separate check. Capture:
`prompt-check.eIW2Cq/favorite-slide.png`. Both fixture files were restored.

The source SaveMii archive is `Wii Street U [00050000-10132000].7z`.
All 17 entries from the separate `wiistreetu-client-code.zip` matched
raw WebKit cache payloads in that save archive by SHA-256. The 7z
also contains the per-user localStorage files and cache indices.

The later cached RecommendModel reads the public spot list. Slideshow
separately combines public spots, hidden spots and bookmarks. The
North American catalog has 99 public IDs and 23 hidden IDs with no overlap.
The generator now carries hidden IDs alongside the merged catalog and
filters them and the synthesized puzzle locations out of the later
Recommended Areas list. Slideshow still uses all 122 original locations,
and the original menu path still reads its original list. The generated
patch points were checked against the Cemu fixture. The list still needs
an on-screen regression check.

A generator test used the SaveMii archive's matching extracted catalog
and the Cemu fixture's 96 legacy recommendations. The generated
RecommendationData method returned exactly 99 public entries in later
mode and the original 96 entries in legacy mode. It excluded all 23
hidden IDs and synthesized puzzle IDs from the later list.

Cemu opened the updated Recommended Spots list through the GamePad
pause menu with the filtered catalog installed. The first page showed
numbered public entries and their previews, including Waikiki, Shibuya,
and Monte Carlo. Capture: `prompt-check.eIW2Cq/recommended-later.png`.
The generator test verifies membership across the full list.

Selecting Shibuya in the updated Recommended Spots list reached the
correct destination prompt in Cemu. The prompt still covered the prior
Half Moon Island panorama at the follow-up capture, so this run does
not verify Shibuya arrival or the TV presentation after arrival.
See `prompt-check.eIW2Cq/recommended-shibuya-arrival.png`.

Shibuya's recovered S007 catalog uses a different panorama ID from the
legacy S007, although their catalog arrival coordinates are about four
metres apart. The offline cache keys its replacement scene by the legacy
ID. Revival now allows a recovered ID to use the same cache entry when
the stable spot ID matches and the two catalog positions are within the
existing 12-metre cache radius. The replacement imagery is already in the
pack. The amended arrival path still needs a Cemu retest.

The Cemu retest with the recovered-ID alias reached Shibuya from the
S007 recommendation. Both screens displayed the arrival banner, and
GamePad rendered the cached Shibuya intersection dated June 2013.
See `prompt-check.eIW2Cq/shibuya-cache-arrived.png`. This confirms the
cached replacement scene path. The exact recovered panorama ID and
the live tile service are separate from the replacement imagery.

After Shibuya's arrival banner cleared, Cemu displayed its panorama in
the TV map inset and on the GamePad. Tapping the GamePad display switch
moved the same panorama to full-screen TV while keeping GamePad Street
View active. Captures: `prompt-check.eIW2Cq/shibuya-map.png` and
`prompt-check.eIW2Cq/shibuya-tv-panorama.png`. Background TV map tiles
were unavailable in this fixture, so only the marker and inset are
verified for the map presentation.

A full payload inventory found 36 cache files in the SaveMii archive.
Beyond the client-code ZIP, they include three unique payloads: two
alternate script bundles with the same named function definitions as
the matching MargeFile10 and MargeFile01 bundles, and a third catalog
with 20 Travelers. The latter still has 99 public spots, 23 hidden
spots, 11 routes and eight puzzle fragments. Its route, message, Help
and discovery sections differ. The cache indexes list JavaScript, JSON
and CSS responses and contain no standalone HTML paths. The alternate
scripts still need a behavioral diff before assigning them to a menu
revision.

A statement comparison dates the extra MargeFile10 bundle to the
client's internal version `0.1.0.0.04153d` and map channel 1.0. The
closest bundle already in the ZIP identifies as `0.1.1.1.04242d` and
channel 1.11. Between those two bundles, the Records hint map request
widens from 160 to 190 pixels at the same 140-pixel height, and the map
API request moves from 3.14 to 3.16. The extra MargeFile01 differs
from the closest ZIP copy only in the recommendation preview helper.
These variants provide evidence of earlier behavior and do not replace
the later 28-Traveler restoration reference.

A separate desktop Cemu launch used the prepared title and the actual
WiiStreetU-Direct WUPS plugin. Cemu logged the plugin mapping and its
wsudata mount. The first start hit the known pre-menu null jump with
the emulator-provided keyboard. Loading the local native system
libraries resolved it and both windows reached 60 fps. The launch
uses a separate profile with Original Game Asset Menus off and no
forced camera, locale or playlist. Detailed logging is explicitly off
in the profile for subsequent launches. This is an emulator check
with the real plugin, while native hardware remains a separate check.

The desktop Aroma-plugin test initially stayed white with a profile
containing only language keys. Importing a copy of the original
SaveMii localStorage brought the same boot path to the title. This
verifies the returning-user case. A fresh-profile consent flow still
needs a dedicated retest. The recovered stylesheet now resolves title
artwork relative to the overlay root. The desktop retest showed all
three carousel cards plus Records, Settings and Help after that change.

The forward-step controller uses shorter polls of the local Aroma
worker. Tests exercise the 80/160/320/360 ms backoff, successful delivery
past 12 seconds, and expiry after 85 polls at the 30-second deadline.
The in-game walking comparison and the revised Aroma binary remain
pending.

A subsequent desktop retry with the real Aroma plugin reached the
updated carousel in the separate language-only Cemu profile. The title's
normal Terms of Use check was present in Main.js, and the archived save
was not imported into this profile. The capture
`first-launch.MeMrkk/current.png` confirms the carousel appeared. It does
not establish whether the prompt was shown or dismissed in the session,
and the on-disk database still contained only the two language keys when
checked. The earlier white screen is therefore not confirmed as a
persistent fresh-profile startup failure.

The latest cached Records controller requests a 220 × 140 road map
at zoom 16. It uses the hintmap field to enable the clue and centers
on the Traveler's catalog position. Revival now uses that same center.
Record 25 is the only road-map clue in the later North American catalog,
and its stored hint coordinates equal its Traveler coordinates, so the
previous Cemu capture remains representative of its center.

Comparing all 99 later public recommendations with the local Cemu
offline pack found 76 exact catalog ID matches and 15 additional IDs
eligible for the coordinate-checked alias. Four have no cached scene
and four have changed arrival coordinates outside the 12-metre
radius. Those eight remain on the live lookup path for this pack.
The counts describe cache eligibility, not individual Cemu arrivals.

The local recommendation pack has no matching full scene for the
updated Great Barrier Reef, Mt. Fuji summit, Galápagos, or Dubai
International Airport cards. Sydney, Paris, Berlin and Nintendo
Headquarters retain older cached scenes at catalog positions 65.7,
77.0, 13.8 and 12.9 metres from the updated arrivals, respectively.
These results apply to the recommendation-pack lookup, independently
of any dedicated offline reef pack or other metadata provider.

The archived primary user's WebKit database encodes its Records
localStorage value as UTF-16BE JSON. It contains the original
`wataru` header with notice flag 0 and no completed Traveler entries.
The archive therefore supplies a real initialized Records save for
compatibility testing. A discovery written during an emulator session
still needs to be checked after restarting that profile.

The later cached startup selector uses the current clock's seconds
to index the public spots marked initial, in catalog order. The slots
are Shibuya (00–11), Paris (12–23), Los Angeles (24–35), Asakusa
(36–47), and London (48–59). Saved resume data takes precedence.
The recovered catalog is now emitted in its own order directly. The
legacy catalog and original clock-based selector are retained.

The matched Half Moon Island Cemu captures show the GamePad Guide
hidden during Slideshow and visible again after Go here with Guide
enabled. See `prompt-check.eIW2Cq/guide-restore-before.png` and
`guide-restore-after.png`. The latter capture also shows unexpected
roll after gyro is restored. This confirms Guide restoration but
leaves camera alignment open.

The ordinary Recommended Spots arrival passes the catalog yaw through
the movement handler, which can align to a nearby navigation arrow.
Go here currently keeps its loaded panorama and calls the alignment
wrapper directly. Inspection found that the wrapper forwards a null
roll to the native camera even when its caller supplies zero. It
applies explicit roll only to the cached pose while gyro is disabled.
Changing call order therefore does not demonstrate that the gyro-driven
display received a level roll. A fix needs a matched test of the native
camera path with gyro enabled and the same sensor orientation.

### Records catalog regression

The prepared North American hardware overlay passed catalog and projection
checks for Traveler IDs **001–028** and fragments **007-01, 008-01, 010-01,
010-02, 010-03, 010-04, 011-01, and 015-01** against the recovered save.
The runtime test verified packaged clue images and encounter sprites, tapped
every Traveler and fragment, rejected repeated taps, followed the recovered
fragment destinations, and reloaded all 28 flags from serialized storage.

Run `node tests/records_persistence.js /path/to/recovered/data.json /path/to/prepared/resource/records.json`
to repeat the checks. This test uses a supplied panorama ID and camera pose.
Live clue navigation, imagery availability, and save persistence after a
physical restart require separate checks.

The local Cemu recommendation cache contains exact panorama IDs for
Travelers 003, 005, 007–011, 013–016, 019–022, and 026–028. This is a
recommendation-cache inventory. Other imagery sources still need to be
checked for the remaining entries.

Fragment 008-01's panorama ID matched an older recommendation alias
that resolved to a different image. Since discovery compares the
loaded panorama ID with the recovered catalog ID, that shortcut could
land near the clue without showing the fragment. Exact Records and
fragment requests in restored menu mode now use matching local metadata
or request the original ID directly. The metadata regression reproduces
the alias collision and verifies the exact destination. If the original
capture is unavailable, the lookup reports failure. That case still
needs a verified imagery replacement.

The draft USA archive's offline reef data supplies Traveler 001 in
addition to the 18 exact IDs in its recommendation cache. Of the
remaining nine Travelers, a live metadata probe returned the exact ID
for 018, 023, and 024. It returned no usable original metadata for
002, 004, 006, 012, 017, and 025. Seven fragment IDs returned exact
metadata. Fragment 008-01 had no usable exact metadata in this probe.
The tile endpoint returned HTTP 403 for all 17 probes, so live imagery
availability is still unresolved. The original-ID lookup also retains
the existing coordinate fallback for ordinary walking, covered by the
metadata regression. An explicit encounter request still requires the
correct capture.

The rebuilt local USA validation archive passed the ZIP integrity and
all-catalog touch checks. Cemu booted the extracted overlay and opened
Records from both title and pause. Back returned to pause. A live
Merlion Park tap raised the count from 0 / 28 to 1 / 28. Closing and
relaunching that isolated Cemu profile returned it to 0 / 28. The
WebKit database still held its prior notice-only `wataru` value. This
is a reproduced emulator persistence failure and leaves physical
restart persistence unverified.

The background Cemu control for Traveler 005 started at the exact
Merlion panorama, aimed with the title camera, detected the projected
marker at GamePad coordinates (439, 170), and registered the tap.
The isolated copy's persisted database still contained only the
prior Records notice header. The first parallel camera pass displayed
the exact panoramas for 001 and 003, but did not land a tap, and 002
did not display its panorama. Those cases remain open.

The five updated Records-related overlay files were staged to the
North American hardware SD and verified by FTP readback. Existing
save files were untouched. The running hardware title's WebKit
database returned FTP status 450 (busy), so no persisted completion
count could be read from that session.

### North American encounter verification ledger

The catalog and automated touch checks above cover all IDs. This ledger
tracks the separate full-title Cemu runs and the source of exact imagery.
“Offline” refers to the USA archive data. An exact metadata response
does not verify tile delivery.

| IDs | Exact imagery evidence | Cemu encounter evidence |
| --- | --- | --- |
| 001 | Offline reef | Exact panorama, visible marker and successful tap on the stable-coordinate retry |
| 002 | No usable original metadata in the live probe | Packaged original-ID request selected the substitute and registered a discovery on the steadier camera retry |
| 004 | Offline Times Square substitute | Packaged original-ID request selected the substitute and registered a discovery in Cemu |
| 006 | Offline Bangkok substitute | Packaged original-ID request selected the substitute and registered a discovery; clue-aligned visual verification remains open |
| 003 | Offline recommendation | Exact panorama, visible marker and successful tap |
| 005 | Offline recommendation | Exact panorama, visible marker and successful tap; relaunch lost the discovery |
| 007 | Offline recommendation | Exact panorama, visible marker and successful tap on targeted retry |
| 009 | Offline recommendation | Exact panorama, visible marker and successful tap with steadier Cemu camera control |
| 010 | Offline recommendation | Exact panorama, visible marker and successful tap on targeted retry |
| 008, 011, 013 | Offline recommendation | Exact panorama, visible marker and successful tap |
| 014 | Offline recommendation | Exact panorama, visible marker and successful tap with steadier Cemu camera control |
| 015 | Offline recommendation | Exact panorama, visible marker and successful tap on targeted retry |
| 016 | Offline recommendation | Exact panorama, visible marker and successful tap with steadier Cemu camera control |
| 019 | Offline recommendation | Exact panorama, visible marker and successful tap on targeted retry |
| 020 | Offline recommendation | Exact panorama, visible marker and successful tap on targeted retry |
| 021 | Offline recommendation | Exact panorama, visible marker and successful tap with steadier Cemu camera control |
| 022 | Offline recommendation | Exact panorama, visible marker and successful tap on targeted retry |
| 026 | Offline recommendation | Exact panorama, visible marker and successful tap with steadier Cemu camera control |
| 027 | Offline recommendation | Exact panorama, visible marker and successful tap on targeted retry |
| 028 | Offline recommendation | Exact panorama, visible marker and successful tap |
| 012 | Original metadata unavailable; offline Cape Agulhas substitute rendered | Packaged original-ID request selected the substitute and registered a discovery in Cemu |
| 017 | Original metadata unavailable; offline Arc de Triomphe substitute | Packaged fallback registered a discovery; separate north-facing render shows the arch in the direction of the recovered photo clue |
| 025 | Original metadata unavailable; offline Lombard Street substitute | Packaged March 2011 fallback shows the brick switchback and marker in the same Cemu frame; tap registered |
| 018 | Exact live metadata and tiles | Hidden after aiming at 16:00; visible and accepted a tap at 17:00 in the Cemu clock fixtures |
| 023 | Exact live metadata and level-2 tiles | Exact panorama, visible marker and successful tap with steadier Cemu camera control |
| 024 | Exact live metadata and tiles | Exact panorama, visible marker and successful tap on targeted retry |
| 007-01 | Exact live metadata and eight level-2 tiles delivered through the Aroma transport | Exact panorama, visible marker and successful tap in the corrected fixture |
| 010-01 | Exact live metadata and tiles | Marker accepted a tap, then Cemu displayed the linked Traveler 010 panorama |
| 010-02 | Exact live metadata and tiles | Exact panorama, visible marker and successful tap |
| 010-03 | Exact live metadata and tiles | Exact panorama, visible marker and successful tap |
| 010-04 | Exact live metadata and tiles | Exact panorama, visible marker and successful tap |
| 011-01 | Exact live metadata and tiles | Marker accepted a tap and the longer retry displayed the recovered Traveler 011 destination |
| 015-01 | Exact live metadata and tiles | Marker accepted a tap and the longer retry displayed the recovered Traveler 015 destination |
| 008-01 | No usable original metadata in the live probe | Packaged original-ID request selected the S100 Chobe fallback and registered a tap in Cemu |

Coordinate-only metadata requests within one metre of a recovered clue
now try its exact panorama before nearby imagery. The regression test
covers a closer unrelated recommendation and the normal coordinate
fallback when the original is unavailable.

The first full-title fragment batch contained a syntax error in its
test-only destination logger. In those runs `WSU_RECORDS` did not
initialize, so absent markers and failed taps are invalid as product
results. The network traces still show that 007-01 delivered its
exact metadata and tiles. The corrected batch validates the generated
JavaScript before launch.

The owner reported a successful Traveler discovery on the updated
physical Wii U overlay. The restart outcome remains unconfirmed. FTP
can see the title save path, but the live WebKit database returns
450 (busy) when read.

The local USA data includes period substitutes for all six Travelers
whose original metadata failed. Distances from the recovered placement
are 1.10 m (002), 7.82 m (004), 101.99 m (006), 5.44 m (012),
12.11 m (017), and 40.41 m (025). These are different camera positions.
They are candidates for landmark and placement verification before
any can be used as a discoverable encounter. The existing 017
preview fallback alone establishes neither the original camera
position nor a valid discovery placement.

The coordinate-only Cemu control started with an empty panorama ID
and Merlion Park coordinates. It displayed the exact 005 panorama,
found the marker at (433, 171), and registered one tap. The isolated
test profile uses a longer RequireJS timeout to tolerate parallel
emulator load. The search change itself is from the packaged overlay.

A subsequent read-only FTP download of the physical Wii U WebKit
database returned completed Records entries 003 and 005. This proves
the hardware wrote the discoveries to disk. The console restart itself
still needs confirmation before the database read can serve as a
post-reboot observation.

The offline S100 replacement for fragment 008-01 is 5.54 m from
the recovered fragment camera and is keyed to its original ID.
Traveler 008's own offline camera is 84.70 m away. S100 is the
closer placement candidate, but the fragment must be checked against
that image before enabling a substitute encounter.

For the local Chobe placement fixture, the original 008-01 horizontal
anchor (140° at 50 m from the recovered camera) projects to 145.66°
at 47.24 m from S100. This uses the recovered coordinates and assumes
equal camera elevation. The adjusted pose is test-only while the
rendered landmark and touch placement are checked.

The first Chobe substitute fixture displayed S100 but never reported
a visible marker or accepted tap before the deadline. The follow-up
also rendered S100. Its marker diagnostics are separate from the
panorama-render event, so a successful render alone does not verify
the proposed replacement placement.

The Chobe diagnostic reported an available fragment sprite but no
panorama ID match in the Records update loop. The next control uses
the packaged lookup and logs the ID match both at panorama display
and in Records, so it can distinguish a lookup from a handoff issue.

The Chobe retest with the packaged lookup confirmed that the display
event reported the S100 ID and the active global catalog contained
the matching replacement fragment. The marker update and tap remain
separate checks.

Packaged overlay validation found an older Street View hook loading
a second Records catalog through JSON. The current builder uses
the catalog already loaded by the page for both panorama lookup
and encounter display. The rebuilt local USA ZIP was checked for
that hook and for restoration of the panorama ID on a successful
Street View refresh. All 28 Traveler and eight fragment regression
cases passed against the extracted catalog. The Chobe control
confirmed one matching candidate in the catalog passed to the
marker, while the substitute placement itself remains test-only.

With the single-catalog hook, the Chobe substitute test reported
the expected catalog entry at preparation and matching panorama IDs
at arrival and marker update. Cemu rendered the adjusted marker at
GamePad coordinates (690, 119) and accepted the tap. This verifies
the candidate's functional placement in the isolated test. The
first test preceded incorporation into the archive.

The rebuilt USA validation archive now includes the reviewed Chobe
fallback. In the Cemu archive test, startup requested the original
008-01 ID, which returned no usable metadata. The packaged lookup
then selected S100, displayed the replacement, and accepted a tap
at GamePad coordinates (819, 125). The test selected the original
entry at startup and aimed the camera. It did not override the
packaged catalog or fallback selection.

Six substitute Traveler cameras (002, 004, 006, 012, 017, 025) have
isolated Cemu placement fixtures. Each preserves the original
horizontal marker anchor by converting the recovered heading and
distance into east/north offsets, then expressing that anchor from
the substitute camera. The fixtures assume equal camera elevation.
A successful tap confirms reachability at that pose. It does not
establish that the replacement shows the landmark from the clue.

A visual pass over the six archived candidate previews confirms that
004 has a recognizable Times Square view. The 006 preview shows a
Bangkok storefront, while 025 has a substantial blur near the middle
of the view. The previews for 002, 012 and 017 show the local street
or approach. These are cached preview headings. The clue-aligned
GamePad views and actual marker placement still need separate checks.

The current local USA archive contains all six Traveler fallbacks and
the Chobe fragment fallback. Each resolves to one packaged scene,
with eight level-2 and 28 level-3 JPEG tiles. The builder preserves
each original catalog ID and placement. The archive regression
exercises original and alternate projections and tap behavior.
Full-title Cemu runs started with the original panorama IDs and
registered discoveries for all six packaged Traveler substitutes.

The 102 retained Cemu WebKit database files are byte-identical to the
seeded database. The bulk encounter harness terminates the emulator
process group with SIGTERM after observing a tap, so those copies
cannot establish normal-exit persistence. The separate close and
relaunch observation remains the relevant failure. The Wii U FTP
endpoint was unreachable on the follow-up read.

A separate live Cemu probe registered Traveler 002 and sampled the
WebKit save immediately and after 5, 20 and 50 seconds of gameplay.
The database fingerprint stayed equal to the seed throughout.

The North American hardware Records overlay was staged over FTP.
All 277 selected files were verified against the local archive,
including the seven fallback scene tile sets. The save snapshot
was unavailable through the FTP server's current-title save mount.

On the post-power-on FTP check, the active save mount exposed
`BaristaAccountSaveFile.dat` and the content mount exposed Wii U Menu
region folders. This mount does not expose Wii Street U's WebKit save.
A database read after launching Wii Street U is still needed.

The background Cemu capture run registered all six packaged replacement
encounters and retained the GamePad image after each tap. The Cape
Agulhas lighthouse is visible in 012. The Kyoto and Times Square
captures show the surrounding street, and 006 shows the Bangkok
shopping street. The 017 and 025 captures show pavement rather than
a recognizable view of the arch or the street's switchbacks. The
fixture controls camera aim and some captures show significant roll,
so these results verify the encounter and capture pipeline but leave
normal clue-following camera behavior open.

A follow-up fixture ends the title's training mode before turning gyro
off. The JavaScript renderer reported zero roll for 017 and 025, and
both taps still registered. The native panorama remained tilted in
both screenshots. JavaScript marker projection and the visible native
camera therefore need separate validation. Neither tilted screenshot
can establish the landmark view from the recovered clue.

The 017 render trace resolves the apparent simultaneous mismatch.
The GamePad render was unfrozen and received zero roll immediately
before the successful tap. The next render received 0.3338 turns of
roll, and subsequent frames stayed near that value. The earlier
screenshots were taken after a two-second delay and show the later
pose. A pre-tap capture must be used for landmark comparison.

A test-only pose override held both the renderer and marker camera
level before touching 017 and 025. The 017 marker appears down a
Paris street with the arch outside the frame. The 025 marker appears
over the San Francisco skyline; the view shows a railing and foliage
without the switchbacks. Both registered once. These captures establish
that the current discovery views do not show their clue landmarks even
with input drift removed. The test override is confined to the fixtures.

All six packaged replacement encounters were rerun with the DualSense
SDL input removed from each isolated Cemu profile. All six displayed and
registered a tap. The captures largely face downward even with that
input removed, so disconnecting the controller alone does not validate
the landmarks. Normal-time landmark verification still requires a view
that keeps the recovered marker and the clue subject in frame.

A separate landmark-facing render at 353.9 degrees showed the Arc de
Triomphe from the cached 017 panorama. The recovered clue preview faces
north (`t1yaw: 0`), while the original discovery heading is 175 degrees.
The two directions must be checked separately. The test kept the marker
projection at its encounter heading while rendering the landmark heading,
so apparent co-visibility in that screenshot is not evidence of normal
play. A west-southwest render at 252.4 degrees from the 025 replacement
still showed the nearby pavement; the switchbacks remain unverified.

Traveler 025 now has a March 2011 capture on Lombard Street itself,
replacing the Montclair Terrace capture. The fallback anchor was
reprojected to preserve the recovered world position. Cemu resolved
the original ID through the new fallback and rendered a recognizable
brick switchback in the same frame as the marker, then registered the
tap. This used a fixed-camera fixture with DualSense input removed.

A subsequent Cemu launch used the rebuilt USA archive's catalog and
scene assets directly, with only the camera fixture active. It
displayed and registered Traveler 025. All 38 Lombard Street image
files in the archive matched the verified candidate byte for byte.

The rebuilt 025 update was deployed to the Wii U overlay. FTP
comparison verified all 277 selected files and replaced the 41
that differed. The console was at the Wii U Menu during deployment,
so the in-title test and save/relaunch check remain open.

Host syscall tracing of the isolated Cemu 002 run confirmed that the
WebKit database opens successfully with read/write access. The trace
showed journal reads returning ENOENT, with no journal creation,
replacement rename, or database fingerprint change during the 50
seconds following registration. A misdirected or read-only save
mount is therefore unsupported by this run.

With guest coreinit filesystem logging enabled, the 002 fixture
opened the correct database in `r+` mode and read all 3,072 bytes.
After the recorded successful tap, the trace showed no guest
FSWriteFile or FSFlush call. The host database stayed unchanged.
This places the observed failure before a guest filesystem write;
it does not establish that SQLite requested a journal creation.

A Cemu control wrote a separate key directly with
`localStorage.setItem` immediately after discovering 002. Both the
control key and the Records flag were readable from WebKit in the
same session. Neither reached disk during the 10-second observation,
and guest filesystem logging showed no write. The behavior therefore
also affects ordinary local-storage writes outside Records.

The Cemu seed database passed SQLite integrity checks. Recreating it
from its schema and rows in a new UTF-16BE database produced the same
outcome in the control: both keys were readable in WebKit, but the
new database fingerprint was unchanged after the tap and the
10-second observation. The failure does not depend on the seed's
original SQLite page layout.

All 7,935 FSGetVolumeState responses in the rebuilt-database control
were READY. Cemu's implementation returns that value unconditionally,
so the guest volume state supplies no explanation for its missing
WebKit write calls. The real Wii U endpoint was unreachable on this
follow-up.

The packaged Lombard Street coordinate-only control supplied the
recovered map clue latitude and longitude, with no panorama ID.
Its retry displayed the replacement and registered Traveler 025.
The first run hit a Cemu PPC interpreter crash during tile decoding
before the marker appeared. This proves coordinate-based arrival and
discovery on the retry; manual map interaction was not exercised.

Coordinate-only Cemu controls now register all six replacement
Travelers using the archive. The 004, 006, 012 and 017 controls
passed at level pitch. The 002 control displayed its replacement at
level pitch but registered only after aiming at the catalog-derived
vertical offset. Together with the earlier 025 test, these runs cover
arrival at all six recovered positions with no supplied panorama ID.
The fixtures control camera aim and do not exercise manual clue solving.

The closing-time Cemu fixtures for Traveler 018 both displayed the
panorama. With stable marker projection, discovery registered at
23:00 and the marker remained hidden at 23:01. These complement the
earlier 16:00 hidden and 17:00 successful discovery checks. The
opening and closing times come from the recovered Nintendo catalog.

### One-slide-ahead slideshow loading

The recovered Nintendo code loads level 2 on arrival and uses a
500 ms timer to request level 3 for the current scene. Its next-scene
reference in the advance method is debug output. Revival now prepares
one next scene once the current scene reaches its configured refinement,
caches its arrival level and up to level 3, and carries the resolved
capture into the ordinary arrival handler. Normal walking-neighbor
warming is suspended during slideshow playback. Leaving playback
cancels unfinished slideshow tile work.

A paired two-scene Cemu fixture using a shortened 20-second dwell
measured 1,469 ms to the next visible scene without preparation and
563 ms with preparation. Both used the same captured panorama IDs.
The next slide reached level 3 at 6,247 ms in the baseline and
6,098 ms with prefetch, measured from the advance in each run. The
tiles were available sooner with prefetch; native decode and display
still dominated refinement. This is one paired emulator run. Hardware
timings and additional scene pairs are pending.

A second Cemu comparison included incremental native decode of the next
slide. The test removed Shibuya's S007 folder while retaining the catalog,
then played Shibuya followed by Waikiki for 20 seconds each. Both runs
recovered from the missing JPEGs through the network and displayed Shibuya
at levels 2 and 3. For the first advance to Waikiki, elapsed time from
area-start to panorama display was 956 ms with preparation disabled and
881 ms with it enabled. Level 3 appeared at 4,025 ms and 1,463 ms
respectively. The prefetch trace followed the current slide's level 3
display. This pair measures one transition in Cemu, with prefetch enabled
first. A repeated slide may already be resident, so repeated advances are
excluded. The production slide duration remains 60 seconds.

An SD installation with a partial recommendation archive needs a catalog
limited to the installed folders, including its preview entries. If a
listed tile fails to decode, the loader bypasses the local tile path for
that panorama for the session and retries the original request online.
This cannot restore a panorama that is also unavailable online.

On physical Wii U (December 17, 16:34 capture), three consecutive
automatic advances took 221, 195 and 220 ms from area-start to display.
Level 3 appeared at 2,096, 2,124 and 909 ms respectively. The original
shared timer let 22, 15 and 28 of 28 cache additions start in advance.
Only the third had a full native cache hit. These are different locations,
so this comparison shows correlation. The revised timer allows up to
20 seconds for downloads and a separate 10 seconds for incremental decode.
A simulated 8.5-second download queued all 28 tiles by 12 seconds and
cancelling at 9 seconds stopped after five. Texture uploads still occur
at display time. The traces do not measure dropped frames.

The fourth hardware transition also hit all 28 tiles and reached
level 3 in 898 ms. With the revised deadline and normal 60-second
dwell, Cemu advanced from Shibuya to Waikiki after 60,031 ms. It
displayed Waikiki in 277 ms and level 3 in 833 ms with a 28-tile hit.
Run `node tests/slideshow_prefetch.js /path/to/js/gm/models/SvModel.js`
against the prepared overlay to exercise the scheduler with simulated
slow downloads, foreground work, lower detail and cancellation.

On Wii U with the revised deadline, panorama 671830827 reached level 3
in 937 ms with all 28 tiles cached, versus 2,096 ms for that same
destination with the shared timer. The preceding slides differed.
The next transition took 901 ms to level 3 with another 28-tile hit.

A separate startup failure left HOME disabled and the TV black during
a map-to-panorama transition. Slideshow now opens both panorama views
in one transition and displays loading artwork until first display.
Cemu and Wii U both logged the TV show callback followed by HOME
re-enable before the first panorama. On Wii U the first image appeared
5,599 ms after area-start. The user then left playback before automatic
advance and normal walking resumed. The HOME enable event confirms
the application released the lock. A physical HOME press after this
change was not recorded in that interval.

### Later US Street View controls

The retail sv-gp template and network.css agree with the existing R camera/bookmark
and X TV switch bindings and dimensions. The revival still forces panorama display
when TV map coverage is disabled. The added touch fallback uses the cached
MargeFile10 front-arrow projection and 500 by 120 rotated area after the native
arrow and Traveler tests miss. It retains the revival's existing movement speed.

Random Walk belongs to map-gp in training mode only, outside the expanded map.
The GamePad countdown is commented out. sv-tv draws the remaining count.
MargeFile10 sets the maximum to five. The restoration uses four accepted
Balance Board moves followed by a random recommended or hidden destination,
using the revival's existing panorama loader instead of Nintendo's cache wait.
tests/street_controls.js checks state and hit geometry. Actual Balance Board
input, TV placement, and destination loading still need a hardware test.

MargeFile10's toggleDisplay emits both mirror-to-*-tv and mirror-to-*.
MargeFile01 routes these to outputs 0 and 1 respectively. Restore the second
dispatch only for updated menus. The camera also checks cached SV_PLACE before
freezing the image. Run node tests/street_controls.js with the prepared app
directory to exercise both generated handlers, including legacy and guide guards.

Visible Cemu US test in London: touched an arrow to advance, tapped X to
switch the TV from map to panorama and back, opened the R camera preview
with Add to Favorites visible and closed it without posting or saving.
The generated Balance Board handler was exercised with simulated movement
including a rejected move and five accepted moves with the option on and off.
This does not verify physical audio output or a connected board.

### Street View Guide coverage check

At recommended spot S091 (Waikiki, 21.273711, -157.82387), the mixed
coverage request included isolated circles in the returned PNG. Restricting
the request to type 2 removed them at zooms 17 and 19. This intentionally
also hides legitimate standalone photo spheres. The plugin skips PNG ring
detection, so nearby taps no longer snap to inferred circles.

A spot check projected the midpoints of unique type-2 links in Google's
zoom-17 metadata onto the corresponding PNG and tested for nonzero alpha.
114/115 midpoints in Waikiki (8074,57606) and 207/218 in Shibuya
(116399,51623) landed on coverage. This measures overlap only, not whether
every visible segment can open. Cemu fetched Shibuya 19/465597/206492
with the revised plugin (HTTP 200, 7712 bytes).

The subsequent revision uses the z17 link graph directly at close zoom.
Google raster coverage remains the overview and network fallback. The
GamePad separately checks type-10 candidates at z19 and up before display.
Three Waikiki samples returned metadata but HTTP 403 for the requested
z2 tile. A simulated success, cancellation and denial are covered by
tests/tile_request_queue.js. A live successful standalone photo remains
unverified. In Paris the WebKit canvas stroke path produced a solid blue
tile. Writing bounded pixels with putImageData removed it in the same
view in Cemu. Real hardware performance is unmeasured.
