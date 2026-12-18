#!/usr/bin/env python3
"""Prepare a Wii Street U Revival SD card layout from extracted game files."""

import argparse
from hashlib import sha256
import html
import json
from math import ceil
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile


ROOT = Path(__file__).resolve().parent
REGIONS = {
    "000500001012D300": "Japan",
    "0005000010132000": "North America",
    "0005000010132100": "Europe",
}
STOCK_TITLE_ID = "0005000010132000"
REGIONAL_ART = (
    "img/config/500_bg_gamePad_03.png",
    "img/config/500_bg_tv_03.png",
    "img/init/001-00_bg_gamePad_01.png",
    "img/init/001-00_bg_tv_01.png",
    "img/init/001-00_logo_gamePad_01.png",
    "img/init/001-00_logo_tv_01.png",
    "img/common/drc_btn_map_back.png",
    "img/common/drc_btn_rootSearch_4.png",
    "img/common/drc_btn_rootMenu_1.png",
    "img/pause/pause_sprite.png",
    "img/title/tv_logo_title_01.png",
    "img/title/tv_img_title_01.png",
    "img/title/tv_btn_title_01.png",
    "img/title/drc_btn_title_01.png",
    "img/title/drc_btn_title_02.png",
    "img/title/drc_btn_title_06.png",
    "img/title/drc_btn_title_03.png",
    "img/title/drc_btn_title_04.png",
    "img/title/drc_bg_title_01.png",
    "img/slideshow/drc_btn_slideshow_1.png",
    "img/sprite/chara/10_sky_camera.png",
    "img/sprite/stamp/10_sky_camera_stamp.png",
)


def read_title(dump):
    metadata = ElementTree.parse(dump / "code/app.xml")
    return (
        metadata.findtext("title_id", "").strip().upper(),
        int(metadata.findtext("title_version", ""), 16),
    )


def patched_files(stock_app):
    manifest = json.loads((ROOT / "payload/v96-deltas.json").read_text(encoding="utf-8"))
    patched = {}
    for name, entry in manifest.items():
        source = (stock_app / name).read_bytes()
        if sha256(source).hexdigest() != entry["input_sha256"]:
            raise ValueError(f"Unexpected v96 source for {name}. Use a clean v96 extraction.")
        result = bytearray()
        offset = 0
        for start, end, insertion in entry["edits"]:
            if not offset <= start <= end <= len(source):
                raise ValueError(f"Invalid edit offsets for {name}.")
            result.extend(source[offset:start])
            result.extend(insertion.encode("utf-8"))
            offset = end
        result.extend(source[offset:])
        if sha256(result).hexdigest() != entry["output_sha256"]:
            raise ValueError(f"Patch verification failed for {name}.")
        patched[name] = result
    return patched


# Reprojected markers for the corresponding archived offline cameras.
RECORDS_FALLBACKS = {
    ("002", "ps__iUZkt-CiEgLmS_5gag"): {
        "panoid": "xWGAfuKTXJXCiUc7076wZg", "yaw": 355.480685, "len": 40.270849,
    },
    ("004", "uSqz_qIhiqNQ8CjmNiT-tQ"): {
        "panoid": "q4u43g5DOOy9iu8twF8o_w", "yaw": 313.586822, "len": 28.077118,
    },
    ("006", "p8ZYvS3oM6ZQuc9KVLCguA"): {
        "panoid": "MuULqenns-THAztD9vcrjQ", "yaw": 124.729603, "len": 75.454993,
    },
    ("012", "tA7NBJS1zk_BlVNnJgD5rA"): {
        "panoid": "VxgoiFqfFC5l_VJNax4SFw", "yaw": 210.327541, "len": 501.175966,
    },
    ("017", "uM_pOL2sBP1zznn0iSSjTA"): {
        "panoid": "3SmsEx3f5vCCNXni0FXQQQ", "yaw": 174.534250, "len": 27.888668,
    },
    ("025", "nKd-f76UIuwPj7XDP9O8lQ"): {
        "panoid": "rWiSemMGwFM9L32etsVjYQ", "yaw": 101.750217, "len": 60.912070,
    },
    ("008-01", "K8rEpk_amxn5LK1k6XfPUw"): {
        "panoid": "-fmztzkfLqI9IXeJYp16Cg", "yaw": 145.660236, "len": 47.235309,
    },
}


def recovered_records_catalog(data):
    def label(section, key, fallback):
        return data.get(section, {}).get(key, {}).get("US_English", {}).get("text", fallback)

    records = []
    for record in data["lab_kun"]:
        if str(record.get("flag")) == "1":
            continue
        entry = dict(record)
        for field in ("hinttext", "cleartext"):
            key = record.get(field, "")
            entry[field] = label("hexagon_nazo", key, key).replace(r"\n", "\n")
        entry["translations"] = {
            locale: {
                field: data["hexagon_nazo"][record[field]][locale]["text"].replace(r"\n", "\n")
                for field in ("hinttext", "cleartext")
                if record.get(field) in data["hexagon_nazo"]
                and locale in data["hexagon_nazo"][record[field]]
            }
            for locale in data["hexagon_message"]["714"] if locale != "US_English"
        }
        records.append(entry)
    fragments = [dict(record) for record in data["nazo_obj"] if str(record.get("flag")) != "1"]
    for entry in records + fragments:
        fallback = RECORDS_FALLBACKS.get((entry["id"], entry["panoid"]))
        if fallback is not None:
            entry["fallback"] = dict(fallback)
    label_ids = ("742", "300", "400", "700", "710", "712", "713")
    return {
        "records": records,
        "fragments": fragments,
        "date_format": label("hexagon_message", "714", ""),
        "742": label("hexagon_message", "742", ""),
        "touch_label": label("hexagon_message", "741", "Touch!"),
        "capture_label": label("hexagon_message", "740", ""),
        "labels": {
            locale: {
                **{key: data["hexagon_message"][key].get(locale,
                    data["hexagon_message"][key]["US_English"])["text"] for key in label_ids},
                "date_format": data["hexagon_message"]["714"][locale]["text"],
                "touch_label": data["hexagon_message"]["741"][locale]["text"],
                "capture_label": data["hexagon_message"]["740"][locale]["text"],
            }
            for locale in data["hexagon_message"]["714"]
            if all(locale in data["hexagon_message"][key] for key in ("714", "741", "740"))
        },
    }


def install_recovered_catalog(app, source, title_id):
    raw = source.read_bytes()
    data = json.loads(raw)
    for section in ("spot", "hidden_spot", "recommend_route", "lab_kun", "nazo_obj"):
        if not isinstance(data[section], list):
            raise ValueError(f"Invalid recovered catalog section: {section}")
    language = {"Japan": "JP_Japanese", "North America": "US_English", "Europe": "EU_English"}[REGIONS[title_id]]

    def label(section, key, fallback):
        return data.get(section, {}).get(key, {}).get(language, {}).get("text", fallback)

    card = app / "js/gm/resource/Recommend.json"
    recommendations = json.loads(card.read_text(encoding="utf-8"))
    spots = {}
    hidden_ids = {spot["ID"] for spot in data["hidden_spot"]}
    for section in ("spot", "hidden_spot"):
        for spot in data[section]:
            key = spot["ID"]
            entry = dict(spot, name=label("hexagon_spot", key, spot["name"]))
            if section == "hidden_spot":
                entry["initial"] = False
            spots[key] = entry
    for puzzle in data["nazo_obj"]:
        key = "WSU_PUZZLE_" + puzzle["id"]
        lat, lng = map(float, puzzle["latlng"].split(","))
        yaw = float(puzzle["yaw"])
        spots[key] = dict(ID=key, name="Puzzle location " + puzzle["id"],
                          lat=lat, lng=lng, latsv=lat, lngsv=lng, yaw=yaw, yawsv=yaw,
                          pitch=0, scene=0, panoidsv=puzzle["panoid"], initial=False,
                          zoom=18, maptype=1, balloon=0, se="")
    recommendations["spot"] = list(spots.values())
    recommendations["hiddenSpotIds"] = sorted(hidden_ids)
    recovered_card = card.with_name("Recommend-recovered.json")
    recovered_card.write_text(json.dumps(recommendations, ensure_ascii=False), encoding="utf-8")
    recommend_data = app / "js/gm/data/RecommendData.js"
    anchor = b'$.getJSON("js/gm/resource/Recommend.json",'
    insert_once(recommend_data, anchor,
                b'$.getJSON(window.WSU_ORIGINAL.originalMenus===false?'
                b'"js/gm/resource/Recommend-recovered.json":"js/gm/resource/Recommend.json",')
    load_spots = b'_self._data=_self._localizeSpotNames(data.spot);'
    insert_once(recommend_data, load_spots, load_spots +
                b'_self._hiddenSpotIds=data.hiddenSpotIds||[];')
    get_recommendations = b'this.getData=function(){return _self._data.concat()};'
    insert_once(recommend_data, get_recommendations,
                b'this.getData=function(){if(window.WSU_ORIGINAL.originalMenus!==false)return _self._data.concat();'
                b'return _self._data.filter(function(spot){'
                b'return _self._hiddenSpotIds.indexOf(spot.ID)<0&&spot.ID.indexOf("WSU_PUZZLE_")!==0;'
                b'})};')

    routes = []
    for route in data["recommend_route"]:
        stops = []
        for key in ("start", "wp1", "wp2", "wp3", "goal"):
            value = route.get(key)
            if not value:
                stops.append(None)
                continue
            lat, lng = map(float, value.split(","))
            if not (-90 <= lat <= 90 and -180 <= lng <= 180):
                raise ValueError(f"Invalid route coordinates: {route['id']}")
            stops.append(dict(query=value, name=value, lat=lat, lng=lng))
        if not (stops[0] and stops[-1]):
            raise ValueError(f"Missing route endpoints: {route['id']}")
        routes.append(dict(name=label("hexagon_route", route["id"], route["name"]),
                           mode="driving" if route["travel"] == "0" else "walking", stops=stops))
    resource = app / "resource"
    resource.mkdir(exist_ok=True)
    (resource / "data.json").write_bytes(raw)
    (resource / "records.json").write_text(
            json.dumps(recovered_records_catalog(data), ensure_ascii=False), encoding="utf-8"
        )
    (app / "recovered-routes.js").write_text(
        "window.WSU_RECOMMENDED_ROUTES = " + json.dumps(routes) + ";\n" +
        "window.WSU_RECOVERED_RECOMMENDATIONS = " + json.dumps({
            spot["ID"]: [spot["panoidsv"], spot["latsv"], spot["lngsv"]]
            for spot in data["spot"] if spot.get("panoidsv")
        }) + ";\n", encoding="utf-8")
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="recovered-routes.js"></script>' + anchor)


def install_recovered_menu_css(app, source):
    """Load original menu rules only in the later menu mode."""
    css = source.read_text(encoding="utf-8")
    rules = []
    selectors = re.compile(
        r"^body\.gp\s+#(?:title-(?:mode[\w-]*|config-button|help-button|play-button|footer)"
        r"|setting-(?:language-|miiverse-)?view|config-list-container"
        r"|close-config-language|setting-language-list-container|setting-miiverse-(?:container|buttons)"
        r"|help-menu-view|close-help)"
        r"(?:[\s.:>+~#\w-]*)$"
    )
    settings_selectors = re.compile(
        r"\.(?:close-setting|button-config|config-version-label|config-version-num|setting-miiverse-[\w-]+)"
        r"(?:[\s.:>+~#\w-]*)"
    )
    records_selectors = re.compile(r"[.#]play-(?:menu-[\w-]+|content)(?:[\s.:>+~#\w-]*)")
    for match in re.finditer(r"([^{}]+)\{([^{}]*)\}", re.sub(r"/\*.*?\*/", "", css, flags=re.S)):
        header, declarations = match.groups()
        selected = [selector.strip() for selector in header.split(",") if selectors.fullmatch(selector.strip())
                    or settings_selectors.fullmatch(selector.strip().removeprefix("body.gp "))
                    or records_selectors.fullmatch(selector.strip().removeprefix("body.gp "))
                    or re.fullmatch(r"(?:body\.gp )?\.(?:title-mode-item(?:\.(?:left|center|right))?|title-mode-title|title-mode-caption(?:-selected)?|title-button(?:>span)?)",
                                    selector.strip())]
        if selected:
            scoped = []
            for selector in selected:
                selector = selector.removeprefix("body.gp ")
                if selector.startswith(".title-mode-"):
                    selector = "#title-mode-list " + selector
                if selector.startswith(".title-button"):
                    selector = "#calibration " + selector
                scoped.append("body.wsu-recovered-menus " + selector)
            declarations = declarations.replace("file:///vol/content/app/HexagonRe_for_1.0j/", "")
            rules.append(", ".join(scoped) + " {" + declarations + "}")
    if not rules:
        raise ValueError("Recovered network.css has no matching title menu rules.")
    rules.append("body.wsu-recovered-menus #title-mode-list .title-mode-item "
                 "{ opacity: 1; top: 0; left: 0; float: none; "
                 "-webkit-transition: -webkit-transform 0.5s ease-out; }")
    rules.append("body.wsu-recovered-menus #title-mode-list .title-mode-title, "
                 "body.wsu-recovered-menus #title-mode-list .title-mode-caption "
                 "{ position: static; }")
    rules.append("body.wsu-recovered-menus #title-mode-container "
                 "{ overflow: visible; z-index: 0; }")
    rules.append("body.wsu-recovered-menus #title-mode-list .title-mode-caption "
                 "{ position: relative; top: 4px; }")
    rules.append("body.wsu-recovered-menus #calibration .title-button > span "
                 "{ position: static; font-size: inherit; }")
    rules.append("body.wsu-recovered-menus #title-config-button "
                 "{ left: 0; bottom: 0; background-position: left bottom; background-size: auto; }")
    rules.append("body.wsu-recovered-menus #title-help-button "
                 "{ right: 0; bottom: 0; background-position: right bottom; background-size: auto; }")
    rules.append("body.wsu-recovered-menus #title-footer "
                 "{ position: absolute; left: 0; bottom: 0; }")
    rules.append("body.wsu-recovered-menus #play-menu-view { z-index: 1001; }")
    # The recovered TitleViewModel rotates three slots: left, center, right.
    menu = app / "js/gm/views/CalibrationDrcViewModel.js"
    anchor = b'if(list)list.style.left=(266-titleMode*322)+"px";'
    insert_once(menu, anchor, b'if(list)list.style.left="0px";')
    anchor = b'modes[i].classList[i===titleMode?"add":"remove"]("title-mode-selected");'
    insert_once(menu, anchor, b'{modes[i].classList.remove("left");'
                b'modes[i].classList.remove("center");modes[i].classList.remove("right");'
                b'modes[i].classList.add(["center","right","left"][(i-titleMode+3)%3]);'
                b'var caption=modes[i].querySelector(".title-mode-caption");'
                b'if(caption)caption.classList[i===titleMode?"add":"remove"]("title-mode-caption-selected");'
                + anchor + b'}')
    for old, new in ((b'Math.max(0,titleMode-1)', b'(titleMode+2)%3'),
                     (b'Math.min(2,titleMode+1)', b'(titleMode+1)%3')):
        insert_once(menu, b'titleMode='+old+b';', b'cancelAutoEnter();'
                    b'_self._dispatchSoundEvent2("switch");titleMode='+new+b';')
    (app / "recovered-menu.css").write_text("\n".join(rules) + "\n", encoding="utf-8")
    insert_once(app / "index-gp.html", b"</head>", b'<link rel="stylesheet" href="recovered-menu.css"></head>')
    tv_rules = re.findall(r"body\.tv (#play-menu-[\w-]+)\s*\{([^{}]*)\}", css)
    (app / "recovered-records-tv.css").write_text(
        "\n".join("body.wsu-recovered-menus " + selector + " {" + body + "}"
                  for selector, body in tv_rules), encoding="utf-8"
    )
    insert_once(app / "index.html", b"</head>",
                b'<link rel="stylesheet" href="recovered-records-tv.css"></head>')
    anchor = b'if(!root)return;var list=root.querySelector("#title-mode-list");'
    insert_once(menu, anchor, b'if(!root)return;'
                b'root.ownerDocument.body.classList.add("wsu-recovered-menus");'
                b'var list=root.querySelector("#title-mode-list");')
    index = app / "index.html"
    anchor = b"function onReady() {"
    insert_once(index, anchor, anchor + b"""
    if (gamePadDocument && window.WSU_ORIGINAL.originalMenus === false)
        gamePadDocument.body.classList.add("wsu-recovered-menus");
    if (window.WSU_ORIGINAL.originalMenus === false)
        document.body.classList.add("wsu-recovered-menus");
""")


    restore_title_controls(app, css)
    if (app / "resource/data.json").exists():
        restore_pause_menu(app, css)


def install_street_controls(app, regional_app, css):
    shutil.copyfile(ROOT / "payload/street-controls.js", app / "street-controls.js")
    insert_once(app / "index.html", b"</head>", b'<script src="street-controls.js"></script></head>')
    for name in ("Map", "Sv"):
        vm = app / ("js/gm/views/" + name + "ViewModel.js")
        hook = b'this.isTrainingMode=ko.observable(false);'
        insert_once(vm, hook, hook + b'window.WSU_STREET_CONTROLS.bind(this,ko);')
    # The later SvViewModel sends separate TV and GamePad sound events.
    hook = b'_self._dispatchSoundEvent2(_self.isDisplaySv()==false?"mirror-to-sv-tv":"mirror-to-map-tv");'
    insert_once(vm, hook, hook + b'if(_self.usesLaterStreetControls())_self._dispatchSoundEvent2(_self.isDisplaySv()==false?"mirror-to-sv":"mirror-to-map");')
    hook = b'Debug.log("SvViewModel.onClickCameraButton");'
    insert_once(vm, hook, hook + b'if(_self.usesLaterStreetControls()&&CacheData.getInstance().loadJSON(Config.SaveData.Key.SV_PLACE,null)==null)return;')
    hook = b'var index=model.getArrowIndexByScreenPoint(x,y);'
    insert_once(vm, hook, hook + b'if(index===-1)index=window.WSU_STREET_CONTROLS.hit(_self,x,y);')
    hook = b'var listLength=_self._cachedPanoList.length;\nif(_self._model.gotoFrontPanorama()){'
    insert_once(vm, hook, b'if(!_self.recoveredWalk.step(_self)){' + hook + b'_self.recoveredWalk.moved(_self);')
    hook = b'else{traceBoardGate("wait-renderer",arrow.panoId);}'
    insert_once(vm, hook, hook + b'}')
    hook = b'_self.isTrainingMode(_self._isTrainingMode);'
    vm.write_bytes(vm.read_bytes().replace(hook, hook + b'if(!_self._isTrainingMode)_self.recoveredWalk.reset();'))
    gp = app / "views/map-gp.html"
    hook = b'<div id="sv-map-button"'
    insert_once(gp, hook, b'''<div id="sv-map-random-walk" class="anim-button"
        data-bind="visible: usesLaterStreetControls(), click: toggleWalk, css: {selected: recoveredWalk.enabled}"></div>
        ''' + hook)
    with (app / "views/sv-tv.html").open("a") as out:
        out.write('<div id="sv-map-random-walk-counter" data-bind="visible: usesLaterStreetControls() &amp;&amp; isTrainingMode() &amp;&amp; recoveredWalk.enabled(), text: recoveredWalk.remaining"></div>')
    for side, sheet in (("gp", "recovered-menu.css"), ("tv", "recovered-records-tv.css")):
        with (app / sheet).open("a") as out:
            for sel, body in re.findall(r"body\." + side + r" (#sv-map-random-walk[^{}]*)\{([^{}]*)\}", css):
                if side == "gp" and "counter" in sel:
                    continue
                body = re.sub(r"file:///vol/content/app/[^/]+/", "", body)
                for asset in re.findall(r"url\((img/[^)]+)\)", body):
                    shutil.copyfile(regional_app / asset, app / asset)
                out.write("\nbody " + sel + "{" + body + "}\n")


