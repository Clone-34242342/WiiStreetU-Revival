# Wii Street U location events

**Historical event imagery** is on by default. It requests the original panorama ID recorded by Nintendo for a recommendation. If that capture is unavailable, it can use a verified alternative from February 2014 or earlier within 25 metres of Nintendo's camera position. With no historical match, the app reports the panorama unavailable. Turning the setting off uses Google's default coordinate lookup first. Relaunch Wii Street U after changing the setting.

The option covers the 96 recommendation entries and the 28 documented Traveler locations. It matches known panorama IDs or positions within 10 metres of a catalog point. Ordinary navigation uses the panorama requested by the game. The Traveler entries select period imagery for the hunt locations. [Mysterious Travelers location, imagery and encounter research](MYSTERIOUS-TRAVELERS.md)

## What the original app triggers

- **Arrival sound.** `Recommend.json` defines one cue per recommendation, with 22 distinct sound IDs. `RecommendViewModel` carries the cue into the saved spot, and `SvViewModel` plays it once on the GamePad after a successful place-name load. The cue is tied to choosing the recommendation. A map search for the same coordinates does not itself queue that cue.
- **Framing and scene.** Each recommendation stores camera coordinates, panorama ID and facing direction, plus preview heading and pitch. The installer keeps these stock values. In historical mode, it also restores the original scene value on matched recommendation panoramas. Scene 1 selects reverberant walking and Balance Board footfalls and a different main music mix. Scene 0 selects music mixes using absolute latitude bands below 25°, 25–55°, and 55° and above. These rules come from `SoundHandler`, `SvViewModel`, and `Config`.
- **Traveler imagery and effects.** Nintendo's clue art, sprites, stamp images, and Records templates survive. The later data that assigned sprites to individual panoramas and governed unlocks has not been recovered. #18 is reported to be active from 5 p.m. to 11 p.m.; the original time zone rule is unknown.

## Verification

The original client code queued the following cues once with each of the two live Google responses. These were adapter and original JavaScript tests; Wii U speaker playback with this release has yet to be tested.

| Recommendation | Cue | Historical on | Historical off |
| --- | --- | --- | --- |
| Jigokudani Hot Springs, Nagano | `SPRING_MONKEY` | March 2012, original panorama | March 2012, different panorama ID |
| Barcelona | `CROWED_CAR` | April 2009 | June 2024 |
| White House | `CALL_BELL` | November 2011 | August 2016 |
| Times Square | `CROWED_CAR` | August 2011, period alternative | August 2021 |
| Great Barrier Reef | `IN_THE_SEA` | Original ID unavailable | No Google coordinate result |

## Heron Island recovery

The Wayback Machine retained Catlin's tour page and Panedia's Flash viewer. The archived Google Maps Views page records the original panorama ID and coordinates. Those snapshots have yielded pages and player code. Underwater Earth's later exhibit links to a full 11,700 × 5,850 copy of the May 2012 French Bommie capture. The turtle pose, fish, and coral match Google's original view. The offline pack keeps Nintendo's panorama ID, coordinates, underwater sound scene and `IN_THE_SEA` cue, with an estimated compass alignment for the recovered image. [Archived Catlin tour](https://web.archive.org/web/20120929000350/http://www.catlinseaviewsurvey.com/site/panedia/heron-island) · [Archived Google Maps Views page](https://web.archive.org/web/20150713021842/https://www.google.com/maps/views/view/streetview/oceans/heron-island-great-barrier-reef-australia-a-world-heritage-marine-site/CWskcsTEZBNXaD8gG-zATA?gl=us&heading=18&pitch=80&fovy=75) · [Underwater Earth exhibit](https://artsandculture.google.com/asset/the-serene-gatekeeper-0098/YwHDBOHxn_eZdQ)