def restore_entry_prompt(app, regional_app, css):
    vm = app / "js/gm/views/CalibrationDrcViewModel.js"
    hook = b'function chooseTitle(index){'
    insert_once(vm, hook, b"""
this.pointAtTv=ko.observable(false);
this.confirmPointing=function(){
    if(!leaving && _self.pointAtTv()) _self.startGamePad();
};
this.cancelPointing=function(){
    if(leaving || !_self.pointAtTv())return;
    _self.pointAtTv(false);
    _self._dispatchSoundEvent2("cancel");
    activeTitle=true;
    restartIdle();
};
""" + hook)
    hook = b'[_self.startBalanceBoard,_self.startGamePad,_self.startSlideshow][index]();'
    insert_once(vm, hook, b'if(index===1){_self.pointAtTv(true);return;}' + hook)
    hook = b'if(button===ControllerButton.GAMEPAD_LEFT)return moveTitle(-1);'
    insert_once(vm, hook, b"""if(_self.pointAtTv()){
        if(button===ControllerButton.GAMEPAD_A)_self.confirmPointing();
        if(button===ControllerButton.GAMEPAD_B)_self.cancelPointing();
        return;
    }
    """ + hook)
    insert_once(vm, b'showTitle(display);', b'if(display==="gp")_self.pointAtTv(false);showTitle(display);')
    for side, sheet in (("gp", "recovered-menu.css"), ("tv", "recovered-records-tv.css")):
        view = app / "views" / ("calibration-drc-" + side + "-later.html")
        original = (regional_app / "views" / view.name.replace("-later", "")).read_text()
        original = original.replace('id="calibration"', 'id="point-at-tv"')
        original = re.sub(r'visibleEx: \{visible: contents.calibrationDrc(?:Gp|Tv)\}', 'visible: pointAtTv', original)
        original = original.replace("clickEx: {click: onClickGoTo, button: 'A'}", "click: confirmPointing")
        original = original.replace("clickEx: {click: onClickReturn, button: 'B'}", "visible: pointAtTv, click: cancelPointing")
        view.write_text('<div data-bind="visible: !pointAtTv()">' + view.read_text() + '</div>' + original)
        with (app / sheet).open("a") as out:
            for selector, body in re.findall(r"body\." + side + r" (#calibration(?!-)[^{}]*|\.close-setting)\s*\{([^{}]*)\}", css):
                if selector.strip() == ".close-setting":
                    selector = "#point-at-tv + .close-setting"
                body = re.sub(r"file:///vol/content/app/[^/]+/", "", body).replace("display: none;", "")
                out.write("\nbody " + selector.replace("#calibration", "#point-at-tv") + "{" + body + "}\n")


def restore_recommended_routes(app, regional_app, css):
    catalog = json.loads((app / "resource/data.json").read_text())
    messages = app / "js/gm/resource/messages.json"
    table = json.loads(messages.read_text())
    table["hexagon_message"]["167"] = catalog["hexagon_message"]["167"]
    messages.write_text(json.dumps(table, ensure_ascii=False))
    routes = app / "recovered-routes.js"
    with (app / "route-search.js").open("a") as script:
        script.write("\nwindow.WSU_ROUTE_SEARCH.hasTabs=true;\n")
    line, other = routes.read_text().split("\n", 1)
    entries = json.loads(line.split(" = ", 1)[1].rstrip(";"))
    for entry, data in zip(entries, catalog["recommend_route"], strict=True):
        entry.update(source=data, labels=catalog["hexagon_route"][data["id"]])
    routes.write_text("window.WSU_RECOMMENDED_ROUTES = " + json.dumps(entries) + ";\n" + other)
    for display in ("gp", "tv"):
        name = "recommend-" + display + ".html"
        text = (regional_app / "views" / name).read_text()
        for key, value in (("data[0].data", "spot"), ("data[1].data", "routes"),
                           ("data[0].marker", "marker"), ("data[1].marker", "routeMarkers"),
                           ("tops[0]()", "top2()"), ("tops[1]()", "routeTop()")):
            text = text.replace(key, value)
        text = text.replace("mousedown: onClickChangeMode", "mousedown: onClickChangeMode, click: onClickChangeMode")
        text = text.replace('class="dn"', 'class="dn" style="display:none"')
        text = re.sub(r'class="([^"]+ dn)"', r'class="\1" style="display:none"', text)
        install_later_view(app, name, text)
    vm = app / "js/gm/views/RecommendViewModel.js"
    hook = b'this._loadVisiblePreviews=function(){'
    insert_once(vm, hook, (ROOT / "payload/recommend-modes.js").read_bytes() + hook + b'if(_self.mode())return;')
    hook = b'this._onScroll=function(top){'
    insert_once(vm, hook, hook + b'if(_self.mode()){scrollRoutes(top);return;}')
    hook = b'_self._previewVisible=true;'
    insert_once(vm, hook, hook + b'if(_self.mode())scrollRoutes(_self.top());')
    clean = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    with (app / "recovered-menu.css").open("a") as gp, (app / "recovered-records-tv.css").open("a") as tv:
        for selectors, body in re.findall(r"([^{}]+)\{([^{}]*)\}", clean):
            for selector in selectors.split(","):
                selector = selector.strip()
                if selector.startswith("body.gp ") and re.match(r"(?:#recommend|\.recommend-|\.spot-mode-|\.spot-title$|\.spot-header$|#bookmark-content-header$)", selector[8:]):
                    out = gp
                elif selector.startswith("body.tv .route-marker"):
                    out = tv
                else:
                    continue
                rule = selector[8:]
                if not rule.startswith("#recommend-view"):
                    rule = "#recommend-view " + rule
                out.write("\nbody.wsu-recovered-menus " + rule + " {" +
                          body.replace("file:///vol/content/app/HexagonRe_for_1.0j/", "") + "}\n")
        gp.write("""
body.wsu-recovered-menus #recommend-view .recommend-spot-name {color:#333;clear:both}
body.wsu-recovered-menus #recommend-view #bookmark-content-header {z-index:3;height:0}
body.wsu-recovered-menus #recommend-view .abs-tl {position:absolute;left:0;top:0}
body.wsu-recovered-menus #recommend-view .spot-mode-change-container {left:528px}
body.wsu-recovered-menus #recommend-view #recommend-spot-list {margin:195px 0 0 0;width:760px}
body.wsu-recovered-menus #recommend-view #recommend-route-list {width:760px}
body.wsu-recovered-menus #recommend-view .recommend-route-item {height:250px}
body.wsu-recovered-menus #recommend-view #y-close-button {position:absolute;top:0;right:0;z-index:2}
""")


def restore_pause_menu(app, css):
    # The v96 stylesheet uses the same IDs with different dimensions. Replace
    # only the later layout, keeping the stock menu and Route View separate.
    start = css.index("body.gp #pause-menu-view")
    end = css.index("body.gp #y-close-button-left", start)
    block = re.sub(r"/\*.*?\*/", "", css[start:end], flags=re.S)
    block = block.replace("file:///vol/content/app/HexagonRe_for_1.0j/", "")
    scope = "#pause-menu-view .wsu-late-pause"
    block = block.replace("body.gp #pause-menu-view", scope).replace("body.gp ", scope + " ")
    block += """
#pause-menu-view .wsu-late-pause {width:854px;height:480px}
.wsu-late-pause .abs-tl {position:absolute;top:0;left:0}
.wsu-late-pause .abs-tr {position:absolute;top:0;right:0}
#pause-menu-view .wsu-late-pause #y-static-map {padding:0;right:auto;background:none}
#pause-menu-view .wsu-late-pause .y-icon>span {margin:0}
#pause-menu-view .wsu-late-pause .y-button-list {position:static;float:none}
#pause-menu-view .wsu-late-pause .y-button-item {position:static;line-height:22px}
#pause-menu-view .wsu-late-pause #y-help-title-button {margin-bottom:0}
#pause-menu-view .wsu-late-pause #y-lower-area {z-index:2}
#pause-menu-view .wsu-late-pause {position:absolute;top:0;left:0;z-index:0}
#pause-menu-view .wsu-late-pause .y-icon {background-repeat:no-repeat}
#pause-menu-view .wsu-late-pause .y-button {margin-bottom:0}
"""
    path = app / "route.css"
    style = path.read_text()
    first = style.index(".wsu-late-pause {")
    last = style.index(".wsu-route-picker .map-search-route-preview-image", first)
    path.write_text(style[:first] + block + style[last:])
    page = app / "views/pause-menu-gp-later.html"
    html = page.read_text().replace('class="abs-tl" id="y-help-title-button"', 'id="y-help-title-button"')
    # Preserve the original in-flow help row (the retail template says "clas").
    html = html.replace('hexagon_message.36"', 'hexagon_message.108"', 1)
    messages = app / "js/gm/resource/messages.json"
    table = json.loads(messages.read_text())
    source = json.loads((app / "resource/data.json").read_text())["hexagon_message"]
    for key, label in (("102", "Route View"), ("700", "Records"), ("108", "")):
        table["hexagon_message"][key] = source[key]
        if label:
            html = html.replace(f"<span>{label}</span>",
                f'<span class="message" data-msg-id="hexagon_message.{key}">{label}</span>', 1)
    messages.write_text(json.dumps(table, ensure_ascii=False))
    page.write_text(html)
    menu = app / "js/gm/views/PauseMenuViewModel.js"
    code = menu.read_text().replace("380,400,", "380,(_self.originalMenus?400:370),")
    first = code.index("_self.country(place.country);")
    last = code.index("}var data=SvUtil.getMapStatus()", first)
    code = code[:first] + "if(_self.originalMenus){" + code[first:last] + """}else{
        var label=pauseLocation(place);
        _self.country(label[0]);
        _self.placeName(label[0] && label[1]?" "+label[1]:label[1]);
    }""" + code[last:]
    code = code.replace('if(display==="gp")WSU_ROUTE_SEARCH.hide();',
        'if(display==="gp"){++_self._mapRequest;WSU_ROUTE_SEARCH.hide();}')
    code = code.replace('this._onChangeMap=function(e){',
        (ROOT / 'payload/pause-options.js').read_text() + 'this._onChangeMap=function(e){')
    code = code.replace('e.type="map_status_changed";_self.dispatchEvent(e)',
        'if(_self.originalMenus){e.type="map_status_changed";_self.dispatchEvent(e)}'
        'else if(pauseTimer===null)flushPauseOptions(false)')
    code = code.replace('_self.weatherTypeId(data.weatherTypeId);',
        '_self.weatherTypeId(data.weatherTypeId);sentOptions=pauseOptions();')
    code = code.replace('++_self._mapRequest;', '++_self._mapRequest;if(pauseTimer!==null)flushPauseOptions(true);')
    code = code.replace('this.trigWeatherType=function(){',
        'this.trigWeatherType=function(){if(!_self.originalMenus)_self._dispatchSoundEvent2("switch");')
    labels = json.loads((app / "resource/data.json").read_text())["hexagon_spot"]
    translations = {key: {lang: value["text"] for lang, value in row.items()
                           if "text" in value} for key, row in labels.items()}
    code = code.replace('this.isInvisibleCountry=ko.computed(function(){return !_self.country();});',
        'var pauseSpotLabels=' + json.dumps(translations) + ';'
        'this.isInvisibleCountry=ko.computed(function(){return !_self.country()&&!_self.placeName();});')
    menu.write_text(code)


def restore_title_controls(app, css):
    menu = app / "js/gm/views/CalibrationDrcViewModel.js"
    controls = (ROOT / "payload/title-controls.js").read_bytes()
    source = menu.read_bytes()
    start = source.index(b'this.selectTitleMode=')
    end = source.index(b'this.updateTitleMode=function(){', start)
    source = source[:start] + controls + b"""
this.selectTitleMode=chooseTitle;
this.updateTitleMode=function(previous){""" + source[end+len(b'this.updateTitleMode=function(){'):]
    start = source.index(b'if(button===ControllerButton.GAMEPAD_LEFT)', source.index(b'var titleDown='))
    end = source.index(b'return titleDown(button);};', start)
    source = source[:start] + b"""
if(slideTimer||leaving)return;
if(button===ControllerButton.GAMEPAD_LEFT)return moveTitle(-1);
if(button===ControllerButton.GAMEPAD_RIGHT)return moveTitle(1);
if(button===ControllerButton.GAMEPAD_A)return chooseTitle(titleMode);
""" + source[end:]
    menu.write_bytes(source)
    insert_once(menu, b'if(!root)return;root.setAttribute("data-wsu-records-origin","title");',
                b'if(!root)return;stopTitleTimers();_self._dispatchSoundEvent2("decide");'
                b'_self._dispatchStopBgmEvent(500);root.setAttribute("data-wsu-records-origin","title");')
    insert_once(menu, b'if(display==="gp"&&!_self.originalMenus)_self.updateTitleMode();',
                b'if(display==="gp"&&!_self.originalMenus){_self._dispatchSoundEvent2("init",true);_self.updateTitleMode();}')
    insert_once(menu, b'modes[i].classList.add(["center","right","left"][(i-titleMode+3)%3]);', b"""
var positions=["center","right","left"], target=positions[(i-titleMode+3)%3];
for(var a=0;a<3;a++)for(var b=0;b<3;b++)
    modes[i].classList.remove(positions[a]+"-to-"+positions[b]);
modes[i].classList.add(previous===undefined?target:positions[(i-previous+3)%3]+"-to-"+target);
""")
    insert_once(menu, b'_self._dispatchStopBgmEvent(200);CacheData',
                b'_self._dispatchStopBgmEvent(1000);CacheData')
    insert_once(menu, b'_self._dispatchSoundEvent2("calibration-a");',
                b'if(_self.originalMenus)_self._dispatchSoundEvent2("calibration-a");')
    insert_once(menu, b'_self._dispatchSoundEvent2("decide");_self.requestReplaceView("#calibration-wbc-view")',
                b'if(_self.originalMenus)_self._dispatchSoundEvent2("decide");_self.requestReplaceView("#calibration-wbc-view")')
    frames = re.findall(r'@-webkit-keyframes (?:left|right|center)-move-(?:left|right|center)-gp\s*\{(?:[^{}]|\{[^{}]*\})*\}', css)
    moves = re.findall(r'body\.gp (\.title-mode-item\.\w+-to-\w+\s*\{[^}]*\})', css)
    if len(frames)!=6 or len(moves)!=6:
        raise ValueError("Incomplete title animations in cached CSS")
    scope = "body.wsu-recovered-menus #title-mode-list "
    with (app/"recovered-menu.css").open("a", encoding="utf-8") as out:
        out.write(scope+".title-mode-item { -webkit-transition:none; }\n")
        out.write("\n".join(frames+[scope+m for m in moves])+"\n")


def install_regional_labels(app):
    path = app / "js/gm/resource/messages.json"
    data = json.loads(path.read_text())
    catalog = app / "resource/data.json"
    labels = (json.loads(catalog.read_text())["hexagon_message"] if catalog.exists()
              else json.loads((ROOT / "payload/menu-labels.json").read_text()))
    # v96 message 38 instructs the user to press X. The later caption
    # reuses the number for a different purpose.
    for key, translations in labels.items():
        if key == "38":
            key = "9902"
            view = app / "views/calibration-drc-gp-later.html"
            if view.exists():
                view.write_text(view.read_text().replace('data-msg-id="hexagon_message.38"',
                                                         'data-msg-id="hexagon_message.9902"'))
        data["hexagon_message"].setdefault(key, {}).update(translations)
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def repair_menu_resources(app):
    """Keep the legacy lookup working for both canvas and image controls."""
    folder = app / "js/gm/resource"
    buttons = folder / "imagebuttons.json"
    table = json.loads(buttons.read_text())
    for entry in table["close-post-menu"].values():
        if not (app / entry["text"]).is_file():
            entry["text"] = "img/common/drc_btn_rootSearch_4.png"
    buttons.write_text(json.dumps(table, ensure_ascii=False))

    # The v96 Settings/Help artwork bakes the label into the image. Use
    # v144's text-free icons and localized spans if a regional PNG is absent.
    view = app / "views/calibration-drc-gp.html"
    for button, art, key in (("config", "03", "13"), ("help", "04", "82")):
        name = "init-menu-" + button
        if all((app / entry["text"]).is_file() for entry in table[name].values()):
            continue
        pattern = rf'<img id="button-{name}"[^>]*?(data-bind="[^"]*")[^>]*>'
        replacement = (rf'<div id="button-{name}" class="anim-button wsu-legacy-action" \1>'
                       f'<img src="img/title/drc_btn_title_{art}.png" />'
                       f'<span class="message" data-msg-id="hexagon_message.{key}"></span></div>')
        text, count = re.subn(pattern, replacement, view.read_text())
        if count:
            view.write_text(text)
    with (app / "css/style-gp.css").open("a") as css:
        css.write("""
.wsu-legacy-action { width:114px; height:115px; text-align:center; color:#333; }
.wsu-legacy-action img { width:100%; height:100%; -webkit-transform:scaleY(-1); }
.wsu-legacy-action span { position:absolute; top:66px; left:0; width:100%; font-size:15px; }
""")
    messages = folder / "messages.json"
    data = json.loads(messages.read_text())
    # The original Japanese comment in common-tv.html supplies this missing prompt.
    waits = dict(Japanese="しばらくお待ちください。", English="Please wait.",
                 French="Veuillez patienter.", Spanish="Espera un momento.",
                 German="Bitte warten.", Italian="Attendi.", Dutch="Even geduld.",
                 Russian="Подождите.", Portuguese="Aguarde.")
    group = data["hexagon_message"]
    # v144 uses 115 for route selection. The legacy TV transition uses
    # the same number for a map notice after a failed Street View lookup.
    notice = app / "views/common-tv.html"
    notice.write_text(notice.read_text().replace('data-msg-id="hexagon_message.115"',
                                                 'data-msg-id="hexagon_message.9901"'))
    map_note = dict(Japanese="の地図を表示します。", English="Showing the map.",
                    French="Affichage de la carte.", Spanish="Mostrando el mapa.",
                    German="Die Karte wird angezeigt.", Italian="Visualizzazione della mappa.",
                    Dutch="De kaart wordt weergegeven.", Russian="Показ карты.",
                    Portuguese="A mostrar o mapa.")
    group["9901"] = {locale: {"text": map_note[locale.split("_")[-1].split("(")[0]]}
                     for locale in group["13"] if locale.split("_")[-1].split("(")[0] in map_note}
    if "300" not in group:
        group["300"] = json.loads((ROOT / "payload/menu-labels.json").read_text())["300"]
    row = group.setdefault("2", {})
    for locale in group["13"]:
        language = locale.split("_")[-1].split("(")[0]
        if language in waits:
            row.setdefault(locale, {"text": waits[language]})
    messages.write_text(json.dumps(data, ensure_ascii=False))


def restore_gamepad_back_buttons(app):
    """Use v144's shared arrow where the legacy localized button is missing."""
    arrow = "img/common/drc_btn_map_back.png"
    if not (app / arrow).is_file():
        raise FileNotFoundError(app / arrow)
    for name in ("calibration-wbc", "check-wbc", "setting", "setting-language", "setting-miiverse"):
        view = app / "views" / (name + "-gp.html")
        # Keep each view's own touch, B and visibility bindings.
        insert_once(view, b'class="message anim-button close-setting" data-msg-id="close-config"',
                    f'class="anim-button close-setting" src="{arrow}"'.encode())


def fix_gamepad_terms_labels(app):
    """Keep localized labels visible above the GamePad's terms button art."""
    view = app / "views/eula-gp.html"
    # Preserve the game’s language lookup for the heading and both choices.
    for key in ("16", "6", "7"):
        if f'hexagon_message.{key}"' not in view.read_text():
            raise ValueError("Missing GamePad terms message " + key)
    with (app / "css/style-gp.css").open("a", encoding="utf-8") as css:
        css.write("""
#eula-view .title { height: 79px; }
#eula-view .title span.message {
    display: inline-block;
    position: relative;
    vertical-align: top;
    z-index: 2;
    -webkit-transform: none;
}
#eula-view .button-back button .message {
    position: absolute;
    display: block;
    top: 0;
    left: 0;
    right: 0;
    line-height: 82px;
    -webkit-transform: none;
}
""")


def write_event_catalog(app):
    recommendations = json.loads(
        (app / "js/gm/resource/Recommend.json").read_text(encoding="utf-8")
    )["spot"]
    sources = json.loads((ROOT / "payload/event-captures.json").read_text(encoding="utf-8"))
    alternates = sources["recommendation_alternates"]
    entries = [
        [spot["latsv"], spot["lngsv"], spot["panoidsv"],
         alternates.get(spot["panoidsv"], [None])[0], spot["lat"], spot["lng"], spot["scene"]]
        for spot in recommendations if spot.get("se") and spot.get("panoidsv")
    ]
    entries.extend([lat, lng, pano, None] for lat, lng, pano, _ in sources["travelers"])
    (app / "event-captures.js").write_text(
        "window.WSU_EVENT_CAPTURES = " + json.dumps(entries, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    insert_once(app / "index.html", b'<script src="streetview-direct.js"></script>',
                b'<script src="event-captures.js"></script>'
                b'<script src="streetview-direct.js"></script>'
                b'<script src="travelers.js"></script>')


def insert_once(path, anchor, replacement):
    content = path.read_bytes()
    if content.count(anchor) != 1:
        raise ValueError(f"Could not locate a unique patch point in {path.name}.")
    path.write_bytes(content.replace(anchor, replacement))


def recover_detail(model, view):
    anchor = b'var highDetailPending=false, refinementCeiling=5;'
    insert_once(model, anchor, anchor + b'''
var detailRetries=0, detailRetryTimer=null;
function resetDetailRetry(){
    clearTimeout(detailRetryTimer);
    detailRetryTimer=null;
    detailRetries=0;
}
function retryDetail(shown,level){
    if(detailRetryTimer!==null)return true;
    if(detailRetries>=2)return false;
    var id=shown.panoId, attempt=++detailRetries;
    _self.traceBalancePanorama("detail-retry",id,[attempt]);
    var timer=setTimeout(function(){
        if(timer!==detailRetryTimer)return;
        detailRetryTimer=null;
        if(shown!==_self._displayedTileList||id!==_self._currentPanoId||
           id!==_self._processingPanoId||window.WSU_ORIGINAL.refiningPanorama!==id)return;
        if(window.WSU_ORIGINAL.sharpenPanoramaDetail<level){
            window.WSU_ORIGINAL.refiningPanorama=null;
            return;
        }
        if(shown.parent.isLoading){
            if(!retryDetail(shown,level))window.WSU_ORIGINAL.refiningPanorama=null;
            return;
        }
        _self._svPrecache.loadMoreTileList(shown.parent,level);
    },attempt===1?750:2500);
    detailRetryTimer=timer;
    return true;
}
''')
    for anchor in (b'function arrivalZoom(data, level){', b'this.gotoPanorama=function(panoId,latLng,radius,tag,level){'):
        insert_once(model, anchor, anchor+b'resetDetailRetry();')
    anchor = b'refinementCeiling=Math.min(refinementCeiling,e.tileList.zoomLevel-1);'
    insert_once(model, anchor, b'''if(e.tileList.zoomLevel>=1&&e.tileList.zoomLevel<=5&&shown.zoomLevel<e.tileList.zoomLevel&&
        window.WSU_ORIGINAL.sharpenPanoramaDetail>=e.tileList.zoomLevel&&retryDetail(shown,e.tileList.zoomLevel))return;
    ''' + anchor)
    anchor = b'_self._model.loadHiQualityPanorama()};this._loadCountryCode='
    insert_once(view, anchor, b'''if(_self._model.loadHiQualityPanorama()===false&&
        Date.now()<_self._walkDetailDeadline+12000){
    _self._lv3Timer.start();
}
};this._loadCountryCode=''')


def guard_walk_prefetch(model):
    # The cache and foreground callbacks may share a metadata response.
    # Only the foreground callback should choose the arrival tile level.
    anchor = b'if(tag==gm.models.SvModel.MOVE_TYPE.ARROW1||tag==gm.models.SvModel.MOVE_TYPE.ARROW2){var nextPanoId='
    insert_once(model, anchor, b'''
if(type===_self.DOWNLOAD_TYPE.CACHE && tag===gm.models.SvModel.MOVE_TYPE.ARROW &&
   window.WSU_ORIGINAL.walkingDestination){
    _self.traceBalancePanorama("walk-skip-prefetch",e.data.Location.panoId,[level]);
    return;
}
''' + anchor)


def install_quiet_auto_entry(app):
    view = app / "js/gm/views/SvViewModel.js"
    # Some entry paths dispatch A directly without going through the title timer.
    hook = b'pendingGuide = display === "gp" &&'
    insert_once(view, hook, b'''
var bridge=window.WSU_ORIGINAL;
if(display==="gp"){
    quietArrival=!!(firstEntry && bridge && bridge.autoEnterStreetView &&
        bridge.autoEnterStreetView() && !_self._isTrainingMode &&
        !WSU_SLIDESHOW.active() && !WSU_ROUTE_PLAYBACK.active());
    firstEntry=false;
    if(quietArrival && window.WSU_TRACE)window.WSU_TRACE.event("quiet-auto-entry",[1]);
}
pendingGuide = !quietArrival && display === "gp" &&''')
    insert_once(view, b'var arrivalName = "";', b'var arrivalName = "", quietArrival = false, firstEntry = true;')
    hook = b'arrivalName = spot && spot.name &&'
    insert_once(view, hook, b'arrivalName = !quietArrival && spot && spot.name &&')
    insert_once(view, b'showArrivalBanner(e);', b'quietArrival=false;showArrivalBanner(e);')
    for hook in (b'this._onSvError=function(e){', b'this._onHide=function(display){if(display==="gp"){'):
        insert_once(view, hook, hook + b'quietArrival=false;')


def defer_street_view_guide(app):
    view = app / "js/gm/views/SvViewModel.js"
    anchor = b'this._onShow=function(display){'
    insert_once(view, anchor, b"""
var pendingGuide = false, guideImageReady = false;
function presentGuideWhenReady() {
    if (!pendingGuide || !guideImageReady || _self.telop()) return;
    pendingGuide = false;
    _self._showFirstGuide();
}
""" + anchor)
    anchor = b'_self.goToBySaveData();_self._resetCameraZoom();'
    insert_once(view, anchor, b"""
pendingGuide = display === "gp" && !WSU_SLIDESHOW.active() && !WSU_ROUTE_PLAYBACK.active();
guideImageReady = false;
""" + anchor)
    insert_once(view, b'else{_self._showFirstGuide()}WSU_SLIDESHOW.show',
                b'else if(_self._isTrainingMode){_self._showFirstGuide()}WSU_SLIDESHOW.show')
    anchor = b'showArrivalBanner(e);'
    insert_once(view, anchor, anchor + b'guideImageReady=true;presentGuideWhenReady();')
    anchor = b'_self._hideTelop()};this.onClickPolicy='
    insert_once(view, anchor, b'_self._hideTelop();presentGuideWhenReady()};this.onClickPolicy=')
    anchor = b'this._onHide=function(display){if(display==="gp"){'
    insert_once(view, anchor, anchor + b'pendingGuide=false;guideImageReady=false;')
    anchor = b'guide.guide1(true);'
    insert_once(view, anchor, anchor + b'if(window.WSU_TRACE)window.WSU_TRACE.event("street-guide-visible",[1]);')


def install_arrival_banner(app):
    view = app / "js/gm/views/SvViewModel.js"
    anchor = b'this.goToBySaveData=function(){'
    insert_once(view, anchor, b"""
var arrivalName = "";
function showArrivalBanner(e) {
    var name = arrivalName;
    arrivalName = "";
    if (!name || WSU_SLIDESHOW.active() || WSU_ROUTE_PLAYBACK.active()) return;
    var location = e.data.Location || {};
    var banner = _self._telop || _self._createTelopData(
        location.country, location.region, location.description || name);
    if (!banner.country && !banner.region && !banner.description) banner.description = name;
    banner.imageDate = e.imageDate || "";
    banner.elevation = "-";
    _self._showTelop();
    _self._isTelopEnabled = false;
    _self.telop(banner);
    _self._dispatchDialogEvent("telop", "", "", banner);
    if (window.WSU_TRACE) window.WSU_TRACE.event("arrival-banner-open", [1]);
}
""" + anchor)
    anchor = b'pendingFavoriteLook=spot&&spot.favoriteLook||null;'
    insert_once(view, anchor, anchor + br"""
arrivalName = spot && spot.name && !_self._isTrainingMode &&
    !WSU_SLIDESHOW.active() && !WSU_ROUTE_PLAYBACK.active() ?
    String(spot.name).replace(/\\n|\n/g, " ").trim() : "";
if (window.WSU_TRACE) window.WSU_TRACE.event("arrival-banner-request",
    [!!spot, !!arrivalName, _self._isFirstTime]);
""")
    anchor = b'_self._cachePanorama(e.data);var favoriteLook=pendingFavoriteLook;'
    insert_once(view, anchor, b'showArrivalBanner(e);' + anchor)
    for anchor in (b'this._onSvError=function(e){', b'this._onHide=function(display){if(display==="gp"){'):
        insert_once(view, anchor, anchor + b'arrivalName="";')
    anchor = b'this.onTelopAnimEnd=function(){'
    insert_once(view, anchor, anchor + b'if(window.WSU_TRACE)window.WSU_TRACE.event("arrival-banner-end",[1]);')


def preserve_street_view_names(app):
    # The coordinates-only geocoder cannot fill missing address components.
    # Preserve partial labels and leave the fallback for truly unnamed points.
    loader = app / "js/gm/util/PlaceName.js"
    insert_once(loader,
                b'if(region==""&&description!=""){description=""}if(country==""||(region===""&&description===""))',
                b'if(!country.trim() && !region.trim() && !description.trim())')
    insert_once(loader, b'if(country==""){return""}var placeName',
                b'if(!country.trim()){return (region+" "+description).trim()}var placeName')


def install_image_source_cleanup(app):
    # Keep large data URLs out of DOM attributes and release the queue reference
    # as soon as the decoder owns the URL.
    loader = app / "js/gm/data/ImageLoader.js"
    insert_once(loader, b"image.dataset.source = url;", b"image._wsuSource = url;")
    insert_once(loader, b"image.dataset.source.length", b"image._wsuSource.length")
    insert_once(loader, b"image.src=image.dataset.source;",
                b"image.src=image._wsuSource; image._wsuSource=null;")


def install_tile_recovery(app):
    loader = app / "js/gm/data/TileLoader.js"
    # Preserve the Google request across a failed SD decode and any later retry.
    insert_once(loader, b"tile.url = data;", b"""
        var local = data.indexOf("recommendation-cache/tiles/") === 0 || data.indexOf("location-metadata/tiles/") === 0;
        if (!local) tile.url = data;""")
    insert_once(loader, b"generation: requestGeneration}", b"generation: requestGeneration, local: local}")
    insert_once(loader, b"tile.isLoaded=false;_self._dispatchErrorEvent", b"""
if (e.tag.local) {
    WSU_ORIGINAL.invalidateLocalTiles(tile.url);
    _self._loadTile(tile, tile.url, e.tag.tag);
    return;
}
tile.isLoaded=false;_self._dispatchErrorEvent""")


def install_guide_selection(app):
    model = app / "js/gm/models/MapModel.js"
    insert_once(model, b'_self._placeLoader.downloadName("",_self._map.getCenter(),radius)', b"""
    var map=_self._map, center=map.getCenter(), scene=map.guideCenterScene();
    if(window.WSU_ORIGINAL.selectGuideDot)window.WSU_ORIGINAL.selectGuideDot(scene);
    if(scene){
        if(window.WSU_TRACE)window.WSU_TRACE.event("guide-center-hit",[map.getZoom()]);
        _self._placeLoader.downloadName(scene.Location.panoId,null,radius);
    }else _self._placeLoader.downloadName("",center,radius)""")
    insert_once(model, b'var url=Util.getSvPreviewUrl("",latLng,110,110,zoom)',
                b'var scene=map.guideCenterScene();var url=Util.getSvPreviewUrl(scene?scene.Location.panoId:"",latLng,110,110,zoom)')


def install_map_tap(app):
    drag = app / "js/gm/util/MapDragLayer.js"
    insert_once(drag, b"var downX=0;var downY=0;", b"var downX=0,downY=0,startX=0,startY=0,tap=true;")
    insert_once(drag, b"downX=e.clientX;downY=e.clientY;downFlag=true;_self._dispatchDragStartEvent",
                b"startX=downX=e.clientX;startY=downY=e.clientY;downFlag=true;tap=true;_self._dispatchDragStartEvent")
    insert_once(drag, b"var x=e.clientX-downX;var y=e.clientY-downY;",
                b"var x=e.clientX-downX;var y=e.clientY-downY;"
                b"if(Math.abs(e.clientX-startX)>8||Math.abs(e.clientY-startY)>8)tap=false;"
                b"if(tap)return;")
    insert_once(drag, b"_self._dispatchDragEndEvent(0,0)",
                b"_self._dispatchDragEndEvent(e.clientX,e.clientY,tap&&"
                b"Math.abs(e.clientX-startX)<=8&&Math.abs(e.clientY-startY)<=8)")
    insert_once(drag, b'this._dispatchDragEndEvent=function(x,y){var event={type:"dragend",target:_self,x:x,y:y}',
                b'this._dispatchDragEndEvent=function(x,y,tap){var event={type:"dragend",target:_self,x:x,y:y,tap:tap}')
    view = app / "js/gm/views/MapViewModel.js"
    anchor = b"_self._removeMoveFlag(_self._enumMoveFlag.DRAG)};this.createMap="
    insert_once(view, anchor, b"""_self._removeMoveFlag(_self._enumMoveFlag.DRAG);
    if(!e.tap||_self._xFlag!==0||(_self._isTrainingMode&&!_self._isMirrorMode))return;
    var model=_self._maps.gp, map=model.getMap(), rect=map.getDiv().getBoundingClientRect();
    var point=new google.maps.Point(e.x-rect.left,e.y-rect.top);
    if(point.x<0||point.y<0||point.x>=rect.width||point.y>=rect.height)return;
    var projection=map.projection(), hit=map.guideTapPoint(point);
    if(window.WSU_ORIGINAL.selectGuideDot)window.WSU_ORIGINAL.selectGuideDot(hit.scene||null);
    var center=hit.scene?new google.maps.LatLng(hit.scene.Location.lat,hit.scene.Location.lng):
        projection.fromContainerPixelToLatLng(point);
    var zoom=model.getZoom();
    _self._previewZoomLevel=zoom;
    if(window.WSU_TRACE){
        window.WSU_TRACE.event("map-tap",[point.x,point.y,zoom,_self._previewZoomLevel]);
        window.WSU_TRACE.event("guide-tap-hit",[zoom,hit!==point?1:0,
            Math.round(hit.x-point.x),Math.round(hit.y-point.y)]);
    }
    _self._scrollTime=Math.max(1,_self._scrollTime);
    _self._isMoved=true;
    if(model.getCenter().equals(center))model.loadPlaceData(_self._previewZoomLevel);
    else model.setCenter(center);
};this.createMap=""")


def install_traveler_hooks(app):
    street_view = app / "js/gm/views/SvViewModel.js"
    for anchor, addition in (
        (b"this._onSvSuccessBeforeUpdate=function(e){", b"WSU_TRAVELERS.panorama(null);"),
        (b"this._onSvSuccessUpdate=function(e){", b"WSU_TRAVELERS.panorama(e.panoId);"),
        (b"_self._model.update();_self._saveCurrentYaw();",
         b"WSU_TRAVELERS.update(_self);"),
        (b"this._onControllerTouchUp=function(x,y){var model=_self._model;if(_self._xFlag==0){",
         b"if(WSU_TRAVELERS.touch(x,y)){_self._dispatchSoundEvent2(\"decide\");return;}"),
    ):
        insert_once(street_view, anchor, anchor + addition)
    pause_menu = app / "js/gm/views/PauseMenuViewModel.js"
    anchor = b"this._onShow=function(display){"
    insert_once(pause_menu, anchor, anchor + b'if(display==="gp")WSU_TRAVELERS.mountRecords(_self.getElement(display));')


def install_pause_menu_trace(app):
    user = app / "js/gm/models/UserModel.js"
    lookup_start = b'this.getMii=function(expression,width,height){'
    insert_once(user, lookup_start, lookup_start + b'if(!expressions){if(window.WSU_MENU_TRACE)WSU_MENU_TRACE("mii-skipped","gp");return;}')
    lookup = b'_self._activeAccount=nwf.act.NintendoAccountManager.getInstance().getActiveAccount()'
    insert_once(user, lookup, b'var accountManager=nwf.act&&nwf.act.NintendoAccountManager;if(!accountManager||typeof accountManager.getInstance!=="function"){if(window.WSU_MENU_TRACE)WSU_MENU_TRACE("account-api-unavailable","gp");return;}var manager=accountManager.getInstance();if(!manager||typeof manager.getActiveAccount!=="function"){if(window.WSU_MENU_TRACE)WSU_MENU_TRACE("active-account-unavailable","gp");return;}_self._activeAccount=manager.getActiveAccount()')
    anchor = b'UIUtil.createMiiIcon(_self._activeAccount.mii,'
    insert_once(user, anchor,
                b'if(!_self._activeAccount||!_self._activeAccount.mii||typeof _self._activeAccount.mii.createIcon!=="function"){'
                b'if(window.WSU_MENU_TRACE)WSU_MENU_TRACE("mii-unavailable","gp");return;}' + anchor)
    # Some Cemu profiles have no native Mii extension. The menu can
    # initialize without an avatar, while hardware still uses its Mii API.
    insert_once(user, b'gm.models.UserModel.MiiExpression={',
                b'var expressions=nwf.mii&&nwf.mii.MiiExpression;'
                b'if(!expressions&&window.WSU_MENU_TRACE)WSU_MENU_TRACE("mii-expressions-unavailable","gp");'
                b'gm.models.UserModel.MiiExpression=expressions?{')
    insert_once(user, b'PUZZLED:nwf.mii.MiiExpression.PUZZLED};',
                b'PUZZLED:expressions.PUZZLED}:{NORMAL:1};')
    menu = app / "js/gm/views/PauseMenuViewModel.js"
    init = b'this.init=function(){'
    insert_once(menu, init,
                b'this.init=function(){WSU_MENU_TRACE("init-enter","gp");'
                b'try{initPauseMenu();WSU_MENU_TRACE("init-done","gp");}'
                b'catch(error){WSU_MENU_TRACE("init-failed","gp",error);throw error;}};'
                b'var initPauseMenu=function(){')
    anchor = b'this._onShow=function(display){'
    insert_once(menu, anchor,
                b'this._onShow=function(display){WSU_MENU_TRACE("show-enter",display);'
                b'try{showPauseMenu(display);WSU_MENU_TRACE("show-done",display);}'
                b'catch(error){WSU_MENU_TRACE("show-failed",display,error);throw error;}};'
                b'var showPauseMenu=function(display){')
    manager = app / "js/gm/util/ViewManager.js"
    anchor = b'var url=el.dataset.view;'
    insert_once(manager, anchor, anchor +
                b'if(window.WSU_ORIGINAL.originalMenus===false&&el.dataset.laterView)'
                b'url=el.dataset.laterView;'
                b'if(display==="gp"&&el.id==="pause-menu-view"){'
                b'WSU_MENU_TRACE("load",display);}')
    anchor = b'ko.applyBindings(vm,el);'
    insert_once(manager, anchor,
                b'if(el.id==="pause-menu-view"){WSU_MENU_TRACE("bind-enter",display);'
                b'try{ko.applyBindings(vm,el);WSU_MENU_TRACE("bind-done",display);}'
                b'catch(error){WSU_MENU_TRACE("bind-failed",display,error);throw error;}}'
                b'else{ko.applyBindings(vm,el);}')
    view = app / "js/gm/views/ViewModelBase.js"
    anchor = b'this.onControllerDown=function(button){'
    insert_once(view, anchor, anchor +
                b'if(button===nwf.input.ControllerButton.Y&&window.WSU_MENU_TRACE)'
                b'WSU_MENU_TRACE("button-down",_self.className);')


def install_search_keyboard_trace(app):
    keyboard = app / "js/gm/util/SwkbdUtil.js"
    insert_once(keyboard,
                b'nwf.input.SoftwareKeyboard.invoke(_self._onInput,options)}catch(e){return false}',
                b'nwf.input.SoftwareKeyboard.invoke(_self._onInput,options)}catch(e){'
                b'_self._isShow=false;_self._callback=null;'
                b'if(window.WSU_TRACE)window.WSU_TRACE.event("search-keyboard-invoke-failed",[]);'
                b'return false}')
    anchor = b'this._onInput=function(e){var text=e.text;'
    insert_once(keyboard, anchor, anchor +
                b'if(window.WSU_TRACE)window.WSU_TRACE.event("search-keyboard-event",'
                b'[e.user_select,typeof text==="string"?text.length:-1]);')
    search = app / "js/gm/views/SearchViewModel.js"
    insert_once(search,
                b'if(_self._swkbdUtil.invoke(_self._onInput,options))_self._watchKeyboard();',
                b'if(!_self._swkbdUtil.invoke(_self._onInput,options)){'
                b'_self.visibleButton(true);return;}_self._watchKeyboard();')
    anchor = b'this._onInput=function(e){if(e.isDismiss)return;'
    insert_once(search, anchor, b'this._onInput=function(e){'
                b'if(window.WSU_TRACE)window.WSU_TRACE.event("search-field-event",'
                b'[e.user_select,typeof e.str==="string"?e.str.length:-1,e.isDismiss?1:0]);'
                b'if(e.isDismiss)return;')


def defer_miiverse_connection(app):
    path = app / "js/gm/data/Miiverse.js"
    # Register the original listeners and read parental controls at boot.
    # Only start the optional network service on a post or browse request.
    insert_once(path, b'miiverse.initialize(100);', b'')
    anchor = b'this.canDownload=function(callback,quietIfUnavailable){'
    insert_once(path, anchor, b"""
var communityStarted=false, communityDone=false, communityWaiters=[];
function finishCommunity(){
    communityDone=true;
    var pending=communityWaiters;
    communityWaiters=[];
    for(var i=0;i<pending.length;i++)pending[i]();
}
function waitForCommunity(retry, unavailable){
    if(communityDone)return false;
    var timer=setTimeout(function(){
        var index=communityWaiters.indexOf(ready);
        if(index<0)return;
        communityWaiters.splice(index,1);
        unavailable();
    },7500);
    function ready(){clearTimeout(timer);retry();}
    communityWaiters.push(ready);
    if(!communityStarted){
        communityStarted=true;
        try{_self._miiverse.initialize(100);}
        catch(error){finishCommunity();}
    }
    return true;
}
""" + anchor + b"""
if(waitForCommunity(function(){_self.canDownload(callback,quietIfUnavailable);},
    function(){if(callback)callback(false);}))return;
""")
    anchor = b'this.canUpload=function(callback,isEmphasis){'
    insert_once(path, anchor, anchor + b"""
if(waitForCommunity(function(){_self.canUpload(callback,isEmphasis);},
    function(){if(callback)callback(2);}))return;
""")
    for anchor in (b'Debug.log("!! Initialize failed..")',
                   b'Debug.log("> Community ID: "+_self._communityID)}',
                   b'Debug.log("Miiverse._onDownloadCommunityFailed",e);HomeButtonManager.getInstance().enable(HomeButtonManager.MIIVERSE_COMMUNITY)'):
        insert_once(path, anchor, anchor + b';finishCommunity()')


def install_miiverse_loading_timeout(app):
    miiverse = app / "js/gm/data/Miiverse.js"
    anchor = b'this.canDownload=function(callback){var dialog=DialogHandler.getInstance();'
    insert_once(miiverse, anchor,
                b'this.canDownload=function(callback,quietIfUnavailable){'
                b'if(quietIfUnavailable&&_self._isInitializedSuccess!==true){callback(false);return;}'
                b'var dialog=DialogHandler.getInstance();')

    view = app / "js/gm/views/ViewModelBase.js"
    anchor = (b'dialog.showEmptyDialog();Miiverse.getInstance().canDownload(function(canDownload){'
              b'Debug.log(">> canDownload: "+canDownload);dialog.hideEmptyDialog();'
              b'if(canDownload===true){_self.requestReplaceView("#miiverse-view",null)}})')
    replacement = (
        b'if(window.WSU_MENU_TRACE)WSU_MENU_TRACE("miiverse-open","gp");'
        b'var pending=true;'
        b'var timeout=setTimeout(function(){finish(false,"miiverse-timeout");},8000);'
        b'function finish(canDownload,stage,error){if(!pending)return;pending=false;'
        b'clearTimeout(timeout);'
        b'if(window.WSU_MENU_TRACE)WSU_MENU_TRACE(stage||(canDownload?"miiverse-ready":"miiverse-unavailable"),"gp",error);'
        b'if(canDownload===true)_self.requestReplaceView("#miiverse-view",null);}'
        b'try{Miiverse.getInstance().canDownload(function(canDownload){finish(canDownload);},true);}'
        b'catch(error){finish(false,"miiverse-failed",error)}'
    )
    insert_once(view, anchor, replacement)


def install_later_view(app, view, content):
    suffix = "-later.html"
    later_name = view.removesuffix(".html") + suffix
    (app / "views" / later_name).write_text(content, encoding="utf-8")
    index = app / ("index-gp.html" if view.endswith("-gp.html") else "index.html")
    anchor = f'data-view="views/{view}"'.encode()
    insert_once(index, anchor, anchor + f' data-later-view="views/{later_name}"'.encode())


def install_discovery_sounds(app):
    handler = app / "js/gm/util/SoundHandler.js"
    hook = b'case"mirror-to-sv":'
    insert_once(handler, hook,
                b'case"treasure-announce":_self._soundPlayer.playSound("SE_TREASURE_ANNOUNCE",1,2);break;'
                b'case"treasure-get":_self._soundPlayer.playSound("STRM_JGL_TREASURE_GET",1,2);break;'
                b'case"warp-get":_self._soundPlayer.playSound("SE_WARP",1,2);break;' + hook)


def install_records_view(app, regional_app):
    install_discovery_sounds(app)
    shutil.copytree(regional_app / "img/nazomenu", app / "img/nazomenu", dirs_exist_ok=True)
    shutil.copyfile(regional_app / "img/title/drc_btn_title_05.png", app / "img/title/drc_btn_title_05.png")
    sprites = app / "img/sprite/chara"
    sprites.mkdir(parents=True, exist_ok=True)
    icons = {}
    for icon in sorted((regional_app / "img/sprite/chara").glob("[0-9][0-9]_*.png")):
        shutil.copyfile(icon, sprites / icon.name)
        icons[int(icon.name[:2])] = "img/sprite/chara/" + icon.name
    catalog_path = app / "resource/records.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    stamp_dir = Path("img/sprite/stamp")
    (app / stamp_dir).mkdir(parents=True, exist_ok=True)
    stamps = {}
    for stamp in (regional_app / stamp_dir).glob("[0-9][0-9]_*_stamp.png"):
        shutil.copyfile(stamp, app / stamp_dir / stamp.name)
        stamps[int(stamp.name[:2])] = (stamp_dir / stamp.name).as_posix()
    for record in catalog["records"]:
        character = int(record.get("chrdata") or 0)
        record["icon"] = icons.get(character, "")
        record["stamp"] = stamps.get(character, "")
    hints = app / "img/sprite/hint"
    shutil.copytree(regional_app / "img/sprite/hint", hints, dirs_exist_ok=True)
    hint_icons = {int(icon.name[:2]): "img/sprite/hint/" + icon.name
                  for icon in hints.glob("[0-9][0-9]_*.png")}
    for fragment in catalog["fragments"]:
        fragment["icon"] = hint_icons.get(int(fragment.get("chrdata") or 0), "")
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False), encoding="utf-8")
    (app / "records-catalog.js").write_text(
        "window.WSU_RECORDS_CATALOG = " + json.dumps(catalog) + ";\n", encoding="utf-8")
    shutil.copyfile(ROOT / "payload/records.js", app / "records.js")
    shutil.copyfile(ROOT / "payload/RecordsViewModel.js", app / "js/gm/views/RecordsViewModel.js")
    source = (regional_app / "views/play/play-menu-gp.html").read_text(encoding="utf-8")
    messages = json.loads((app / "resource/data.json").read_text(encoding="utf-8"))["hexagon_message"]
    for key in ("300", "400", "712", "713"):
        label = html.escape(messages[key]["US_English"]["text"])
        source = re.sub(rf'<span class="message" data-msg-id="hexagon_message\.{key}">.*?</span>',
                        lambda _: f'<span class="message" data-bind="text: $root.labels()[&quot;{key}&quot;] || $element.getAttribute(&quot;data-fallback&quot;)" data-fallback="{label}">{label}</span>',
                        source, flags=re.S)
    source = source.replace(
        '<img data-bind="attr: {src: hintMapUrl}" />',
        '<div data-bind="recordsClueMap: hintMapPoint" style="width:220px;height:140px"></div>',
    )
    source = source.replace('<div id="play-menu-mii">', '<div id="play-menu-mii" data-bind="visible: miiIcon">', 1)
    (app / "views/play-menu-gp.html").write_text(source, encoding="utf-8")
    prompt_art = Path("img/sv/play")
    (app / prompt_art).mkdir(parents=True, exist_ok=True)
    for name in ("drc_img_svnazo_1a.png", "drc_img_svnazo_1b.png", "drc_bg_svnazo_1.png",
                 "drc_bg_svnazo_2a.png", "drc_bg_svnazo_2b.png", "drc_bg_svnazo_3.png"):
        shutil.copyfile(regional_app / prompt_art / name, app / prompt_art / name)
    shutil.copyfile(ROOT / "payload/traveler-prompt.css", app / "traveler-prompt.css")
    for page in ("index-gp.html", "index.html"):
        insert_once(app / page, b"</head>",
                    b'<link rel="stylesheet" href="traveler-prompt.css"></head>')
    tv = (regional_app / "views/play/play-menu-tv.html").read_text(encoding="utf-8")
    tv = tv.replace('<div data-bind="append: bg"></div>',
                    '<div id="play-menu-map" style="position:absolute;width:1280px;height:720px"></div>')
    (app / "views/play-menu-tv.html").write_text(tv, encoding="utf-8")
    index = app / "index-gp.html"
    anchor = b"</body>"
    insert_once(index, anchor, b'<div id="play-menu-view" class="view unloaded" '
                b'data-view-model="gm/views/RecordsViewModel" data-view="views/play-menu-gp.html" '
                b'data-bind="visible: $root.views.gp.visible"></div>' + anchor)
    insert_once(app / "index.html", anchor, b'<div id="play-menu-view" class="view unloaded" '
                b'data-view-model="gm/views/RecordsViewModel" data-view="views/play-menu-tv.html" '
                b'data-bind="visible: $root.views.tv.visible"></div>' + anchor)
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="records-catalog.js"></script>'
                b'<script src="records.js"></script>' + anchor)
    anchor = b'case"SettingViewModel":vm.init();break;'
    insert_once(app / "js/gm/Main.js", anchor, b'case"RecordsViewModel":' + anchor)
    street_view = app / "js/gm/views/SvViewModel.js"
    for anchor, addition in (
        (b"this._initSpriteManager=function(renderer){",
         b'if(window.WSU_ORIGINAL.originalMenus===false&&window.WSU_RECORDS_CATALOG)'
         b'WSU_RECORDS.prepare(window.WSU_RECORDS_CATALOG,SaveData.getInstance());'),
        (b"this._onSvSuccessBeforeUpdate=function(e){", b"WSU_RECORDS.panorama(null);"),
        (b"this._onSvSuccessUpdate=function(e){", b"WSU_RECORDS.panorama(e.panoId);"),
        (b"this._onSvSuccessRefresh=function(e){", b"WSU_RECORDS.panorama(e.panoId);"),
        (b"_self._model.update();_self._saveCurrentYaw();", b"WSU_RECORDS.update(_self);"),
        (b"this._onControllerTouchUp=function(x,y){var model=_self._model;if(_self._xFlag==0){",
         b'if(WSU_RECORDS.touch(x,y,SaveData.getInstance(),_self))return;'),
    ):
        insert_once(street_view, anchor, anchor + addition)