The separate survey dive includes 52 positions along roughly 820 metres of Catlin transect 13-002, filmed November 4, 2012. Its entry point is about 6.6 km east of the turtle. Movement arrows join successive sampled GPS positions. The original paths from the beach to the turtle remain unverified. Images are credited in the game to Underwater Earth and the XL Catlin Seaview Survey, with photographer Christophe Bailhache credited on the turtle panorama. [Heron Reef survey](http://globalreefrecord.org/reefs/details/41) · [Transect 13-002](http://globalreefrecord.org/transect_explorer/13002)

## Recommendation catalog

The local cache now supplies an arrival image for all 96 Nintendo recommendations: 95 Google panoramas plus the separately recovered original Heron turtle. This includes a nearby historical alternative for Hanauma Bay, not its verified exact original viewpoint. Eighty-seven of the 95 Google captures are dated before September 2013. All have level-2/3 tiles and separate 240×190 GamePad and 340×251 TV previews. Another 27 Google panoramas and the shared Heron turtle cover all 28 documented traveler arrival locations; encounter definitions and stamp unlocks remain separate restoration work. These are locally preserved surviving Google files, not recovered Internet Archive snapshots.

These downloads came from surviving Google and survey sources. The checked Internet Archive snapshots have not yet yielded a complete panorama. A retry of 186 exact tile queries produced 40 empty index results and 146 connection timeouts. The timeouts leave those queries unresolved.

Surveyed November 10, 2026. Google served nonblack imagery for 61 exact original IDs and 26 verified period alternatives. Nine recommendation locations had no verified period capture. The default column is the dated result of Google's coordinate lookup at the time of the survey. It can change. A dash means the survey returned no dated default result. Cue names below omit the `SE_JUMP_SPOT_` prefix and preserve Nintendo's spelling.

For S011, Google returned eight solid-black zoom-2 tiles and a black thumbnail for Nintendo's original Heron Island panorama at `-23.442896, 151.906584`. A grid of coordinate searches around the original point returned no nearby panorama, even with contributor imagery included. Google's 2017 feature still named the Heron Island turtle scene, but its link now leads to the general Street View page. The reason the original capture became unavailable is unknown. [Google's 2012 announcement](https://maps.googleblog.com/2012/09/dive-into-great-barrier-reef-with-first.html) · [Google's 2017 feature](https://blog.google/products-and-platforms/products/earth/dive-into-world-oceans-day-google-earth-and-maps/)

Google Earth Web also reported “No Street View data is available here” when tested by both the offshore coordinates and the original panorama ID on November 10, 2026. A nearby April 2021 panorama at Heron Island Resort opened normally. The 25 Australian stops in Earth Outreach's underwater tour did not include the Heron Island turtle scene. [Heron Island in Google Earth](https://earth.google.com/web/@-23.442896,151.906584,0a,2000d,35y,0h,0t,0r) · [The World's Ocean tour](https://earth.google.com/web/data=CiQSIhIgNjZlNzQ1NjM3OGMwMTFlOGJmMTZhMTM2MjYyMmZhYjA)

| ID | Original recommendation name | Arrival cue | Scene | Nintendo panorama ID | Historical result | Google default date |
| --- | --- | --- | --- | --- | --- | --- |
| S001 | Jigokudani Hot Springs, Nagano · Japan | `SPRING_MONKEY` | 1 | `-_0l0tU3lKz0JtaEsqJk7w` | Original · 2012-03 | 2012-03 |
| S002 | Fushimi Inari-Taisha, Kyoto · Japan | `SHIRNE` | 0 | `MLeZ1Q5P1P6IELyKbSDblw` | Original · 2012-06 | 2012-06 |
| S004 | Paris · France | `CROWED_CAR` | 0 | `HZqTJcZ4TXM1Kl19K-S17w` | Alternative · 2008-05 · `H6IQHmdo7wzMsDPD0aYrnw` | 2026-04 |
| S005 | Times Square, New York City, New York · United States | `CROWED_CAR` | 0 | `-MYiMFDgTdwSpnh2CV35BA` | Alternative · 2011-08 · `si4suG2MpbrofiHIMxK1tw` | 2021-08 |
| S006 | Barcelona · Spain | `CROWED_CAR` | 0 | `jL6DDoRdPemAO5_m-3s1zA` | Original · 2009-04 | 2024-06 |
| S007 | Shibuya, Tokyo · Japan | `CROWED_CAR` | 0 | `LiMkqjWYVCBUyVqLpdrFMQ` | Alternative · 2013-06 · `n3YSyi3wkjXmqlSN3Z5HEw` | 2018-05 |
| S009 | Monte Carlo · Monaco | `CROWED_CAR` | 0 | `5xqKV2lndJpMsmOrIVjqCw` | Alternative · 2011-03 · `mamLBHnJV0aExFn12IP4sA` | 2024-10 |
| S010 | Livingston Island · Antarctica | `WIND` | 0 | `ZzuMubmHCfCGGo3ePSlpCQ` | Original · 2010-01 | 2010-01 |
| S011 | The Great Barrier Reef · Australia | `IN_THE_SEA` | 1 | `CWskcsTEZBNXaD8gG-zATA` | Original image recovered for the optional offline pack | — |
| S013 | Broadway, New York City, New York · United States | `CROWED_CAR` | 0 | `lDs118VZ-wG7-ZVlouZtVQ` | Alternative · 2011-07 · `cMxeRD2q0aesIl53x4-Rpw` | 2026-04 |
| S015 | Stonehenge, Wiltshire · United Kingdom | `WIND` | 0 | `zg9qJQSJhiaGp33o1s0KSA` | Original · 2009-08 | 2009-08 |
| S016 | Akiyoshido, Yamaguchi · Japan | `CAVE` | 1 | `SjDR5_E3PhoV-b5ofTAyaw` | Original · 2011-11 | 2011-11 |
| S017 | The White House, Washington, DC · United States | `CALL_BELL` | 0 | `3BOk3m0cptjoJOuVKuhAFA` | Original · 2011-11 | 2016-08 |
| S018 | John F. Kennedy Space Center, Florida · United States | `ROCKET` | 0 | `SsXYQzH1qGf-1V9p9IANGg` | Original · 2012-01 | 2012-01 |
| S020 | Abbey Road, London · United Kingdom | `CROWED_CAR` | 0 | `CAulBkAy8wsXeQQuzt2MRQ` | Alternative · 2009-09 · `1eUEVPc0Q7_TG_Is5paXkQ` | 2015-08 |
| S025 | Brussels · Belgium | `CROWED` | 0 | `amr8MW9yL8f58qQ5LBjtkw` | Original · 2010-10 | 2024-07 |
| S026 | Rome · Italy | `CROWED` | 0 | `2f0dpVDdZqvINq3lI0dTSQ` | Alternative · 2008-07 · `j4pKSKYkB1YFHrM8W7arnA` | 2021-06 |
| S027 | Port of Copenhagen, Copenhagen · Denmark | `LAKE` | 0 | `tDjVv30S9YpAD6SzB3AyEg` | Original · 2011-06 | 2016-06 |
| S028 | The South Pole · Antarctica | `WIND` | 1 | `ix3xrPLuicMEf9uCQbq3_g` | Original · 2012-07 | 2012-07 |
| S029 | Daigo-ji, Kyoto · Japan | `SHIRNE` | 0 | `tjJ_JRKP0Md8tCe5leVo0g` | Original · 2011-04 | 2011-04 |
| S031 | Piazza dei Miracoli, Pisa · Italy | `CROWED` | 0 | `A5-TZk6Kj6BeQbWqzH2cPg` | Original · 2011-03 | 2020-10 |
| S033 | Marina Bay · Singapore | `CROWED_CAR` | 0 | `6Apc-Rfncj5Sfs8kKEF3uw` | Original · 2012-04 | 2024-02 |
| S034 | Los Angeles, California · United States | `CROWED_CAR` | 0 | `cOI3s_TdkRrVjuBxz8MpKA` | Alternative · 2007-07 · `El8qOFzCUBZaeIdG-zuIzA` | 2025-09 |
| S035 | Casino District, Macau · China | `CROWED_CAR` | 0 | `9D664bytfYl3VHdt0hQcLg` | Original · 2008-12 | 2008-12 |
| S036 | Las Vegas, Nevada · United States | `CROWED_CAR` | 0 | `5j6lhm-xkw4wQPnbDcFtHQ` | Alternative · 2009-05 · `mgJb0hn5WZTaY1ESRJsKDA` | 2026-02 |
| S041 | Cliffs of Moher, County Clare · Ireland | `WIND` | 0 | `qq64Ib0axT6gI4hM1JwuoA` | Original · 2011-06 | 2014-05 |
| S042 | Uxmal · Mexico | `MOUNTAIN_WIND` | 0 | `asx1NAnTAqqS62KciRbB8g` | Original · 2011-05 | 2011-05 |
| S043 | Isla Mujeres · Mexico | `CROWED` | 0 | `dOlVUbP2IHm8CgJQ7W-JvA` | Alternative · 2009-05 · `gyY42h7BuNGpxAjG9u6l7w` | 2024-11 |
| S044 | Lake Yamanaka, Yamanashi · Japan | `GRASS_WIND` | 0 | `OYEYUG9f3IS3Ay5Gz4LoXg` | Original · 2009-10 | 2025-05 |
| S045 | London · United Kingdom | `CROWED_CAR` | 0 | `hb0rAiLQzIHf_PQfHvtunw` | Alternative · 2012-05 · `14bZhpovYB9zZ3yrwYLUhg` | 2012-05 |
| S046 | Saint Basil's Cathedral, Moscow · Russia | `CHURCH` | 0 | `ZG55U4IG1dlPro_Kf_Eq-g` | Original · 2011-11 | 2014-09 |
| S048 | Kotoku-in, Kanagawa · Japan | `SHIRNE` | 0 | `pcRdnpicolSC-zlEdu8gzA` | Original · 2010-09 | 2010-09 |
| S049 | Apo Island · The Philippines | `IN_THE_SEA` | 1 | `LlWBCazw4YZXBkEB7WXVqw` | Recovered via original ID; full 13312×6656 Google photo sphere | 2012-09 |
| S050 | Prague Castle · Czech Republic | `CROWED` | 0 | `TzKlpa8Y_XGmyTLcu_a09w` | Original · 2009-10 | 2024-09 |
| S051 | Kenroku-en, Ishikawa · Japan | `GRASS_WIND` | 0 | `4Y1ifaOBFNeDZSWUgYpXiQ` | Original · 2011-08 | 2016-04 |
| S053 | Berlin · Germany | `CROWED` | 0 | `bksAwx7KAqzXSs82isEa3A` | Unavailable | 2022-07 |
| S054 | Krakow · Poland | `CROWED` | 0 | `Dlzflk_S0RK0pJD-qidmyw` | Alternative · 2009-09 · `NlCNtx9v4hEilHJ3jA1pSw` | 2025-06 |
| S055 | Dubrovnik · Croatia | `LAKE` | 0 | `Kamp6Cpqh7hCte2i4h4jXA` | Original · 2011-08 | 2011-08 |
| S056 | Gamla Stan, Stockholm · Sweden | `CROWED` | 0 | `ym-YNXX3eLZdt4r3VNxJgg` | Original · 2010-09 | 2010-09 |
| S057 | Chichen Itza · Mexico | `GRASS_WIND` | 0 | `IIbdu8IQxaowZz8Fmu65JQ` | Original · 2011-05 | 2011-05 |
| S058 | Kiev · Ukraine | `CROWED_CAR` | 0 | `_NuZrYQS2pfJMoo9ayLiBQ` | Alternative · 2011-11 · `OihDATc1WjAix46F8XINIQ` | 2015-05 |
| S059 | Amazon River · Brazil | `BIG_RIVER` | 0 | `1ci-8iBT_UuG1dlrUy1vzg` | Original · 2011-08 | 2011-08 |
| S060 | Kumamoto Castle, Kumamoto · Japan | `GRASS_WIND` | 0 | `b1Dta-Fihq4USTs1ajVYrA` | Original · 2009-11 | 2016-07 |
| S062 | Alpine Railway · Switzerland | `TRAIN` | 0 | `c4_0f-iy55mAD2oEN_TVpQ` | Original · 2011-10 | 2014-04 |
| S065 | New Delhi · India | `MUSEUM` | 0 | `2A0L7_AZfW6TAG6EBzNUOQ` | Original · 2012-01 | 2012-01 |
| S066 | Doha · Qatar | `MUSEUM` | 0 | `3zldC9am8k46aofwrmBsNA` | Original · 2012-02 | 2012-02 |
| S067 | Cape Town · South Africa | `CROWED_CAR` | 0 | `jnRxzTJGz-5f_sTAwLqGmQ` | Alternative · 2009-11 · `2Yvaqkes0U28EI_VjvE-nA` | 2025-08 |
| S068 | Chiang Kai-shek Memorial Hall, Taiwan · China | `MOUNTAIN_WIND` | 0 | `zbAVsls55lj7fff7B_PD2Q` | Original · 2011-04 | 2017-05 |
| S069 | Sydney · Australia | `LAKE` | 0 | `VQmK03BYpmWVz1IgGq3okA` | Original · 2010-04 | 2015-07 |
| S070 | Monument Valley, Utah · United States | `WIND` | 0 | `C_SAVy7YkjI7JBlU_iVayQ` | Alternative · 2008-07 · `Ys10wc05EcDRsIEI1P0j8w` | 2025-09 |
| S071 | Lisbon · Portugal | `LAKE` | 0 | `DyjqPj2bnIY-QIn_qlRs5g` | Alternative · 2009-05 · `Of3qKQzY-vMgPdtpWzENvQ` | 2024-07 |
| S073 | Whistler · Canada | `SNOW` | 0 | `GJp4p0iCqHQ7mRW8XfI8qA` | Original · 2011-02 | 2011-02 |
| S076 | Florence · Italy | `CROWED` | 0 | `heLVTmscMw53rqtLtZVgSw` | Original · 2010-10 | 2010-10 |
| S077 | Bern · Switzerland | `CROWED` | 0 | `lMH4PZQuVSrleVT7w4mniw` | Unavailable | 2014-11 |
| S078 | Mongkok, Hong Kong · China | `CROWED_CAR` | 0 | `qNKlyPKubN4Os5OsU5iGUg` | Original · 2011-02 | 2023-12 |
| S079 | Gion, Kyoto · Japan | `SHIRNE` | 0 | `L9rr2SdhoFYSEy-Le0Ochg` | Alternative · 2009-11 · `RuO6qpgnzp0arzSJEUmkWg` | 2025-09 |
| S082 | Death Valley, California · United States | `WIND` | 0 | `fSVRvr8FIhYp3Episv29eQ` | Original · 2012-05 | 2025-06 |
| S083 | Yosemite National Park, California · United States | `GRASS_WIND` | 0 | `k70hzA3bH5qAdJpctcMqTg` | Original · 2012-05 | 2018-09 |
| S085 | San Francisco, California · United States | `GRASS_WIND` | 0 | `J_xNEsZ1tv5zlac8-TeObg` | Original · 2009-01 | 2025-03 |
| S086 | Santiago · Chile | `CROWED` | 0 | `Lv8ZrYJdgw3GfHNDxeAYjw` | Alternative · 2012-01 · `pqHwYdZPsHHb0tIVof5Etg` | 2012-01 |
| S087 | Rio de Janeiro · Brazil | `APPLAUSE` | 0 | `-I8Jn2s6ZNV0H5S3r-fg9A` | Original · 2012-02 | 2015-02 |
| S088 | Sognefjord · Norway | `LAKE` | 0 | `zI-rsjZMC3n_GM_vX8fMLA` | Alternative · 2010-08 · `ztvW42axbGHcS2L6eeN2Ug` | 2025-08 |
| S089 | Santa Claus Village · Finland | `SNOW` | 0 | `ERM34aKWU5grLwfu81GL4Q` | Original · 2009-06 | 2022-08 |
| S091 | Waikiki, Hawaii · United States | `SEASIDE` | 0 | `7dqqPt8vysvj7cB8WForAA` | Alternative · 2011-08 · `rxunCA9paoXzqZx4pWyFKg` | 2024-11 |
| S092 | Amsterdam · Netherlands | `CROWED_CAR` | 0 | `vvxHKZWeHB6UJXxvGtXDdQ` | Alternative · 2010-12 · `WetPCs_cPFz2XTODgT8S_A` | 2022-07 |
| S093 | Ryoan-ji, Kyoto · Japan | `SHIRNE` | 1 | `gj5UhnMYJvlOR-SwptfEDw` | Original · 2011-04 | 2011-04 |
| S094 | Fuji International Speedway, Shizuoka · Japan | `HIGHWAY` | 0 | `2ya04am-SasgsoLCKr450Q` | Original · 2011-09 | 2016-05 |
| S095 | Manza Beach, Okinawa · Japan | `SEASIDE` | 1 | `7AtZ91ivKWMzqwLhTpTplA` | Original · 2012-06 | 2012-06 |
| S096 | Asakusa, Tokyo · Japan | `CROWED` | 0 | `PWjbuEJPYbaZi7I29iZVeA` | Original · 2010-11 | 2015-09 |
| S097 | Svalbard · Norway | `MOUNTAIN_WIND` | 0 | `CktHc6YE07ukefF5d1oDCw` | Original · 2011-05 | 2017-09 |
| S098 | Château de Versailles · France | `CROWED` | 0 | `yxjunuWpTxsgQNuNMT8dgw` | Original · 2009-08 | 2009-08 |
| S099 | Auckland · New Zealand | `CROWED_CAR` | 0 | `n4CNC56rPCjsOvPwSH2gIQ` | Original · 2009-11 | 2026-04 |
| S100 | Chobe National Park · Botswana | `GRASS_WIND` | 0 | `K8rEpk_amxn5LK1k6XfPUw` | Alternative · 2012-04 · `-fmztzkfLqI9IXeJYp16Cg` | 2012-04 |
| S101 | Nintendo Headquarters, Kyoto · Japan | `CALL_BELL` | 0 | `GJDIVMeN1y4KP7MPQ8wG-A` | Alternative · 2009-06 · `1qcUrZggYO6yFn-RlNCEwA` | 2025-07 |
| S102 | Nintendo of America, Washington · United States | `CALL_BELL` | 0 | `dUuvuc4hP_aWq9sA0xisqA` | Alternative · 2008-06 · `bQNmPZGbO-yN2K9ubph3SQ` | 2024-07 |
| S103 | Cesta Tower · Republic of San Marino | `WIND` | 0 | `1Ke7D_BNTl6gFAoM2gfjBw` | Unavailable | 2019-11 |
| S104 | Daikanransha, Tokyo · Japan | `GRASS_WIND` | 1 | `sm2psPtYQRrO_gfCEz-YWA` | Original · 2013-01 | 2013-01 |
| S105 | The Grand Canyon, Arizona · United States | `GRASS_WIND` | 0 | `RcFvKdK1t79uFxoLRNvy8A` | Original · 2012-10 | 2012-10 |
| S108 | Google Data Center, North Carolina · United States | `CALL_BELL` | 1 | `oCJRD4a1rZIgwZXh3ay1tw` | Unavailable | 2012-07 |
| S109 | Tallinn · Estonia | `CROWED` | 0 | `dFXoEoScIUZYSJtfF1-17A` | Original · 2011-07 | 2026-04 |
| S113 | Hanauma Bay, Hawaii · United States | `IN_THE_SEA` | 1 | `_HKq3kJG3NNXV9ElI9J8Wg&cbp` | Original unavailable; full historical alternative `N294HKuMZDwmnXOTadDJHA`, about 33 m south | 2012-09 |
| S114 | Shinhotaka Ropeway, Gifu · Japan | `WIND` | 1 | `2kRMWk6wnIKm7C0VMpewDw` | Original · 2012-09 | 2012-09 |
| S115 | Awa Dance Festival, Tokushima · Japan | `CROWED` | 0 | `hDjxaJe51_aJNnh-lREfMg` | Original · 2011-08 | 2011-08 |
| S116 | Aconcagua · Argentina | `WIND` | 1 | `WiOO5sMwQg_uQr0ETre3KQ` | Original · 2013-02 | 2013-02 |
| S117 | Kilimanjaro · Tanzania | `WIND` | 1 | `MXClB4d78t6qwBZDSAibPg` | Original · 2013-03 | 2013-03 |
| S120 | Sofia · Bulgaria | `CROWED` | 0 | `RMbAOhUszfb2L5_zbyU9YQ` | Alternative · 2012-04 · `8LBGT0WMrFL82CRoHGa0VQ` | 2024-05 |
| S121 | Kurobe Dam, Toyama · Japan | `WATERFALL` | 1 | `hyYygr9qK7pgCQ3rqFvFYw` | Original · 2012-11 | 2012-11 |
| S122 | Dresden · Germany | `CROWED` | 0 | `lBWs1MMr46GDkItezeDrUA` | Unavailable | 2022-06 |
| S124 | Cologne · Germany | `CROWED` | 0 | `QTZgQErc9yowfrrl_T0xfA` | Unavailable | 2022-03 |
| S125 | Segovia · Spain | `CROWED` | 0 | `XQN5MyfKSxK9qNT1TQleJw` | Original · 2009-07 | 2009-07 |
| S126 | Seattle, Washington · United States | `CROWED_CAR` | 0 | `wf2-5LoChKMdckAFhWsPbA` | Original · 2011-07 | 2026-04 |
| S130 | Japan Mint, Osaka · Japan | `LEAF` | 0 | `UGC6P8yyjBrDpF7j6AnTsQ` | Original · 2012-04 | 2012-04 |
| S133 | Shiroishi River Bank, Miyagi · Japan | `LEAF` | 0 | `mCNEbB7dj5pJkgBASXi88A` | Original · 2012-04 | 2012-04 |
| S135 | Budapest · Hungary | `LAKE` | 0 | `pClM3NeKd9-zVNSqpRqeEw&cbp` | Alternative · 2012-03 · `bQW6MuL9XUm8yrFVmU7bag` | 2021-03 |
| S136 | Yakushima, Kagoshima · Japan | `LEAF` | 0 | `Ka0HdNaIdFPOVjXspJNEIg` | Original · 2013-02 | 2013-02 |
| S137 | Ryougoku Sumo Hall, Tokyo · Japan | `CROWED` | 0 | `_0HFOQNh9IrnGKPXLKvJ5A` | Original · 2012-12 | 2012-12 |

The [SD card panorama inventory](SD-PANORAMA-INVENTORY.md) lists the installed capture for every recommendation and Traveler candidate alongside the Google availability results.

### Original underwater ID migration

The original Apo Island ID resolves in Google photometa to `AF1QipNkGw_hogdJ0awG9-wEre5gQDIjUKnzyzGeS4e8`. Google still serves its full 13312×6656 photo sphere, with a September 12, 2012 capture date. The cache builder now handles this photo response rather than rejecting its different identifier and absent old tile-size array. Hanauma’s nearby alternative resolves to `AF1QipMzht6GV_L13d1RbqvYAKpPJYlXZzfV5BEn8rXK`; the original Nintendo ID still returns no usable image. Both downloaded spheres were visually reviewed without the Heron transect’s triangular mask. This does not establish a clean copy of the separate Heron transect scenes.