def install_slideshow_startup(app):
    # Both displays must finish the same transition before HOME is released.
    base = app / "js/gm/views/ViewModelBase.js"
    anchor = b'this._goToSv3=function(transition){'
    insert_once(base, anchor, anchor + b"""
if(window.WSU_SLIDESHOW && WSU_SLIDESHOW.active()){
    _self._dispatchChangeEvent([
        {cmd:"replace",id:"#sv-view",display:"gp"},
        {cmd:"replace",id:"#sv-view",display:"tv"}
    ],transition);
    return;
}
""")


def install_slideshow(app, regional_app, title_id):
    views = app / "views"
    originals = regional_app / "views"
    # Retain the recovered v144 button markup and clock on the v96 renderer.
    source = (originals / "slide-show-gp.html").read_text(encoding="utf-8")
    go = re.search(r'<div id="slide-show-jump-button".*?wrapper"></div>\s*</div>', source, re.S)
    back = re.search(r'<img id="slide-show-back-button"[^>]+/>', source)
    if not go or not back:
        raise ValueError("Could not recover the original slideshow controls.")
    japanese = REGIONS[title_id] == "Japan"
    title = "スライドショー" if japanese else "Slideshow"
    enter = "ここに行く" if japanese else "Go here"
    controls = re.sub(r'data-bind="[^"]+"',
                      "data-bind=\"sound: 'decide', clickEx: {click: enterSlideshow}\"",
                      go.group(), count=1)
    if title_id == STOCK_TITLE_ID:
        controls = re.sub(r'<span class="message".*?</span>', f"<span>{enter}</span>", controls)
    controls += re.sub(r'data-bind="[^"]+"',
                       "data-bind=\"sound: 'cancel', clickEx: {click: leaveSlideshow}\"",
                       back.group().replace("anim-button dn", "anim-button"), count=1)
    slide_place = ('<p class="sv-place ellipsis wsu-slideshow-place">'
                   '<span class="sv-place-country"></span><span class="sv-place-region"></span></p>')
    for display in ("gp", "tv"):
        original = (originals / f"slide-show-{display}.html").read_text(encoding="utf-8")
        clock = re.search(r'<div id="slide-show-now-time".*?</div>', original, re.S)
        if not clock:
            raise ValueError("Could not recover the original slideshow clock.")
        markup = '<div id="slide-show-now-time" class="wsu-slideshow-clock"></div>'
        if display == "gp":
            markup += controls
        else:
            markup += slide_place
        with (views / f"sv-{display}.html").open("a", encoding="utf-8") as view:
            view.write(f'\n<div class="wsu-slideshow-controls">{markup}</div>\n')
    with (views / "map-tv.html").open("a", encoding="utf-8") as view:
        view.write('\n<div class="wsu-slideshow-controls"><div class="wsu-slideshow-clock"></div>'
                   + slide_place + '</div>\n')
    calibration = views / "calibration-drc-gp.html"
    stock_calibration = calibration.read_text(encoding="utf-8")
    original_title = (originals / "title-gp.html").read_text(encoding="utf-8")
    modes = (("wbc", "02", "Wii Balance Board", "startBalanceBoard"),
             ("drc", "01", "Wii U GamePad", "startGamePad"),
             ("slide-show", "06", title, "startSlideshow"))
    mode_markup = []
    for mode, art, label, action in modes:
        if f'id="title-mode-{mode}"' not in original_title:
            raise ValueError("Could not recover the original title mode order.")
        original_mode = re.search(rf'<div id="title-mode-{mode}".*?(?=\n\t\t</div>)',
                                  original_title, re.S).group() + "\n\t\t</div>"
        original_mode = re.sub(r'data-bind="[^"]*"', '', original_mode)
        if title_id != STOCK_TITLE_ID:
            original_mode = original_mode.replace('class="title-mode-item"',
                f'class="title-mode-item" data-bind="click: function(){{selectTitleMode({len(mode_markup)});}}"')
            mode_markup.append(original_mode)
            continue
        original_mode = re.sub(r'data-msg-id="[^"]*"', '', original_mode)
        original_mode = original_mode.replace('class="title-mode-item"',
            f'class="title-mode-item" data-bind="click: function(){{selectTitleMode({len(mode_markup)});}}"')
        original_mode = re.sub(r'(<div class="title-mode-title message"[^>]*>).*?</div>',
                               rf'\g<1>{label}</div>', original_mode, flags=re.S)
        caption = (("体を動かして歩く", "GamePadで見わたす", "世界の景色をのんびり眺める") if japanese else
                   ("Walk with the Wii Balance Board", "Look around with the Wii U GamePad", "Slideshow"))[len(mode_markup)]
        original_mode = re.sub(r'(<div class="title-mode-caption[^>]*>).*?</div>',
                               rf'\g<1>{caption}</div>', original_mode, flags=re.S)
        original_mode = original_mode.replace(' message', '')
        mode_markup.append(original_mode)
    anchor = b'<img class="calibration-image-main" src="./img/init/drc_img_topmenu_1.png" />'
    insert_once(calibration, anchor, ('<div id="title-mode-container"><div id="title-mode-list">' +
                "".join(mode_markup) + '</div></div>').encode())
    source = calibration.read_text(encoding="utf-8")
    source = re.sub(r'<div class="calibration-message-frame">.*?</div>', '', source, flags=re.S)
    recovered_file = app / "resource/data.json"
    if recovered_file.is_file():
        recovered_messages = json.loads(recovered_file.read_text(encoding="utf-8"))["hexagon_message"]
        footer = re.search(r'<div id="title-footer".*?</div>', original_title, re.S).group()
        footer_label = html.escape(recovered_messages["31"]["US_English"]["text"])
        if title_id == STOCK_TITLE_ID:
            footer = re.sub(r'<span[^>]*>.*?</span>', lambda _: f"<span>{footer_label}</span>", footer)
        source = re.sub(r'(?=<img id="button-init-menu-config")', lambda _: footer + "\n",
                        source, count=1)
        if (app / "views/play-menu-gp.html").is_file():
            records = re.search(r'<div id="title-play-button".*?\n</div>', original_title, re.S).group()
            records = records.replace('click: onClickPlayButton, css: {\'title-play-notice\': hasNotice}',
                                      "click: openTitleRecords")
            records = re.sub(
                r'<span[^>]*>.*?</span>',
                '<span class="message" data-msg-id="hexagon_message.700">Records</span>',
                records,
            )
            source = re.sub(r'(?=<img id="button-init-menu-config")', lambda _: records + "\n",
                            source, count=1)
        mode_labels = (("wbc", "37", "38"), ("drc", "11", "12"), ("slide-show", "40", "41"))
        # Other regions keep the original message bindings for console language changes.
        for mode, title_id_, caption_id in (mode_labels if title_id == STOCK_TITLE_ID else ()):
            for css_class, message_id in (("title-mode-title", title_id_),
                                          ("title-mode-caption", caption_id)):
                label = html.escape(recovered_messages[message_id]["US_English"]["text"])
                source = re.sub(
                    rf'(<div id="title-mode-{mode}"[^>]*>.*?<div class="{css_class}[^"]*"[^>]*>)[^<]*',
                    lambda match: match[1] + label, source, count=1, flags=re.S,
                )
    for id_, action in (("config", "clickEx: {click: contents.CalibrationDrcGpConfigButton}"),
                        ("help", "show: {id: '#help-menu-view', display: 'gp'}")):
        button = re.search(rf'<div id="title-{id_}-button".*?(?=\n</div>)', original_title, re.S).group() + '\n</div>'
        button = re.sub(r'data-bind="[^"]*"', f'data-bind="{action}"', button, count=1)
        source = re.sub(rf'<img id="button-init-menu-{id_}"[^>]+/>', lambda _: button, source)
    calibration.write_text(stock_calibration, encoding="utf-8")
    install_later_view(app, calibration.name, source)
    tv_title = (originals / "title-tv.html").read_text(encoding="utf-8")
    install_later_view(app, "calibration-drc-tv.html", '<div class="wsu-retail-title-tv">' + tv_title + '</div>')
    if recovered_file.is_file() or title_id == STOCK_TITLE_ID:
        later_settings = (originals / "setting-gp.html").read_text(encoding="utf-8")
        later_settings = later_settings.replace("id: '#title-view', button: 'B'",
                                                "id: '#calibration-drc-view', button: 'B'", 1)
        install_later_view(app, "setting-gp.html", later_settings)

    view = app / "js/gm/views/SvViewModel.js"
    insert_once(view, b"JUMPING:1024};", b"JUMPING:1024,SLIDESHOW:2048};")
    for anchor, addition in (
        ('this._onHide=function(display){', 'WSU_SLIDESHOW.hidden(_self,display);'),
        ('this._onSvSuccessUpdate=function(e){', 'WSU_SLIDESHOW.displayed(_self);'),
        ('if (e.variation === SvModel.SUCCESS_NAME.QUALITY) return;',
         'if(WSU_SLIDESHOW.failed(_self))return;'),
        ('this._onControllerTouchUp=function(x,y){', 'if(WSU_SLIDESHOW.active())return;'),
        ('this._onControllerStick=function(left,right){', 'if(WSU_SLIDESHOW.active())return;'),
        ('this.onControllerGyro=function(yaw,pitch,roll){', 'if(WSU_SLIDESHOW.active())return;'),
        ('this._showFirstGuide=function(){', 'if(WSU_SLIDESHOW.active())return;'),
    ):
        insert_once(view, anchor.encode(), (anchor + addition).encode())
    anchor = b'else{_self._showFirstGuide()}};this._onHide=function(display){'
    insert_once(view, anchor, b'else{_self._showFirstGuide()}WSU_SLIDESHOW.show(_self,display);};'
                b'this._onHide=function(display){')
    anchor = b'this._onControllerDown=function(button){'
    # This check runs before Nintendo’s button bindings can open other screens.
    insert_once(view, anchor,
                b'var normalControllerDown=_self.onControllerDown;'
                b'this.enterSlideshow=function(){WSU_SLIDESHOW.enter(_self);};'
                b'this.leaveSlideshow=function(){WSU_SLIDESHOW.back(_self);};'
                b'this.onControllerDown=function(button){if(!WSU_SLIDESHOW.active())'
                b'return normalControllerDown(button);'
                b'if(button===ControllerButton.GAMEPAD_A)_self.enterSlideshow();'
                b'if(button===ControllerButton.GAMEPAD_B)_self.leaveSlideshow();'
                b'if(button===ControllerButton.GAMEPAD_X)_self.toggleDisplay();};' + anchor)
    menu = app / "js/gm/views/CalibrationDrcViewModel.js"
    anchor = b'this.init=function(){'
    insert_once(menu, anchor, b'this.startGamePad=function(){_self._onControllerDown(ControllerButton.GAMEPAD_A);};'
                b'this.startBalanceBoard=function(){_self._onControllerDown(ControllerButton.GAMEPAD_X);};'
                b'this.startSlideshow=function(){if(leaving)return;'
                b'leaving=true;cancelAutoEnter();_self._dispatchStopBgmEvent(200);'
                b'CacheData.getInstance().saveJSON(Config.SaveData.Key.SV_TRAINING,{enable:false});'
                b'WSU_SLIDESHOW.begin(_self);};' + anchor)
    insert_once(menu, b'this.init=function(){',
                b'this.originalMenus=window.WSU_ORIGINAL.originalMenus;'
                b'this.openTitleRecords=function(){var root=_self.getElement("gp");'
                b'if(!root)return;root.setAttribute("data-wsu-records-origin","title");'
                b'_self.requestShowView(null,null,"#play-menu-view",null);};'
                b'var titleMode=1;this.selectTitleMode=function(index){'
                b'if(leaving||_self.originalMenus)return;cancelAutoEnter();'
                b'if(index===titleMode){[ _self.startBalanceBoard,_self.startGamePad,_self.startSlideshow ][index]();return;}'
                b'titleMode=index;_self.updateTitleMode();};'
                b'this.updateTitleMode=function(){var root=_self.getElement("gp");if(!root)return;'
                b'var list=root.querySelector("#title-mode-list");if(list)list.style.left=(266-titleMode*322)+"px";'
                b'var recordsButton=root.querySelector("#title-play-button");'
                b'if(recordsButton&&window.WSU_RECORDS){var notice=WSU_RECORDS.unread(SaveData.getInstance());'
                b'recordsButton.classList[notice?"add":"remove"]("title-play-notice");}'
                b'var modes=root.querySelectorAll(".title-mode-item");for(var i=0;i<modes.length;i++)'
                b'modes[i].classList[i===titleMode?"add":"remove"]("title-mode-selected");};'
                b'var showTitle=_self._onShow;this._onShow=function(display){showTitle(display);'
                b'if(display==="gp"&&!_self.originalMenus)_self.updateTitleMode();};'
                b'var titleDown=_self.onControllerDown;this.onControllerDown=function(button){'
                b'if(_self.originalMenus)return titleDown(button);'
                b'if(button===ControllerButton.GAMEPAD_LEFT){titleMode=Math.max(0,titleMode-1);_self.updateTitleMode();return;}'
                b'if(button===ControllerButton.GAMEPAD_RIGHT){titleMode=Math.min(2,titleMode+1);_self.updateTitleMode();return;}'
                b'if(button===ControllerButton.GAMEPAD_A&&titleMode!==1){'
                b'[_self.startBalanceBoard,_self.startGamePad,_self.startSlideshow][titleMode]();return;}'
                b'return titleDown(button);};this.init=function(){')
    install_slideshow_startup(app)
    shutil.copyfile(ROOT / "payload/slideshow.js", app / "slideshow.js")
    renderer = app / "js/gm/io/Renderer.js"
    anchor = b'yaw=lookAt.yaw;pitch=lookAt.pitch;roll=lookAt.roll;'
    # The recovered slideshow passes +0.025 through setLookAt, which negates pitch.
    insert_once(renderer, anchor, anchor +
                b'if(WSU_SLIDESHOW.active()){var slideYaw=WSU_SLIDESHOW.cameraYaw();'
                b'if(slideYaw!==null){yaw=slideYaw;pitch=-0.025;roll=0;}}')
    gamepad_render = b'_self._render(_self._gamePadCanvas,yaw,pitch,roll,_self._fov,arrowAlpha,roadAlpha)'
    insert_once(renderer, gamepad_render, gamepad_render.replace(
        b',arrowAlpha,roadAlpha)', b',arrowAlpha,WSU_SLIDESHOW.active()?0:roadAlpha)'))
    pause_menu = app / "js/gm/views/PauseMenuViewModel.js"
    toggle_guide = b'this.trigSvAreaType=function(){'
    insert_once(pause_menu, toggle_guide,
                toggle_guide + b'if(WSU_SLIDESHOW.active())return;')
    config_menu = app / "views/config-menu-gp.html"
    if config_menu.is_file():
        insert_once(config_menu, b'data-msg-id="hexagon_message.63"><!--ON--></span>',
                    b'data-msg-id="hexagon_message.63"><!--ON--></span>'
                    b'<span class="wsu-slideshow-guide-off message" '
                    b'data-msg-id="hexagon_message.80">OFF</span>')
    shutil.copyfile(ROOT / "payload/slideshow.css", app / "slideshow.css")
    catalog = app / "js/gm/resource/Recommend-recovered.json"
    if not catalog.is_file():
        catalog = catalog.with_name("Recommend.json")
    spots = json.loads(catalog.read_text(encoding="utf-8"))["spot"]
    spots = [spot for spot in spots if spot.get("panoidsv") and not spot["ID"].startswith("WSU_PUZZLE_")]
    (app / "slideshow-spots.js").write_text(
        "window.WSU_SLIDESHOW_SPOTS = " + json.dumps(spots, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    stylesheet = b'<link rel="stylesheet" href="slideshow.css">'
    insert_once(app / "index-gp.html", b"</head>", stylesheet + b"</head>")
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor,
                stylesheet +
                b'<script src="slideshow-spots.js"></script>'
                b'<script src="slideshow.js"></script>' + anchor)


def install_progressive_detail(app):
    gm = app / 'js/gm'
    def change(file, old, new):
        insert_once(gm / file, old.encode(), new.encode())

    change('models/SvModel.js','window.WSU_ORIGINAL.refiningPanorama=shown.panoId;', '''
window.WSU_ORIGINAL.refiningPanorama=shown.panoId;
window.WSU_ORIGINAL.detailYaw=_self._renderer.getCameraYaw();
''')
    change('data/TileListLoader.js','var startTileX=0;for(var x=0;x<widthInTiles;x++){for(var y=0;y<heightInTiles;y++){var tile=_self._tileLoader.loadByPanoId(tileList.panoId,tileList.zoomLevel,x,y,tileList);tileList.tiles.push(tile)}', '''
var state=window.WSU_ORIGINAL||{}, order=[], focus=tileList.zoomLevel>=1&&tileList.zoomLevel<=5&&tileList.panoId===state.refiningPanorama&&isFinite(state.detailYaw)&&data.Projection&&isFinite(data.Projection.pano_yaw_deg);
var center=focus?_self._getStartTileX(+data.Projection.pano_yaw_deg,state.detailYaw,widthInTiles):0;
for(var x=0;x<widthInTiles;x++)for(var y=0;y<heightInTiles;y++){
 var dx=Math.abs(x-center)%widthInTiles;
 order.push({x:x,y:y,score:Math.min(dx,widthInTiles-dx)+2*Math.abs(y-(heightInTiles-1)/2)});
}
if(focus)order.sort(function(a,b){return a.score-b.score||a.x-b.x||a.y-b.y;});
for(var k=0;k<order.length;k++){var pos=order[k];
tileList.tiles[pos.x*heightInTiles+pos.y]=_self._tileLoader.loadByPanoId(tileList.panoId,tileList.zoomLevel,pos.x,pos.y,tileList);
''')
    change('io/Renderer.js','tile.isCached=true;_self._dispatchDecompressedEvent', '''tile.isCached=true;
if(_self.progressiveTile&&tile.tag!=="prewarm")_self.progressiveTile(tile);
_self._dispatchDecompressedEvent''')
    change('models/SvModel.js','var pending=earlyDetail;', '''var pending=earlyDetail;
if(pending.progressiveActive){
    _self._renderer.enableSphere(pending.zoomLevel,false);
    pending.progressiveActive=false;
}''')
    change('models/SvModel.js','earlyDetail=list;', '''earlyDetail=list;
list.progressiveActive=false;
_self._renderer.progressiveTile=function(tile){
    var base=_self._displayedTileList, state=window.WSU_ORIGINAL;
    if(list!==earlyDetail||tile.parent!==list||list.zoomLevel<1||list.zoomLevel>5||!base||
       base.zoomLevel>=list.zoomLevel||base.parent!==list.parent||base.panoId!==list.panoId||
       _self._currentPanoId!==list.panoId||_self._processingPanoId!==list.panoId||
       state.refiningPanorama!==list.panoId||state.walkingDestination||
       !tile.isCached||!tile.image||list.tiles.indexOf(tile)<0)return;
    _self._renderer.setTile(tile);
    if(!list.progressiveActive){
        list.progressiveActive=true;
        _self._renderer.enableSphere(list.zoomLevel,true);
        _self.traceBalancePanorama("partial-ready",list.panoId,[list.zoomLevel,tile.x,tile.y,Date.now()]);
    }
};''')
    change('models/SvModel.js','earlyDetail=null;\n    _self._renderer.releaseTileList(pending);',
           'earlyDetail=null;_self._renderer.progressiveTile=null;\n    _self._renderer.releaseTileList(pending);')
    change('models/SvModel.js','if(e.tileList===earlyDetail)earlyDetail=null;',
           'if(e.tileList===earlyDetail){earlyDetail=null;_self._renderer.progressiveTile=null;}')
    install_walk_hold(model=gm/'models/SvModel.js')


def install_walk_hold(model):
    insert_once(model, b'var earlyDetail=null;', b'''var earlyDetail=null;var walkingDetail=null;
function holdWalkDetail(){
    var shown=_self._displayedTileList;
    if(!earlyDetail||!earlyDetail.progressiveActive||!shown||
       shown.parent!==earlyDetail.parent||shown.panoId!==earlyDetail.panoId){
        discardEarlyDetail();return;
    }
    if(walkingDetail&&walkingDetail!==earlyDetail)retireWalkDetail();
    walkingDetail=earlyDetail;
    earlyDetail=null;
    _self._renderer.progressiveTile=null;
    _self.traceBalancePanorama("detail-held",walkingDetail.panoId,[Date.now()]);
}
function retireWalkDetail(){
    var old=walkingDetail;
    if(!old)return;
    walkingDetail=null;
    old.progressiveActive=false;
    _self._renderer.releaseTileList(old);
    _self.traceBalancePanorama("detail-retired",old.panoId,[Date.now()]);
}''')
    anchor = b'discardEarlyDetail();\nwindow.WSU_ORIGINAL.refiningPanorama=null;\nwindow.WSU_ORIGINAL.walkingDestination='
    insert_once(model, anchor, b'''if(tag===moveType.ARROW||tag===moveType.ARROW1||tag===moveType.ARROW2)
    holdWalkDetail();
else discardEarlyDetail();
window.WSU_ORIGINAL.refiningPanorama=null;
window.WSU_ORIGINAL.walkingDestination=''')
    # The renderer retains the old sphere during the pan. Release only after
    # it stops drawing, and never release a list claimed by a retry.
    insert_once(model, b'earlyDetail=list;', b'''if(walkingDetail===list)walkingDetail=null;
        earlyDetail=list;''')
    anchor = b'_self._setPanoramaParameter(data,length,sphere,tileList.zoomLevel);'
    insert_once(model, anchor, anchor + b'''
if(walkingDetail){
    (function(old){
        if(old===tileList){walkingDetail=null;return;}
        setTimeout(function(){
            if(walkingDetail===old)retireWalkDetail();
        },600+2*Config.StreetView.TRANSITION_TIMER);
    })(walkingDetail);
}''')
    insert_once(model,b'this.clearAllCache=function(){',b'this.clearAllCache=function(){retireWalkDetail();')


def install_panorama_detail_settings(app):
    renderer = app / "js/gm/io/Renderer.js"
    for arguments in (b'yaw,0.05,0,_self._fov,0', b'yaw,pitch,0,_self._fov,arrowAlpha'):
        anchor = b'_self._render(_self._tvCanvas,' + arguments + b',roadAlpha)'
        insert_once(renderer, anchor, b'_self._render(_self._tvCanvas,' + arguments +
                    b',window.WSU_ORIGINAL.tvStreetViewCoverage&&!WSU_SLIDESHOW.active()?roadAlpha:0)')

    anchor = b'if(added==false){return false}tile.tag=tag;'
    insert_once(renderer, anchor,
                b'if(added==false){return false}tile._wsuDecodeQueued=true;tile.tag=tag;')
    anchor = b'list.remove(key);\ntraceTile("cache-update-in", tile);'
    insert_once(renderer, anchor,
                b'list.remove(key);tile._wsuDecodeQueued=false;\ntraceTile("cache-update-in", tile);')
    anchor = b'_self._decompressList.remove(_self._getTileUniqueID(tile));var plugin='
    insert_once(renderer, anchor, b'tile._wsuDecodeQueued=false;' + anchor)

    precache = app / "js/gm/util/SvPrecache.js"
    insert_once(precache, b'this.loadSphere=function(data){',
                b'this.loadSphere=function(data,zoomLevel){')
    insert_once(precache, b'_self._sphereLoader.load(sphere, Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL)',
                b'_self._sphereLoader.load(sphere,typeof zoomLevel==="number"?zoomLevel:Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL)')

    model = app / "js/gm/models/SvModel.js"
    anchor = b'this._onProgressPrecache=function(e){}'
    insert_once(model, anchor, b'''var earlyDetail=null;
function discardEarlyDetail(){
    if(!earlyDetail)return;
    var pending=earlyDetail;
    earlyDetail=null;
    _self._renderer.releaseTileList(pending);
}
this._onProgressPrecache=function(e){
    var list=e.tileList;
    if(list.zoomLevel<1||list.zoomLevel>5||list.panoId!==window.WSU_ORIGINAL.refiningPanorama||
            list.panoId!==_self._processingPanoId)return;
    if(earlyDetail!==list){
        discardEarlyDetail();
        earlyDetail=list;
        _self._renderer.releaseTileList(list);
    }
    _self._renderer.addImageToCache(e.tile);
};''')
    anchor = b'if(tileList.panoId==_self._processingPanoId){if(_self._isTileListCachedInNative(tileList))'
    insert_once(model, anchor, b'''if(tileList===earlyDetail){
    if(tileList.cachedCount===tileList.tileCount){
        _self._onDecompressedTileList({tileList:tileList});
        return;
    }
    // If native enqueue refused any early tile, use the ordinary batch path.
    if(tileList.tiles.every(function(tile){return tile.isCached||tile._wsuDecodeQueued;}))return;
    discardEarlyDetail();
}
''' + anchor)
    anchor = b'if(e.tag==="prewarm")return;'
    insert_once(model, anchor, b'''if(e.tag==="prewarm"||!e.tileList.isLoaded)return;
if(e.tileList===earlyDetail)earlyDetail=null;
''')
    insert_once(model, b'this.cachePanorama=function(panoId,latLng,radius,tag,level){', b'''var slideWarm=null, slideArrival=null;
this.stopSlideshowPrefetch=function(destination){
    slideArrival=null;
    if(!slideWarm)return;
    var warm=slideWarm;
    slideWarm=null;
    clearTimeout(warm.timer);
    var sphere=warm.id&&_self._svPrecache.getSphere(warm.id);
    var base=sphere&&sphere.tileLists[warm.base];
    if(destination===warm.spot&&base&&base.isLoaded)
        slideArrival=warm.data;
    if(warm.decodeList&&(!slideArrival||!_self._isTileListCachedInNative(warm.decodeList)))
        _self._renderer.releaseTileList(warm.decodeList);
    if(sphere&&sphere.isLoading&&warm.id!==_self._processingPanoId)
        _self._svPrecache.cancel(sphere);
};
this.prefetchSlideshowPanorama=function(spot){
    var shown=_self._displayedTileList;
    if(!shown||shown.panoId!==_self._processingPanoId||shown.parent.isLoading||
            shown.zoomLevel<Math.min(refinementCeiling,
                supportedDetail(shown.parent.data,window.WSU_ORIGINAL.sharpenPanoramaDetail)))return false;
    if(slideWarm)return true;
    var warm=slideWarm={spot:spot};
    var query="?panoid="+encodeURIComponent(spot.panoidsv)+"&ll="+
        encodeURIComponent(spot.latsv+","+spot.lngsv)+"&radius=20";
    window.WSU_ORIGINAL.meta(query,function(data){
        if(slideWarm!==warm||!data||!_self._checkMetaFormat(data)||
                data.Location.panoId===_self._processingPanoId||
                shown!==_self._displayedTileList||shown.parent.isLoading)return;
        var id=warm.id=data.Location.panoId;
        warm.data=data;
        var base=warm.base=arrivalDetailForSlideshow(data);
        var detail=Math.min(3,supportedDetail(data,window.WSU_ORIGINAL.sharpenPanoramaDetail));
        _self._downloadPanoramaDataByJSON(data,base,false,true);
        // Downloads and native decode share the slide dwell, but slow
        // transfers must not consume the decode budget.
        var downloadDeadline=Date.now()+20000, decodeDeadline=0, decodeIndex=0;
        function prepareTiles(){
            if(slideWarm!==warm||shown!==_self._displayedTileList||shown.parent.isLoading)return;
            var sphere=_self._svPrecache.getSphere(id);
            var arrival=sphere&&sphere.tileLists[base];
            var target=sphere&&sphere.tileLists[Math.max(base,detail)];
            if(arrival&&arrival.isLoaded&&detail>base&&!target)
                _self._svPrecache.loadMoreTileList(sphere,detail);
            if(!decodeDeadline&&target&&target.isLoaded)decodeDeadline=Date.now()+10000;
            if(Date.now()>=(decodeDeadline||downloadDeadline))return;
            if(target&&target.isLoaded){
                // Keep space for foreground tiles and avoid decoding alongside them.
                if(shown.zoomLevel>3||!target.tileCount||target.tileCount>32||
                        target.cachedCount===target.tileCount)return;
                var renderer=_self._renderer;
                if(!renderer.hasPendingTileDecode()&&decodeIndex<target.tileCount){
                    if(!warm.decodeList){
                        renderer.releaseTileList(target);
                        warm.decodeList=target;
                    }
                    var tile=target.tiles[decodeIndex];
                    renderer.addImageToCache(tile,"prewarm");
                    if(tile._wsuDecodeQueued||tile.isCached)decodeIndex++;
                }
            }
            warm.timer=setTimeout(prepareTiles,125);
        }
        warm.timer=setTimeout(prepareTiles,125);
    });
    return true;
};
function arrivalDetailForSlideshow(data){
    if(offlinePanorama(data))return Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL;
    var initial=window.WSU_ORIGINAL.initialPanoramaDetail;
    return supportedDetail(data,initial===2?1:initial);
}
this.cachePanorama=function(panoId,latLng,radius,tag,level){''')
    anchor = b'this.gotoPanorama=function(panoId,latLng,radius,tag,level){'
    insert_once(model, anchor, anchor + b'''var moveType=gm.models.SvModel.MOVE_TYPE;
discardEarlyDetail();
window.WSU_ORIGINAL.refiningPanorama=null;
window.WSU_ORIGINAL.walkingDestination=
    tag===moveType.ARROW||tag===moveType.ARROW1||tag===moveType.ARROW2?panoId:null;
if(window.WSU_ORIGINAL.walkingDestination)
    _self.traceBalancePanorama("walk-start",panoId,[level,Date.now()]);
else if(tag!==moveType.REFRESH)
    _self.traceBalancePanorama("area-start",panoId,[level,Date.now()]);''')
    anchor = b'_self._svPrecache.cancelAll(panoId)}_self._downloadMetaData(panoId,latLng,radius,tag,level)};'
    insert_once(model, anchor, b'''_self._svPrecache.cancelAll(panoId)}var prepared=slideArrival;
slideArrival=null;
if(prepared&&WSU_SLIDESHOW.active()){
    _self._onSuccessJSON({data:prepared,tag:tag+_self.DOWNLOAD_TYPE.SPLIT_WORD+level});
    return;
}
''' + b'_self._downloadMetaData(panoId,latLng,radius,tag,level)};')
    tiles_ready = b'_self.traceBalancePanorama("tiles-ready",tileList.panoId,[tileList.zoomLevel,tileList.tileCount]);'
    insert_once(model, tiles_ready, tiles_ready.replace(b'tileList.tileCount]', b'tileList.tileCount,Date.now()]'))
    anchor = b'this._downloadPanoramaDataByJSON=function(data,zoomLevel,isFirst,isCache){'
    insert_once(model, anchor, b'''var customArrival=null, initialShownLevel=2;
var highDetailPending=false, refinementCeiling=5;
function offlinePanorama(data){
    var reef=window.WSU_OFFLINE_REEF;
    return data.cacheKey || (reef && reef.scenes[data.Location.panoId]);
}
function supportedDetail(data, level){
    if(offlinePanorama(data))return Math.min(3,Math.max(2,level));
    var info=data.Data;
    var width=Math.ceil(info.image_width/info.tile_width);
    var height=Math.ceil(info.image_height/info.tile_height);
    var top=1, w=width, h=height;
    while(w>1&&h>1){w=Math.ceil(w/2);h=Math.ceil(h/2);top++;}
    level=Math.min(level,top,typeof info.max_tile_zoom==="number"?info.max_tile_zoom:5);
    // The native image cache has 170 entries. Reserve space for the view
    // already on screen and for nearby destinations.
    while(level>3){
        var divisor=Math.pow(2,top-level);
        if(Math.ceil(width/divisor)*Math.ceil(height/divisor)<=128)break;
        level--;
    }
    return level;
}
function arrivalZoom(data, level){
    customArrival=null;
    highDetailPending=false;
    refinementCeiling=5;
    window.WSU_ORIGINAL.refiningPanorama=null;
    var id=data.Location.panoId;
    var walking=!!window.WSU_ORIGINAL.walkingDestination;
    if(walking)window.WSU_ORIGINAL.walkingDestination=id;
    if(level!==Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL || offlinePanorama(data))return level;
    // Use completed base tiles when available. For a cold step, show the
    // smaller level first and let the normal refinement timer sharpen it.
    var initial=window.WSU_ORIGINAL.initialPanoramaDetail;
    var directJump=_self._moveTagName===""&&_self._displayedTileList;
    var requested=supportedDetail(data,walking||(directJump&&initial===2)?1:initial);
    if(requested>3&&_self._displayedTileList&&_self._displayedTileList.zoomLevel>3)return level;
    if(requested===level)return level;
    var sphere=_self._svPrecache.getSphere(id);
    var usual=sphere&&sphere.tileLists[level];
    if(requested<level&&usual&&usual.isLoaded)return level;
    if(sphere&&sphere.isLoading)_self._svPrecache.cancel(sphere);
    if(requested>3){
        releaseWarmPanorama();
        highDetailPending=true;
    }
    customArrival={id:id,level:requested};
    _self.traceBalancePanorama("initial-detail-start",id,[requested]);
    return requested;
}
''' + anchor)
    anchor = b'_self._processingPanoId=e.data.Location.panoId;_self._moveTagName=tag;'
    insert_once(model, anchor, anchor + b'level=arrivalZoom(e.data,level);')
    guard_walk_prefetch(model)
    anchor = b'case _self.DOWNLOAD_TYPE.QUALITY:_self._moveTagName=tag;'
    insert_once(model, anchor, b'''case _self.DOWNLOAD_TYPE.QUALITY:
if(window.WSU_ORIGINAL.refiningPanorama!==e.data.Location.panoId)break;
_self._moveTagName=tag;''')
    anchor = b'if (e.sphere.panoId !== _self._processingPanoId) {'
    insert_once(model, anchor, b'''if(e.tileList===earlyDetail)discardEarlyDetail();
if(customArrival&&e.sphere.panoId===customArrival.id&&
        e.sphere.panoId===_self._processingPanoId&&e.tileList.zoomLevel===customArrival.level){
    customArrival=null;
    highDetailPending=false;
    _self.traceBalancePanorama("initial-detail-fallback",e.sphere.panoId,[2]);
    _self._svPrecache.cancel(e.sphere);
    _self._svPrecache.loadSphere(e.sphere.data,Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL);
    return;
}
var shown=_self._displayedTileList;
var id=e.sphere.panoId;
if(shown&&shown.panoId===id&&id===_self._processingPanoId&&
        window.WSU_ORIGINAL.refiningPanorama===id&&
        _self._moveTagName===gm.models.SvModel.MOVE_TYPE.QUALITY){
    highDetailPending=false;
    refinementCeiling=Math.min(refinementCeiling,e.tileList.zoomLevel-1);
    var target=Math.min(refinementCeiling,supportedDetail(e.sphere.data,window.WSU_ORIGINAL.sharpenPanoramaDetail));
    if(target>shown.zoomLevel){
        highDetailPending=target>3;
        _self.traceBalancePanorama("detail-fallback",id,[e.tileList.zoomLevel,target]);
        _self._svPrecache.loadMoreTileList(e.sphere,target);
    }else window.WSU_ORIGINAL.refiningPanorama=null;
    return;
}
''' + anchor)
    anchor = b'_self._dispatchErrorEvent(gm.models.SvModel.ERROR_NAME.NOT_FOUND_IMAGE,type)'
    insert_once(model, anchor, b'''if(type===gm.models.SvModel.SUCCESS_NAME.UPDATE)
    window.WSU_ORIGINAL.walkingDestination=null;
''' + anchor)
    anchor = b'_self._setPanoramaParameter(data,length,sphere,tileList.zoomLevel);'
    insert_once(model, anchor, anchor + b'''
initialShownLevel=tileList.zoomLevel;
window.WSU_ORIGINAL.walkingDestination=null;
if(customArrival&&customArrival.id===data.Location.panoId&&customArrival.level===tileList.zoomLevel){
    customArrival=null;
    _self.traceBalancePanorama("initial-detail-displayed",data.Location.panoId,[tileList.zoomLevel]);
}
''')
    insert_once(model, b'this.loadHiQualityPanorama=function(){',
                b'this.loadHiQualityPanorama=function(settingsChanged){')
    anchor = b'_self._downloadMetaData(_self._currentPanoId,null,100,tag,Config.StreetView.SECOND_LOAD_TILE_ZOOMLEVEL)'
    insert_once(model, anchor, b'''var shown=_self._displayedTileList;
if(!shown||shown.panoId!==_self._currentPanoId||shown.panoId!==_self._processingPanoId||shown.parent.isLoading)return false;
var requested=window.WSU_ORIGINAL.sharpenPanoramaDetail;
var supported=supportedDetail(shown.parent.data,requested);
var target=Math.max(initialShownLevel,Math.min(refinementCeiling,supported));
_self.traceBalancePanorama("detail-plan",shown.panoId,[requested,supported,target,shown.zoomLevel]);
if(target>shown.zoomLevel||(settingsChanged&&target<shown.zoomLevel)){
    if(window.WSU_ORIGINAL.gradualSharpening&&target>shown.zoomLevel)
        target=shown.zoomLevel+1;
    if(target>3){
        releaseWarmPanorama();
        highDetailPending=true;
    }
    window.WSU_ORIGINAL.refiningPanorama=shown.panoId;
    // Refine the capture on screen. A fresh metadata lookup can select a
    // different historical capture, whose result the quality handler rejects.
    _self._moveTagName=gm.models.SvModel.MOVE_TYPE.QUALITY;
    _self._downloadPanoramaDataByJSON(shown.parent.data,target,false,false);
}
return true''')
    anchor = b'renderer.enableSphere(3,false);renderer.enableSphere(zoomLevel,true)'
    insert_once(model, anchor, b'''renderer.enableSphere(3,false);
if(walkingDetail&&walkingDetail.zoomLevel>3)renderer.enableSphere(walkingDetail.zoomLevel,false);
var previous=_self._displayedTileList;
if(previous&&previous.zoomLevel>3)renderer.enableSphere(previous.zoomLevel,false);
renderer.enableSphere(zoomLevel,true);
if(previous&&previous.zoomLevel>3&&previous.zoomLevel!==zoomLevel)renderer.releaseTileList(previous);
highDetailPending=false''')
    insert_once(model, b'function prepareNextPanorama(arrow){',
                b'''function prepareNextPanorama(arrow){
    if(WSU_SLIDESHOW.active()||highDetailPending||(_self._displayedTileList&&_self._displayedTileList.zoomLevel>3))return;''')
    warm_wait = b'if(now<warmAfter)return;'
    insert_once(model, warm_wait, warm_wait + b'''
    if(!_self._isTrainingMode&&warmRequestedTarget!==arrow.panoId){
        warmRequestedTarget=window.WSU_ORIGINAL.forwardPreview=arrow.panoId;
        warmRequestedUntil=now+2000;
        _self._cacheArrow(arrow,Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL);
    }''')
    # Only throttle speculative checks. Display and decode still verify residency.
    insert_once(model, b'if(_self._isTileListCachedInNative(candidate))continue;',
                b'''if(candidate.wsuCheckedFor===panoId&&candidate.wsuCheckAfter>now&&
                    candidate.cachedCount===candidate.wsuCheckedCount)continue;
            if(_self._isTileListCachedInNative(candidate)){
                candidate.wsuCheckedFor=panoId;
                candidate.wsuCheckedCount=candidate.cachedCount;
                candidate.wsuCheckAfter=now+3000;
                continue;
            }
            candidate.wsuCheckAfter=0;''')
    warm_target = b'var warmTarget=null, warmAfter=0;'
    insert_once(model, warm_target, warm_target + b'var warmRequestedTarget=null, warmRequestedUntil=0;')
    reset_warm_target = b'    warmTarget=null;\n}'
    insert_once(model, reset_warm_target, b'    warmTarget=null;warmRequestedTarget=window.WSU_ORIGINAL.forwardPreview=null;\n}')
    anchor = b'_self._setSphereTiles(sphere,tileList.zoomLevel);_self._enableSphere(tileList.zoomLevel);'
    insert_once(model, anchor, b'''_self.traceBalancePanorama("detail-decoded",tileList.panoId,[tileList.zoomLevel,Date.now()]);
''' + anchor)
    anchor = b'_self._displayedTileList = tileList;\n_self._dispatchSuccessEvent(gm.models.SvModel.SUCCESS_NAME.QUALITY'
    insert_once(model, anchor, b'''_self._displayedTileList = tileList;
window.WSU_ORIGINAL.refiningPanorama=null;
_self.traceBalancePanorama("detail-displayed",tileList.panoId,[tileList.zoomLevel,Date.now()]);
_self._dispatchSuccessEvent(gm.models.SvModel.SUCCESS_NAME.QUALITY''')

    view = app / "js/gm/views/SvViewModel.js"
    # Held input advances after the displayed step unlocks, using its prefetched neighbor.
    for direction in (b"Front", b"Back"):
        move = b"_self._model.goto" + direction + b"Panorama("
        insert_once(view, move + b"Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL,Config.StreetView.DASH_MODE_SKIP_COUNT)",
                    move + b")")
    anchor = (b'var bFound=false;var listLength=_self._cachedPanoList.length;'
              b'for(var i=0;i<listLength;i++){if(arrow.panoId===_self._cachedPanoList[i]){bFound=true;break}}'
              b'if(!bFound)traceBoardGate("wait-cache",arrow.panoId);\n'
              b'if(bFound&&_self._model.gotoFrontPanorama()){')
    insert_once(view, anchor, b'var listLength=_self._cachedPanoList.length;\n'
                b'if(_self._model.gotoFrontPanorama()){')
    insert_once(view, b'else if(bFound){traceBoardGate("wait-renderer",arrow.panoId);}',
                b'else{traceBoardGate("wait-renderer",arrow.panoId);}')
    model_wait = b'this.loadHiQualityPanorama=function(settingsChanged){'
    insert_once(model, model_wait, b'''this.isForwardPrefetchPending=function(){
    if(!warmRequestedTarget||Date.now()>warmRequestedUntil)return false;
    var sphere=_self._svPrecache.getSphere(warmRequestedTarget);
    var base=sphere&&sphere.tileLists[Config.StreetView.FIRST_LOAD_TILE_ZOOMLEVEL];
    return !base||!base.isLoaded||
        (base.tileCount>0&&base.tileCount<=8&&base.cachedCount!==base.tileCount);
};''' + model_wait)
    refine = b'_self._model.loadHiQualityPanorama()};this._loadCountryCode='
    insert_once(view, refine, b'''var held=_self._isPressingButton;
if(!_self._isTrainingMode&&(held.a||held.b)&&Date.now()<_self._walkDetailDeadline){
    _self._lv3Timer.start();
    return;
}
if(!window.WSU_ORIGINAL.parallelDetail&&_self._model.isForwardPrefetchPending()){
    _self._lv3Timer.start();
    return;
}''' + refine)
    insert_once(view, b'_self._onLv3WaitComplete,Config.StreetView.SECOND_LEVEL_TILE_LOAD_WAIT)',
                b'_self._onLv3WaitComplete,window.WSU_ORIGINAL.detailSlots===4?250:Config.StreetView.SECOND_LEVEL_TILE_LOAD_WAIT)')
    recover_detail(model, view)
    # A held direction can outlast the movement lock. Bound deferral at dead ends.
    timer = b'_self._saveCurrentPlace(e);_self._lv3Timer.start();'
    timer_view = view.read_bytes()
    if timer_view.count(timer) != 2:
        raise ValueError("Missing arrival or refresh timer")
    view.write_bytes(timer_view.replace(timer, b'_self._walkDetailDeadline=Date.now()+3000;' + timer))
    displayed_trace = b'_self._model.traceBalancePanorama("pano-displayed",e.panoId,[e.data.Links?e.data.Links.length:0,_self._xFlag]);'
    insert_once(view, displayed_trace,
                displayed_trace.replace(b'_self._xFlag]', b'_self._xFlag,Date.now()]'))
    anchor = b'case SvModel.SUCCESS_NAME.REFRESH:_self._onSvSuccessRefresh(e);break;'
    insert_once(view, anchor, anchor + b'''case SvModel.SUCCESS_NAME.QUALITY:
        if(window.WSU_ORIGINAL.gradualSharpening)_self._lv3Timer.start();
        break;''')
    anchor = b'this.toggleDisplay=function(){'
    insert_once(view, anchor, b'''var panoramaSettingsTimer=null, sharpenChanged=false, tvMapForced=false;
function applyTvMapPreference(){
    var map=window.document.getElementById("tv-div-map");
    if(!window.WSU_ORIGINAL.tvMapAndSatellite&&
            (!_self.isDisplaySv()||(map&&map.offsetWidth&&map.offsetHeight))){
        tvMapForced=true;
        _self.isDisplaySv(true);
        _self.requestReplaceView(null,null,"#sv-view","tv");
    }else if(window.WSU_ORIGINAL.tvMapAndSatellite&&tvMapForced){
        tvMapForced=false;
        _self.isDisplaySv(false);
        _self.requestReplaceView(null,null,"#map-view","tv");
    }
}
function watchPanoramaSettings(){
    var previous=window.WSU_ORIGINAL.sharpenPanoramaDetail;
    var gradual=window.WSU_ORIGINAL.gradualSharpening;
    window.WSU_ORIGINAL.refreshPanoramaSettings(function(){
        sharpenChanged=sharpenChanged||previous!==window.WSU_ORIGINAL.sharpenPanoramaDetail||
            gradual!==window.WSU_ORIGINAL.gradualSharpening;
        if(window.WSU_REFRESH_TV_MAPS)window.WSU_REFRESH_TV_MAPS();
    });
    applyTvMapPreference();
    if(sharpenChanged&&_self._model&&!_self._isSetXFlag(_self._enumXFlag.SV_MOVING)&&
            _self._model.loadHiQualityPanorama(true))sharpenChanged=false;
}
''' + anchor + b'if(!window.WSU_ORIGINAL.tvMapAndSatellite)return;')
    anchor = b'this._onShow=function(display){'
    insert_once(view, anchor, anchor + b'''if(display==="gp"&&panoramaSettingsTimer===null){
    panoramaSettingsTimer=setInterval(watchPanoramaSettings,1500);
    setTimeout(function(){if(panoramaSettingsTimer!==null)applyTvMapPreference();},0);
}
''')
    anchor = b'this._onHide=function(display){'
    insert_once(view, anchor, anchor + b'''if(display==="gp"){
    clearInterval(panoramaSettingsTimer);
    panoramaSettingsTimer=null;
    sharpenChanged=false;
}
''')


def use_installed_sound_bank(app):
    player = app / "js/gm/io/SoundPlayer.js"
    insert_once(player, b'_self._soundPlugin.initializeSound(6*1024*1024,"/vol/content/assets/sound/hexagon_sound.bfsar")',
                b'_self._soundPlugin.initializeSound(8*1024*1024,"/vol/content/app/assets/sound/Hexagon_Sound.bfsar")')
    sound = app / "js/gm/util/SoundHandler.js"
    insert_once(sound, b'this.playBgm=function(id){',
                b'this.playBgm=function(id){if(id==="main"){'
                b'if(window.WSU_SLIDESHOW&&WSU_SLIDESHOW.active())id="slideshow";'
                b'else if(window.WSU_ROUTE_PLAYBACK&&WSU_ROUTE_PLAYBACK.active())id=WSU_ROUTE_PLAYBACK.music();}' )
    insert_once(sound, b'switch(id){case"init":',
                b'switch(id){case"treasure-record":_self._bgmSoundId=_self._soundPlayer.playSound("STRM_BGM_TREASURE_RECORD",1,2);break;case"route-settings":_self._bgmSoundId=_self._soundPlayer.playSound("STRM_BGM_ROUTE_SETTINGS",1,2);break;'
                b'case"route":_self._bgmSoundId=_self._soundPlayer.playSound("STRM_BGM_ROUTE",1,2);break;'
                b'case"slideshow":_self._bgmSoundId=_self._soundPlayer.playSound("STRM_BGM_SIDESHOW",1,2);break;case"init":')
    source = sound.read_bytes().replace(b'_self._bgmId=id;_self.stopBgm(1000);',
                                       b'_self.stopBgm(1000);_self._bgmId=id;')
    source = source.replace(b'this.stopBgm=function(fade){',
                            b'this.stopBgm=function(fade){_self._bgmId=null;')
    sound.write_bytes(source)


def original_route_markup(regional_app, name, japanese, localized=False):
    source = (regional_app / 'views/route' / name).read_text(encoding='utf-8')
    if localized:
        return source.replace('data-bind=', 'data-source-bind=')
    labels = {
        100: 'Add a waypoint', 104: 'Enter a starting point', 105: 'Enter a destination',
        106: 'Avoid highways', 107: 'Avoid toll roads', 108: 'Search for a place',
        109: 'Choose this location', 110: 'Enter a waypoint', 116: 'History',
        118: 'Use this route', 119: 'Loading Street View along the route…',
        122: 'Start', 123: 'Destination', 125: 'Route distance', 126: 'Start Route View',
        135: 'Search', 140: 'Watch from the beginning', 141: 'Save route',
        142: 'Post to Miiverse', 143: 'Exit Route View', 144: 'Play the route again',
        145: 'Return to search results', 146: 'Return to menu', 48: 'Image date',
        52: 'Elevation', 53: 'm', 42: 'Terms of Use', 43: 'Report a Problem'
    }
    def localize(match):
        head, number, tail, body, tag = match.groups()
        comment = re.search(r'<!--\s*(.*?)\s*-->', body, re.S)
        value = comment.group(1) if japanese and comment else labels.get(int(number), '')
        return head + tail + '>' + value + '</' + tag + '>'
    source = re.sub(r'(<(?:span|h1|div|li)\b[^>]*?)\sdata-msg-id="hexagon_message\.(\d+)"([^>]*?)>(.*?)</(span|h1|div|li)>',
                    localize, source, flags=re.S)
    source = re.sub(r'<!--.*?-->', '', source, flags=re.S)
    source = source.replace('data-bind=', 'data-source-bind=')
    source = re.sub(r'\bmessage\b', '', source)
    return source


def install_route(app, regional_app, title_id):
    views = app / 'views'
    japanese = REGIONS[title_id] == 'Japan'
    shutil.copytree(regional_app / 'img/route', app / 'img/route', dirs_exist_ok=True)
    original_pause = (regional_app / 'views/pause-menu-gp.html').read_text(encoding='utf-8')
    original_pause = original_pause.replace('clas="abs-tl"', 'class="abs-tl"')
    original_pause = original_pause.replace('hexagon_message.108', 'hexagon_message.36')
    localized = title_id != STOCK_TITLE_ID
    for id_, label in () if localized else ((102, 'ルートビュー' if japanese else 'Route View'),
                       (700, '記録' if japanese else 'Records')):
        original_pause = re.sub(rf'<span class="message" data-msg-id="hexagon_message\.{id_}">.*?</span>',
                                f'<span>{label}</span>', original_pause)
    records_binding = 'data-bind="sound: \'open-spot-list\', replace: {id: \'#play-menu-view\'}"'
    if (views / "play-menu-gp.html").is_file():
        original_pause = original_pause.replace(
            records_binding,
            'data-bind="sound: \'open-spot-list\', show: {id: \'#play-menu-view\'}"',
        )
    else:
        original_pause = original_pause.replace(records_binding, 'aria-disabled="true"')
    guide_binding = 'data-bind="click: trigSvAreaType'
    guide_class = ' wsu-guide-toggle" ' + guide_binding
    original_pause = original_pause.replace('" ' + guide_binding, guide_class, 1)
    pause_path = views / 'pause-menu-gp.html'
    insert_once(pause_path, ('" ' + guide_binding).encode(), guide_class.encode())
    search = original_route_markup(regional_app, 'search-route-gp.html', japanese, localized)
    picker = original_route_markup(regional_app, 'map-search-route-gp.html', japanese, localized)
    loading = '読み込み中…' if japanese else 'Loading…'
    install_later_view(app, 'pause-menu-gp.html',
                     '<div class="wsu-late-pause">' + original_pause + '</div>' +
                     '<div class="wsu-route-form">' + search +
                     '<div class="wsu-route-results"><div class="wsu-route-result-list"></div>'
                     '<img class="wsu-route-results-back" src="img/common/drc_btn_map_back.png"></div>'
                     '<div class="wsu-route-picker">' + picker + '</div>'
                     '<div class="wsu-route-message"></div></div>')
    route_source = original_route_markup(regional_app, 'sv-route-gp.html', japanese, localized)
    controls = re.search(r'<div id="route-menu-button".*?<div id="route-pause-button"[^>]*></div>',
                         route_source, re.S).group()
    summary = re.search(r'<div class="route-start".*?(?=\n\s*<div class="route-play-button-area")',
                        route_source, re.S).group()
    play = re.search(r'<div class="route-play-button-area".*?(?=\n\s*<img id="route-back-button")',
                     route_source, re.S).group()
    route_menu = original_route_markup(regional_app, 'pause-route-menu-gp.html', japanese, localized)
    with (views / 'sv-gp.html').open('a', encoding='utf-8') as output:
        output.write('<div class="wsu-route-controls">' + controls + '</div>' +
                     '<div class="wsu-route-summary">' + summary + play + '</div>' +
                     '<div class="wsu-route-menu">' + route_menu + '</div>')
    tv_source = original_route_markup(regional_app, 'map-route-tv.html', japanese, localized)
    tv_summary = re.search(r'<div class="route-start".*?(?=\n\s*<div class="route-title)',
                           tv_source, re.S).group()
    with (views / 'map-tv.html').open('a', encoding='utf-8') as output:
        output.write('<div class="wsu-route-summary wsu-route-summary-tv">' + tv_summary + '</div>')

    menu = app / "js/gm/views/PauseMenuViewModel.js"
    insert_once(menu, b'"gm/data/CacheData"],function(',
                b'"gm/data/CacheData","gm/util/SwkbdUtil"],function(')
    insert_once(menu, b'SvUtil,SaveData,CacheData){', b'SvUtil,SaveData,CacheData,SwkbdUtil){')
    anchor = b'this._onShow=function(display){'
    insert_once(menu, anchor,
                b'var ordinaryMenuButton=_self.onControllerDown;this.routeSettings=Config.StreetView;'
                b'this.originalMenus=window.WSU_ORIGINAL.originalMenus;'
                b'this.buttonDisabled=false;this.isInvisibleCountry=ko.computed(function(){return !_self.country();});'
                b'this.onControllerDown=function(button){if(!WSU_ROUTE_SEARCH.button(button))ordinaryMenuButton(button);};'
                b'this._onControllerStick=function(left){WSU_ROUTE_SEARCH.stick(left);};'
                b'this.onClickRoute=function(){_self.routeOrigin=CacheData.getInstance().loadJSON(Config.SaveData.Key.SV_PLACE,{});'
                b'WSU_ROUTE_SEARCH.show(_self,SwkbdUtil.getInstance(),SaveData.getInstance());};'
                b'this.routeStart=function(spot,yaw){'
                b'CacheData.getInstance().saveJSON(Config.SaveData.Key.SV_TRAINING,{enable:false});'
                b'_self._goToSv2({panoId:spot.panoId,lat:spot.lat,lng:spot.lng,yaw:yaw,'
                b'name:"",scene:0,maptype:0,zoom:17},20);};' + anchor +
                b'if(display==="gp"&&!_self.originalMenus)setTimeout(function(){WSU_ROUTE_SEARCH.reopen(_self);},0);')
    source = menu.read_bytes()
    anchor = b'this._onHide=function(display){'
    if anchor in source:
        insert_once(menu, anchor, anchor + b'if(display==="gp")WSU_ROUTE_SEARCH.hide();')
    else:
        insert_once(menu, b'this._onShow=function(display){',
                    b'this._onHide=function(display){if(display==="gp")WSU_ROUTE_SEARCH.hide();};'
                    b'this._onShow=function(display){')

    model = app / "js/gm/models/SvModel.js"
    anchor = b'this.gotoPanorama=function(panoId,latLng,radius,tag,level){'
    insert_once(model, anchor,
                b'this.setRouteHeading=function(yaw){_self._headingYaw=yaw;};' + anchor)
    street = app / "js/gm/views/SvViewModel.js"
    insert_once(street, b'SLIDESHOW:2048};', b'SLIDESHOW:2048,ROUTE:4096};')
    anchor = b'this.goToByPanoIdAndLatLng=function(panoId,latLng,radius){'
    insert_once(street, anchor,
                b'this.goToRoutePanorama=function(spot,yaw){_self._model.setRouteHeading(yaw);'
                b'_self.goToByPanoIdAndLatLng(spot.panoId,new google.maps.LatLng(spot.lat,spot.lng),'
                b'Config.StreetView.ROUTE_MODE_SEARCH_RADIUS);};'
                b'this.prefetchRoutePanorama=function(spot){_self._model.cachePanorama('
                b'spot.panoId,new google.maps.LatLng(spot.lat,spot.lng),'
                b'Config.StreetView.ROUTE_MODE_SEARCH_RADIUS);};' + anchor)
    for anchor, addition in (
        (b'WSU_SLIDESHOW.show(_self,display);', b'WSU_ROUTE_PLAYBACK.show(_self,display);'),
        (b'WSU_SLIDESHOW.hidden(_self,display);', b'WSU_ROUTE_PLAYBACK.hidden(_self,display);'),
        (b'WSU_SLIDESHOW.displayed(_self);', b'WSU_ROUTE_PLAYBACK.displayed(_self);'),
        (b'if(WSU_SLIDESHOW.failed(_self))return;', b'WSU_ROUTE_PLAYBACK.failed(_self);'),
        (b'this._onSvSuccessCache=function(e){', b'WSU_ROUTE_PLAYBACK.cached(_self,e.panoId);'),
        (b'this._cachePanorama=function(data){',
         b'if(WSU_ROUTE_PLAYBACK.active()||!_self._isTrainingMode)return;'),
    ):
        insert_once(street, anchor, anchor + addition)
    for anchor in (b'this._onControllerTouchUp=function(x,y){', b'this._showFirstGuide=function(){'):
        insert_once(street, anchor, anchor + b'if(WSU_ROUTE_PLAYBACK.active())return;')
    anchor = b'this.onControllerDown=function(button){if(!WSU_SLIDESHOW.active())'
    insert_once(street, anchor,
                b'this.toggleRoute=WSU_ROUTE_PLAYBACK.toggle;this.stopRoute=WSU_ROUTE_PLAYBACK.stop;\n'
                b'this.onControllerDown=function(button){if(WSU_ROUTE_PLAYBACK.active()){'
                b'if(button===ControllerButton.GAMEPAD_A)_self.toggleRoute();'
                b'if(button===ControllerButton.GAMEPAD_Y)WSU_ROUTE_PLAYBACK.menu();'
                b'if(button===ControllerButton.GAMEPAD_X)WSU_ROUTE_PLAYBACK.display();'
                b'if(button===ControllerButton.GAMEPAD_B)WSU_ROUTE_PLAYBACK.back();return;}'
                b'if(!WSU_SLIDESHOW.active())')

    for name in ("route-search.js", "route-playback.js", "route-map.js", "route.css"):
        shutil.copyfile(ROOT / "payload" / name, app / name)
    stylesheet = b'<link rel="stylesheet" href="route.css">'
    insert_once(app / "index-gp.html", b"</head>", stylesheet + b"</head>")
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor,
                stylesheet + b'<script src="route-map.js"></script><script src="route-search.js"></script>'
                b'<script src="route-playback.js"></script>' + anchor)


def install_favorite_viewpoint(app):
    views = app / "js/gm/views"
    bookmark = views / "BookmarkViewModel.js"
    anchor = b'"yaw":d.yawsv,"name":d.name'
    insert_once(bookmark, anchor,
                b'"yaw":d.yawsv,"favoriteLook":{"panoId":d.panoidsv,'
                b'"yaw":d.yaw,"pitch":d.pitch,"fov":d.fov},"name":d.name')
    street = views / "SvViewModel.js"
    anchor = b'this.goToBySaveData=function(){'
    insert_once(street, anchor, b'var pendingFavoriteLook=null;\n' + anchor)
    anchor = b'var spot=CacheData.getInstance().getSpot("sv");'
    insert_once(street, anchor,
                anchor + b'\npendingFavoriteLook=spot&&spot.favoriteLook||null;\n')
    anchor = b'if(_self._alignYawDegValue==-2000){'
    insert_once(street, anchor,
                b'''var favoriteLook=pendingFavoriteLook;
pendingFavoriteLook=null;
var favoriteFov=null;
if(favoriteLook&&favoriteLook.panoId===panoId){
    var favoriteYaw=typeof favoriteLook.yaw==="number"&&isFinite(favoriteLook.yaw)?
        ((favoriteLook.yaw%360+360)%360)/360:null;
    var favoritePitch=typeof favoriteLook.pitch==="number"&&isFinite(favoriteLook.pitch)?
        -Math.max(-72,Math.min(72,favoriteLook.pitch))/360:null;
    if(favoriteYaw!==null||favoritePitch!==null){
        _self._model.realignGyroFixed(favoriteYaw,favoritePitch,null,1,false);
        _self._alignYawDegValue=-1000;
    }
    if(typeof favoriteLook.fov==="number"&&isFinite(favoriteLook.fov)){
        favoriteFov=Math.max(Config.StreetView.FOV_MIN,Math.min(Config.StreetView.FOV_MAX,favoriteLook.fov));
    }
}
''' + anchor)
    anchor = b'setTimeout(function(){_self._model.resetFov()},(Config.StreetView.TRANSITION_TIMER*animScale)+Config.StreetView.HOLD_OPAQUETIME)'
    insert_once(street, anchor,
                b'''setTimeout(function(){
    if(!_self._model||_self._model.getCurrentPanoId()!==panoId)return;
    if(favoriteFov!==null)_self._model.setFov(favoriteFov);
    else _self._model.resetFov();
},(Config.StreetView.TRANSITION_TIMER*animScale)+Config.StreetView.HOLD_OPAQUETIME)''')
    anchor = b'if (e.variation === SvModel.SUCCESS_NAME.QUALITY) return;'
    insert_once(street, anchor, anchor + b'\npendingFavoriteLook=null;\n')


def install_favorite_thumbnail(app):
    js = app / "js/gm"
    camera = js / "views/CameraMenuViewModel.js"
    anchor = b'this.onBookmark=function(data,e){'
    insert_once(camera, anchor, b'''function captureFavoriteThumbnail(source){
    if(!source||!source.width||!source.height)return null;
    try{
        var canvas=source.ownerDocument.createElement("canvas");
        canvas.width=144;
        canvas.height=Math.max(1,Math.round(canvas.width*source.height/source.width));
        if(canvas.height>144){
            canvas.width=Math.max(1,Math.round(144*source.width/source.height));
            canvas.height=144;
        }
        var context=canvas.getContext("2d");
        context.drawImage(source,0,0,canvas.width,canvas.height);
        var pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
        var populated=false;
        for(var i=0;i<pixels.length;i+=4){
            if(pixels[i+3]&&(pixels[i]+pixels[i+1]+pixels[i+2])>24){populated=true;break;}
        }
        if(!populated)return null;
        var jpeg=canvas.toDataURL("image/jpeg",0.55);
        return jpeg.length<=9000&&jpeg.indexOf("data:image/jpeg;base64,")===0?jpeg:null;
    }catch(error){return null;}
}
''' + anchor)
    insert_once(camera, b'_self._model.saveBookmark();',
                b'_self._model.saveBookmark(captureFavoriteThumbnail(_self._cameraPreview.getCanvas()));')
    model = js / "models/CameraMenuModel.js"
    insert_once(model, b'this.saveBookmark=function(){', b'this.saveBookmark=function(thumbnail){')
    insert_once(model, b'look.fov,feeling,countryCode,regionCode);',
                b'look.fov,feeling,countryCode,regionCode,thumbnail);')
    save = js / "data/SaveData.js"
    insert_once(save, b'fov,feeling,country,region){Debug.log("SaveData.appendBookmark: ");',
                b'fov,feeling,country,region,thumbnail){Debug.log("SaveData.appendBookmark: ");')
    anchor = b'_self.save("bookmark",JSON.stringify(data));var index=0;'
    insert_once(save, anchor,
                b'if(typeof thumbnail==="string"&&thumbnail.length<=9000&&'
                b'/^data:image\\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(thumbnail)){'
                b'saveData.thumbnail=thumbnail;try{_self.save("bookmark",JSON.stringify(data));}'
                b'catch(error){delete saveData.thumbnail;_self.save("bookmark",JSON.stringify(data));}'
                b'}else{_self.save("bookmark",JSON.stringify(data));}var index=0;')
    util = js / "util/Util.js"
    anchor = b'roll:bookmark.roll,scene:bookmark.scene'
    insert_once(util, anchor, b'roll:bookmark.roll,thumbnail:bookmark.thumbnail,scene:bookmark.scene')
    bookmark = js / "views/BookmarkViewModel.js"
    insert_once(bookmark, b'            if(image)card.preview(image);',
                b'''            var saved=card.spot.thumbnail;
            if(!image&&typeof saved==="string"&&saved.length<=9000&&
                /^data:image\\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(saved))image=saved;
            if(image)card.preview(image);''')


def install_offline_reef(app, pack, title_id):
    reef = json.loads((pack / "reef.json").read_text(encoding="utf-8"))
    if reef.get("version") != 1:
        raise ValueError("Unsupported offline Heron Reef pack.")
    scenes = reef["scenes"]
    for pano_id, scene in scenes.items():
        if not pano_id or not all(char.isascii() and (char.isalnum() or char in "_-") for char in pano_id):
            raise ValueError("Invalid panorama ID in the offline Heron Reef pack.")
        if scene["Location"]["panoId"] != pano_id or any(link["panoId"] not in scenes for link in scene["Links"]):
            raise ValueError(f"Invalid offline reef links for {pano_id}.")
        tiles = pack / "tiles" / pano_id
        required = [tiles / "preview.jpg"]
        if scene.get("previewTV"):
            required.append(tiles / "preview-tv.jpg")
        for level in range(4):
            required.extend(tiles / str(level) / str(x) / f"{y}.jpg"
                            for x in range(2 ** level) for y in range(2 ** max(0, level - 1)))
        if not all(path.is_file() for path in required):
            raise ValueError(f"Missing offline reef tiles for {pano_id}.")
    local = app / "offline-reef"
    shutil.copytree(pack / "tiles", local / "tiles")
    (local / "reef.js").write_text(
        "window.WSU_OFFLINE_REEF = " + json.dumps(reef, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="offline-reef/reef.js"></script>' + anchor)
    if reef.get("dive"):
        point = scenes[reef["dive"]]["Location"]
        card = app / "js/gm/resource/Recommend.json"
        data = json.loads(card.read_text(encoding="utf-8"))
        stock = next(spot for spot in data["spot"] if spot["ID"] == "S011")
        name = ("オーストラリア\nヘロン礁のダイビング（オフライン）"
                if REGIONS[title_id] == "Japan" else "Australia\nHeron Reef survey dive (offline)")
        heading = scenes[reef["dive"]]["Projection"]["best_view_direction_deg"]
        entry = dict(stock, ID="WSU_HERON_DIVE", name=name, panoidsv=point["panoId"],
                     lat=point["lat"], latsv=point["lat"], lng=point["lng"], lngsv=point["lng"],
                     yaw=heading, yawsv=heading)
        data["spot"].insert(data["spot"].index(stock) + 1, entry)
        card.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def recommendation_tile_grid(data, level):
    width = ceil(data["image_width"] / data["tile_width"])
    height = ceil(data["image_height"] / data["tile_height"])
    w, h, top = width, height, 1
    while w > 1 and h > 1:
        w, h, top = ceil(w / 2), ceil(h / 2), top + 1
    scale = 2 ** max(0, top - level)
    return ceil(width / scale), ceil(height / scale)


def traveler_cache_spots(catalog):
    """Known arrival positions, without inventing encounter placement or cards."""
    spots = []
    for key, row in catalog.items():
        if not re.fullmatch(r"Traveler-(?:0[1-9]|1[0-9]|2[0-8])", key):
            continue
        lat, lng = float(row["lat"]), float(row["lng"])
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise ValueError(f"Invalid traveler coordinates for {key}.")
        spots.append({"ID": key, "name": row.get("name", key),
                      "lat": lat, "lng": lng, "latsv": lat, "lngsv": lng,
                      "panoidsv": row["pano_id"], "yawsv": 0, "pitch": 0, "scene": 0})
    return spots


def install_recommendation_cache(app, pack):
    cache = json.loads((pack / "recommendations.json").read_text(encoding="utf-8"))
    if cache.get("version") != 1:
        raise ValueError("Unsupported recommendation cache.")
    card = app / "js/gm/resource/Recommend.json"
    stock = {spot["ID"]: spot for spot in json.loads(card.read_text(encoding="utf-8"))["spot"]}
    catalog = json.loads((Path(__file__).parent / "payload/archive-locations.json").read_text())["locations"]
    stock.update((spot["ID"], spot) for spot in traveler_cache_spots(catalog))
    entries = {}
    for key, scene in cache["scenes"].items():
        if key not in stock:
            raise ValueError(f"Invalid cached recommendation {key}.")
        if scene["cacheKey"] != key or not re.fullmatch(r"[A-Za-z0-9_-]{1,96}", scene["Location"]["panoId"]):
            raise ValueError(f"Invalid cache key for {key}.")
        data = scene["Data"]
        if (data["tile_width"], data["tile_height"]) != (512, 512):
            raise ValueError(f"Unsupported tile size for {key}.")
        folder = pack / "tiles" / key
        required = [folder / "preview.jpg"]
        for level in (2, 3):
            width, height = recommendation_tile_grid(data, level)
            required.extend(folder / str(level) / str(x) / f"{y}.jpg"
                            for x in range(width) for y in range(height))
        if not all(path.is_file() for path in required):
            raise ValueError(f"Missing cached recommendation tiles for {key}.")
        spot = stock[key]
        entries[key] = {"original": spot["panoidsv"], "lat": spot["latsv"],
                        "lng": spot["lngsv"], "scene": scene}
    previews = {}
    for key in entries:
        spot = stock[key]
        preview = {
            "src": f"recommendation-cache/tiles/{key}/preview.jpg",
            "positions": [[spot["lat"], spot["lng"]], [spot["latsv"], spot["lngsv"]]],
        }
        if (pack / "tiles" / key / "preview-tv.jpg").is_file():
            preview["tv"] = f"recommendation-cache/tiles/{key}/preview-tv.jpg"
            entries[key]["scene"]["previewTV"] = True
        previews[spot["panoidsv"].split("&")[0]] = preview
    for key in cache.get("previews", {}):
        if key not in stock or not re.fullmatch(r"S\d{3}", key):
            raise ValueError(f"Invalid cached recommendation preview {key}.")
        source = pack / "previews" / f"{key}.jpg"
        if not source.is_file():
            raise ValueError(f"Missing cached recommendation preview {key}.")
        spot = stock[key]
        if spot["panoidsv"].split("&")[0] in previews:
            continue
        previews[spot["panoidsv"].split("&")[0]] = {
            "src": f"recommendation-cache/previews/{key}.jpg",
            "positions": [[spot["lat"], spot["lng"]], [spot["latsv"], spot["lngsv"]]],
        }
        if cache["previews"][key].get("tv"):
            television = pack / "previews" / f"{key}-tv.jpg"
            if not television.is_file():
                raise ValueError(f"Missing cached television preview {key}.")
            previews[spot["panoidsv"].split("&")[0]]["tv"] = f"recommendation-cache/previews/{key}-tv.jpg"
    if not entries and not previews:
        return
    local = app / "recommendation-cache"
    for key in entries:
        shutil.copytree(pack / "tiles" / key, local / "tiles" / key)
    for key in cache.get("previews", {}):
        (local / "previews").mkdir(parents=True, exist_ok=True)
        shutil.copyfile(pack / "previews" / f"{key}.jpg", local / "previews" / f"{key}.jpg")
        if cache["previews"][key].get("tv"):
            shutil.copyfile(pack / "previews" / f"{key}-tv.jpg", local / "previews" / f"{key}-tv.jpg")
    (local / "scenes.js").write_text(
        "window.WSU_RECOMMENDATION_CACHE = " + json.dumps(entries, separators=(",", ":")) + ";\n" +
        "window.WSU_RECOMMENDATION_PREVIEWS = " + json.dumps(previews, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="recommendation-cache/scenes.js"></script>' + anchor)


def install_location_metadata(app, pack):
    metadata = json.loads((pack / "metadata.json").read_text(encoding="utf-8"))
    if metadata.get("version") != 1:
        raise ValueError("Unsupported location metadata cache.")
    scenes = metadata["scenes"]
    for pano_id, scene in scenes.items():
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,96}", pano_id) or scene["Location"]["panoId"] != pano_id:
            raise ValueError("Invalid cached metadata panorama ID.")
        if scene.get("offlineTiles"):
            folder = pack / "tiles" / pano_id
            required = [folder / "preview.jpg", folder / "preview-tv.jpg"]
            for level in range(4):
                required.extend(folder / str(level) / str(x) / f"{y}.jpg"
                                for x in range(2 ** level) for y in range(2 ** max(0, level - 1)))
            if not all(tile.is_file() for tile in required):
                raise ValueError(f"Incomplete offline panorama {pano_id}")
        point, data = scene["Location"], scene["Data"]
        if not (-90 <= point["lat"] <= 90 and -180 <= point["lng"] <= 180 and
                0 < data["image_width"] <= 32768 and 0 < data["image_height"] <= 16384 and
                data["tile_width"] == 512 and data["tile_height"] == 512):
            raise ValueError(f"Invalid cached metadata dimensions or location for {pano_id}.")
    local = app / "location-metadata"
    shutil.copytree(pack, local)
    (local / "metadata.js").write_text(
        "window.WSU_LOCATION_METADATA = " + json.dumps(scenes, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    anchor = b'<script src="streetview-direct.js"></script>'
    insert_once(app / "index.html", anchor, b'<script src="location-metadata/metadata.js"></script>' + anchor)


def prepare(stock, regional, plugin, output, offline_reef=None, recommendation_cache=None, location_metadata=None, recovered_catalog=None, recovered_menu_css=None):
    if read_title(stock) != (STOCK_TITLE_ID, 96):
        raise ValueError("The script base must be the North American title version 96 (0060).")
    title_id, version = read_title(regional)
    if title_id not in REGIONS or version != 144:
        raise ValueError("The target must be a Japanese, European, or North American version 144 (0090) dump.")
    edition = ROOT / "release-region.json"
    if edition.is_file():
        expected = json.loads(edition.read_text(encoding="utf-8"))["title_id"]
        if title_id != expected:
            raise ValueError(f"This download is for {REGIONS[expected]}, not {REGIONS[title_id]}.")
    if output.exists():
        raise ValueError("Choose a new output directory.")
    stock_app = stock / "content/app/HexagonRe"
    regional_app = regional / "content/app/HexagonRe_for_1.0j"
    changes = patched_files(stock_app)
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".street-u-", dir=output.parent) as temporary:
        layout = Path(temporary) / "layout"
        sd = layout / "wiiu"
        overlay = sd / "sdcafiine" / title_id / "Wii Street U Revival" / "content"
        app = overlay / "app/HexagonRe_for_1.0j"
        shutil.copytree(stock_app, app)
        for name, data in changes.items():
            (app / name).write_bytes(data)
        for name in REGIONAL_ART:
            destination = app / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(regional_app / name, destination)
        shutil.copytree(regional_app / "img/translate", app / "img/translate", dirs_exist_ok=True)
        for name in ("maps-compat.js", "streetview-direct.js", "travelers.js", "weather-places.js"):
            shutil.copyfile(ROOT / "payload" / name, app / name)
        shutil.copytree(ROOT / "payload/records-map-2025", app / "records-map-2025", dirs_exist_ok=True)
        preserve_street_view_names(app)
        install_image_source_cleanup(app)
        install_tile_recovery(app)
        write_event_catalog(app)
        if REGIONS[title_id] == "Japan":
            with (app / "weather-places.js").open("a", encoding="utf-8") as places:
                places.write("window.WSU_WEATHER_JAPANESE = true;\n")
        weather_anchor = b'<script src="streetview-direct.js"></script>'
        insert_once(app / "index.html", weather_anchor,
                    b'<script src="weather-places.js"></script>' + weather_anchor)
        install_map_tap(app)
        install_guide_selection(app)
        install_traveler_hooks(app)
        if offline_reef is not None:
            install_offline_reef(app, offline_reef, title_id)
        if recommendation_cache is not None:
            install_recommendation_cache(app, recommendation_cache)
        if location_metadata is not None:
            install_location_metadata(app, location_metadata)
        if recovered_catalog is not None:
            install_recovered_catalog(app, recovered_catalog, title_id)
        if recovered_menu_css is not None and recovered_catalog is not None:
            install_records_view(app, regional_app)
        install_slideshow(app, regional_app, title_id)
        install_route(app, regional_app, title_id)
        restore_gamepad_back_buttons(app)
        fix_gamepad_terms_labels(app)
        if title_id != STOCK_TITLE_ID:
            install_regional_labels(app)
        if recovered_menu_css is not None:
            install_recovered_menu_css(app, recovered_menu_css)
            if recovered_catalog is not None:
                restore_recommended_routes(app, regional_app, recovered_menu_css.read_text())
                restore_entry_prompt(app, regional_app, recovered_menu_css.read_text())
        repair_menu_resources(app)
        install_pause_menu_trace(app)
        install_search_keyboard_trace(app)
        install_miiverse_loading_timeout(app)
        defer_miiverse_connection(app)
        install_panorama_detail_settings(app)
        install_progressive_detail(app)
        use_installed_sound_bank(app)
        install_favorite_viewpoint(app)
        install_arrival_banner(app)
        defer_street_view_guide(app)
        install_quiet_auto_entry(app)
        install_favorite_thumbnail(app)
        if recovered_menu_css and recovered_catalog:
            install_street_controls(app, regional_app, recovered_menu_css.read_text())
        plugins = sd / "environments/aroma/plugins"
        plugins.mkdir(parents=True)
        shutil.copyfile(plugin, plugins / "WiiStreetU-Direct.wps")
        layout.rename(output)
    return title_id


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stock-v96", type=Path, required=True, help="Clean, extracted North American v96 title")
    parser.add_argument("--title", type=Path, required=True, help="Extracted v144 title for the target region")
    parser.add_argument("--plugin", type=Path, default=ROOT / "plugin/WiiStreetU-Direct.wps")
    parser.add_argument("--offline-reef", type=Path, help="Prepared optional Heron Reef panorama pack")
    parser.add_argument("--recommendation-cache", type=Path, help="Prepared local recommendation cache")
    parser.add_argument("--location-metadata", type=Path, help="Prepared arrival and immediate-neighbor metadata cache")
    parser.add_argument("--data-pack", type=Path, help="Standard or Archive imagery-only ZIP from build_offline_bundle.py")
    parser.add_argument("--recovered-catalog", type=Path, help="Original data.json extracted from your Wii Street U save")
    parser.add_argument("--recovered-menu-css", type=Path, help="Original network.css from a local SaveMii cache")
    parser.add_argument("--output", type=Path, required=True, help="New directory for the generated SD card layout")
    args = parser.parse_args()
    if args.data_pack and (args.offline_reef or args.recommendation_cache or args.location_metadata):
        parser.error("--data-pack already supplies all three cache folders")
    try:
        if args.data_pack:
            with TemporaryDirectory(prefix="street-u-data-") as temporary:
                root = Path(temporary)
                folders = ("offline-reef", "recommendation-cache", "location-metadata")
                with ZipFile(args.data_pack) as archive:
                    for item in archive.infolist():
                        parts = item.filename.split("/")
                        if parts[0] not in folders or item.is_dir():
                            continue
                        if len(parts) < 2 or any(part in ("", ".", "..") or "\\" in part for part in parts):
                            raise ValueError(f"Invalid data pack path: {item.filename}")
                        path = root.joinpath(*parts)
                        path.parent.mkdir(parents=True, exist_ok=True)
                        with archive.open(item) as source, path.open("xb") as target:
                            shutil.copyfileobj(source, target)
                title_id = prepare(args.stock_v96, args.title, args.plugin, args.output,
                                   *(root / folder for folder in folders), recovered_catalog=args.recovered_catalog, recovered_menu_css=args.recovered_menu_css)
        else:
            title_id = prepare(args.stock_v96, args.title, args.plugin, args.output,
                               args.offline_reef, args.recommendation_cache, args.location_metadata, args.recovered_catalog, args.recovered_menu_css)
    except (BadZipFile, KeyError, OSError, ValueError, ElementTree.ParseError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Prepared {REGIONS[title_id]} ({title_id}) in {args.output}.")


if __name__ == "__main__":
    main()
