(function (global) {
    "use strict";

    function pad(value) {
        return ("0" + value).slice(-2);
    }

    function formatDate(value, format) {
        if (typeof value !== "string") return "";
        var parts = /^(\d+)\/(\d+)\/(\d+) (\d+):(\d+)$/.exec(value);
        if (!parts || !format) return value;
        var fields = ["Year", "Month", "Day", "Hour", "Minute"];
        fields.forEach(function (field, index) {
            format = format.replace("【" + field + "】", parts[index + 1]);
        });
        return format;
    }

    function currentLocale() {
        var handler = global.gm && global.gm.util && global.gm.util.LocalizationHandler;
        return handler && handler.getInstance().getLanguageName();
    }

    function localizedLabels(data) {
        return data.labels && data.labels[currentLocale()] || data;
    }

    function read(catalog, storage) {
        var saved;
        try {
            saved = JSON.parse(storage.load("wataru", "{}") || "{}");
        } catch (error) {
            saved = null;
        }
        var dateFormat = localizedLabels(catalog).date_format;
        var locale = currentLocale();
        return catalog.records.map(function (record) {
            var translation = record.translations && record.translations[locale] || {};
            var progress = saved && saved[record.id];
            var completed = !!progress && (progress.getFlag === 4096 || progress.getFlag === "4096");
            return {
                record: record,
                completed: completed,
                date: completed ? formatDate(progress.date, dateFormat) : "",
                hintText: translation.hinttext || record.hinttext,
                completionText: completed ? translation.cleartext || record.cleartext : ""
            };
        });
    }

    function discover(catalog, storage, id, panoramaId, now) {
        var record = catalog.records.filter(function (row) {
            return row.id === id && (row.panoid === panoramaId ||
                (row.fallback && row.fallback.panoid === panoramaId));
        })[0];
        if (!record || !activeAt(record, now)) return false;
        try {
            var saved = JSON.parse(storage.load("wataru", "{}") || "{}");
            if (!saved || typeof saved !== "object" || Array.isArray(saved)) return false;
            var entry = saved[id];
            if (entry && Number(entry.getFlag) === 4096) return false;
            var date = now.getFullYear() + "/" + pad(now.getMonth() + 1) + "/" + pad(now.getDate()) +
                " " + pad(now.getHours()) + ":" + pad(now.getMinutes());
            saved[id] = {getFlag: 4096, date: date};
            saved.head = {getFlag: 1, date: date};
            storage.save("wataru", JSON.stringify(saved));
            return true;
        } catch (error) {
            return false;
        }
    }

    var showTimedTravelersAnytime = false;

    function timedTravelersAnytime(storage) {
        return storage.load("wsu-timed-travelers-anytime", "off") === "on";
    }

    function setTimedTravelersAnytime(storage, enabled) {
        storage.save("wsu-timed-travelers-anytime", enabled ? "on" : "off");
        showTimedTravelersAnytime = timedTravelersAnytime(storage);
        return showTimedTravelersAnytime;
    }

    function activeAt(record, now) {
        if (showTimedTravelersAnytime) return true;
        var range = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(record.active || "");
        if (!range) return true;
        var start = Number(range[1]) * 60 + Number(range[2]);
        var end = Number(range[3]) * 60 + Number(range[4]);
        var minute = now.getHours() * 60 + now.getMinutes();
        if (start === end) return true;
        if (start > end) return minute >= start || minute <= end;
        return minute >= start && minute <= end;
    }

    function unread(storage) {
        try {
            var saved = JSON.parse(storage.load("wataru", "{}") || "{}");
            return !!(saved && saved.head && Number(saved.head.getFlag) === 1);
        } catch (error) {
            return false;
        }
    }

    function acknowledge(storage) {
        try {
            var saved = JSON.parse(storage.load("wataru", "{}") || "{}");
            if (!saved || !saved.head || Number(saved.head.getFlag) !== 1) return;
            saved.head.getFlag = 0;
            storage.save("wataru", JSON.stringify(saved));
        } catch (error) {
            // Keep the notice if storage is temporarily unavailable.
        }
    }

    function visibleEncounter(record, panoramaId, camera, fov, width, height, lift) {
        var placement = record.panoid === panoramaId ? record : record.fallback;
        if (!placement || placement.panoid !== panoramaId || !camera || !(fov > 0 && fov < 90)) return null;
        var turns = 2 * Math.PI;
        if (!isFinite(camera.yaw) || !isFinite(camera.pitch) ||
                (camera.roll != null && !isFinite(camera.roll))) return null;
        // Catalog headings use compass turns. The native camera's yaw
        // runs the other way. Pitch follows the native sprite transform.
        var angle = (Number(placement.yaw) / 360 + camera.yaw) * turns;
        var pitch = camera.pitch * turns;
        var roll = -(camera.roll || 0) * turns;
        var right = Math.sin(angle) * Number(placement.len);
        var front = Math.cos(angle) * Number(placement.len);
        var up = Number(record.posY) + (lift || 0);
        var depth = front * Math.cos(pitch) + up * Math.sin(pitch);
        if (!(depth > 0)) return null;
        up = up * Math.cos(pitch) - front * Math.sin(pitch);
        var focal = (height / 2) / Math.tan(fov * Math.PI / 180);
        var x = width / 2 + focal * (right * Math.cos(roll) + up * Math.sin(roll)) / depth;
        var y = height / 2 - focal * (up * Math.cos(roll) - right * Math.sin(roll)) / depth;
        if (!(x >= 0 && x < width && y >= 0 && y < height)) return null;
        return {x: x, y: y, pixelsPerUnit: focal / depth, roll: roll};
    }

    var catalog = null;
    var panoramaId = null;
    var marker = null;
    var markerImage = null;
    var markerPrompt = null;
    var badge, caught, caughtText, justCaught = null;
    var dismissNotice = null;
    var encounter = null;
    var completed = {};
    var collectedFragments = {};
    var panoramaRevision = 0, announced = false, capturing = null, tvMarker = null;
    var releaseWarp = null;
    function positionFinder(prompt, radius, lineRadius) {
        for (var i=0; i<4; i++) {
            var x = i%2 ? radius : -radius, y = i<2 ? -radius : radius;
            prompt.children[i].style.webkitTransform = "translate("+(x-40)+"px,"+(y-40)+"px) rotate("+[270,0,180,90][i]+"deg)";
            var d = i%2 ? lineRadius : -lineRadius;
            prompt.children[i+5].style.webkitTransform = "translate("+(i<2?d:0)+"px,"+(i<2?0:d)+"px) rotate("+(i<2?90:0)+"deg)";
        }
    }
    function closeFinder() {
        if (!markerPrompt || markerPrompt.style.display !== "block") return;
        var pieces=markerPrompt.children;
        pieces[4].style.display="none";
        for (var i=0;i<pieces.length;i++)
            pieces[i].style.webkitTransition="-webkit-transform 600ms";
        markerPrompt.style.webkitTransition="left 600ms, top 600ms";
        markerPrompt.style.left="50%";
        markerPrompt.style.top="50%";
        positionFinder(markerPrompt,50,65);
    }
    function resetFinder() {
        capturing=null;
        if (!markerPrompt) return;
        markerPrompt.style.webkitTransition="none";
        for(var i=0;i<markerPrompt.children.length;i++)
            markerPrompt.children[i].style.webkitTransition="none";
        positionFinder(markerPrompt,112,127);
        markerPrompt.children[4].style.display="block";
    }

    function prepare(data, storage) {
        catalog = data;
        showTimedTravelersAnytime = timedTravelersAnytime(storage);
        completed = {};
        read(data, storage).forEach(function (entry) {
            if (entry.completed) completed[entry.record.id] = true;
        });
    }

    function setPanorama(id) {
        if (id !== panoramaId) {
            panoramaRevision++;
            spriteFrame = 0;
            justCaught = null;
            announced = false;
            resetFinder();
            if (releaseWarp) releaseWarp();
            if (tvMarker) tvMarker.style.display = "none";
            if (dismissNotice) dismissNotice();
        }
        if (id !== panoramaId) collectedFragments = {};
        panoramaId = id;
        encounter = null;
        if (marker) marker.style.display = "none";
    }

    var spriteFrame = 0;
    function update(view, touchSample) {
        encounter = null;
        if (capturing) return;
        if (tvMarker) tvMarker.style.display = "none";
        if (marker) marker.style.display = "none";
        if (!catalog || !panoramaId || global.WSU_ORIGINAL.originalMenus !== false ||
                !view.views.gp.visible() || view._xFlag || view._uiFlag || view._isTrainingMode) return;
        var root = view.getElement("gp");
        var container = root && root.querySelector("#sv-ui");
        if (!container) return;
        var camera = view._model.getLookAt();
        var fov = view._model.getFov();
        var records = catalog.records;
        var fragments = catalog.fragments || [];
        for (var i = 0; i < records.length + fragments.length; i++) {
            var fragment = i >= records.length;
            var record = fragment ? fragments[i - records.length] : records[i];
            if (!record.icon || (fragment && collectedFragments[record.id])) continue;
            var found = !fragment && completed[record.id];
            var place = record.panoid === panoramaId ? record : record.fallback;
            if (!place || place.panoid !== panoramaId || (record.active && !activeAt(record, new Date()))) continue;
            if (!fragment && !announced) {
                announced = true;
                view._dispatchSoundEvent2("treasure-announce");
            }
            // MargeFile03 SpriteLabkun / SpriteFragment / SpriteWarpFragment.
            // Reuse the displayed pose when sampling touch.
            if (!touchSample) spriteFrame = spriteFrame >= 121 ? 1 : spriteFrame + 1;
            var phase = spriteFrame * Math.PI / 60;
            var bob = 2 * Number(record.scaleX || 1) * Math.log(Number(place.len)) * Math.cos(phase);
            var warp = fragment && (Number(record.chrdata) === 6 || (!record.chrdata && record.link));
            var point = visibleEncounter(record, panoramaId, camera, fov, 854, 480, bob);
            if (!point) continue;
            // SpriteManager sends half extents to the native renderer.
            // The GamePad image uses full width and height.
            var width = point.pixelsPerUnit * 200 * Number(record.scaleX || 1);
            var height = point.pixelsPerUnit * 200 * Number(record.scaleY || 1);
            if (!(width > 0 && height > 0)) continue;
            var rotation = point.roll + Number(record.rotZ || 0) * Math.PI / 180 + (warp ? phase : 0);
            if (!marker || marker.parentNode !== container) {
                var document = container.ownerDocument;
                marker = document.createElement("div");
                marker.style.cssText = "position:absolute;z-index:4;pointer-events:none;text-align:center";
                markerImage = document.createElement("img");
                markerImage.style.cssText = "width:100%;height:100%;display:block";
                markerPrompt = document.createElement("div");
                markerPrompt.className = "wsu-traveler-prompt";
                for (var corner = 0; corner < 4; corner++) {
                    var bracket = document.createElement("span");
                    bracket.className = "wsu-traveler-corner";
                    bracket.style.cssText = "position:absolute;width:80px;height:80px;left:50%;top:50%;";
                    markerPrompt.appendChild(bracket);
                }
                var label = document.createElement("span");
                label.className = "wsu-traveler-label";
                label.textContent = localizedLabels(catalog).touch_label || "Touch!";
                markerPrompt.appendChild(label);
                for (var edge=0;edge<4;edge++) {
                    var line=document.createElement("span");
                    line.className="wsu-traveler-line";
                    markerPrompt.appendChild(line);
                }
                positionFinder(markerPrompt,112,127);
                marker.appendChild(markerImage);
                marker.appendChild(markerPrompt);
                badge = document.createElement("div");
                badge.className = "wsu-found-number";
                caught = document.createElement("div");
                caught.className = "wsu-found-message";
                caughtText = document.createElement("span");
                caught.appendChild(caughtText);
                marker.appendChild(badge);
                marker.appendChild(caught);
                container.appendChild(marker);
            }
            if (markerImage.getAttribute("src") !== record.icon) markerImage.setAttribute("src", record.icon);
            var centered = Math.abs(point.x - 427) <= 0.2827868852459016 * 427 &&
                Math.abs(point.y - 240) <= 0.503125 * 240;
            var fresh = found && justCaught === record.id;
            badge.style.display = found && !fresh ? "block" : "none";
            caught.style.display = fresh ? "block" : "none";
            if (found) {
                var scale = Number(record.scaleX || 1) * 1000 / Number(place.len);
                var offset = 115 * 30 / fov * (fresh ? 1 : scale * 0.5);
                badge.style.left = width / 2 + 59 + "px";
                badge.style.top = height / 2 + offset - 56 + "px";
                caught.style.left = width / 2 - 115 + "px";
                caught.style.top = height / 2 - offset + "px";
                var number = String(record.num == null ? Number(record.id) : record.num);
                if (!fresh && view.views.tv && view.views.tv.visible()) {
                    var tvRoot=view.getElement("tv");
                    if (tvRoot && tvRoot.ownerDocument) {
                        if (!tvMarker || tvMarker.parentNode!==tvRoot) {
                            tvMarker=tvRoot.ownerDocument.createElement("div");
                            tvMarker.className="wsu-found-number";
                            tvMarker.style.pointerEvents="none";
                            tvRoot.appendChild(tvMarker);
                        }
                        var flat=visibleEncounter(record,panoramaId,{yaw:camera.yaw,pitch:camera.pitch},fov,1280,720,bob);
                        if (flat) {
                            tvMarker.style.left=flat.x+90+"px";
                            tvMarker.style.top=flat.y+90+76.6*(scale*30/fov-1)+"px";
                            tvMarker.style.display="block";
                            if(tvMarker.textContent!==number)tvMarker.textContent=number;
                        }
                    }
                }
                if (badge.textContent !== number) {
                    badge.textContent = number;
                    caughtText.textContent = (localizedLabels(catalog).capture_label || "【mystery_number】").replace("【mystery_number】", number);
                }
            }
            markerPrompt.style.display = !found && (!fragment || warp) && centered ? "block" : "none";
            // The original template cancels sprite movement for the finder
            // brackets and anchors the instruction separately to the screen.
            markerPrompt.style.left = width / 2 + 427 - point.x + "px";
            markerPrompt.style.top = height / 2 + 240 - point.y + "px";
            var left = point.x - width / 2, top = point.y - height / 2;
            marker.style.left = left + "px";
            marker.style.top = top + "px";
            marker.style.width = width + "px";
            marker.style.height = height + "px";
            markerImage.style.webkitTransform = "rotate(" + rotation + "rad)";
            marker.style.display = "block";
            if (found || (fragment && !warp)) break;
            encounter = {id: record.id, x: point.x, y: point.y, width: width, height: height,
                rotation: rotation, promptRadius: centered ? 115 * 30 / fov : 0,
                fragment: fragment, link: record.link, stamp: record.stamp, number: record.num};
            break;
        }
    }

    function touch(x, y, storage, view) {
        if (global.WSU_ORIGINAL.originalMenus !== false) return false;
        if (!isFinite(x) || !isFinite(y)) return false;
        if (view && (!view.views.gp.visible() || view._xFlag || view._uiFlag || view._isTrainingMode))
            return false;
        if (capturing || (view && view._isTouchPanel)) return false;
        if (view) update(view, true);
        if (!encounter) return false;
        var dx = x - encounter.x;
        var dy = y - encounter.y;
        var sin = Math.sin(encounter.rotation);
        var cos = Math.cos(encounter.rotation);
        var insidePrompt = Math.abs(dx) <= encounter.promptRadius &&
            Math.abs(dy) <= encounter.promptRadius;
        var insideSprite = Math.abs(dx * cos + dy * sin) <= encounter.width / 2 &&
            Math.abs(dy * cos - dx * sin) <= encounter.height / 2;
        if (!encounter.promptRadius || (!insidePrompt && !insideSprite)) return false;
        if (encounter.fragment) {
            collectedFragments[encounter.id] = true;
            var link = encounter.link;
            var destination = link && catalog.records.filter(function (row) { return row.id === link; })[0];
            if (view) {
                var revision = panoramaRevision;
                capturing = encounter.id;
                closeFinder();
                view._dispatchSoundEvent2("warp-get");
                var moving = view._enumXFlag && view._enumXFlag.SV_MOVING;
                if (moving) {
                    view._setXFlag(moving);
                    releaseWarp = function () { view._removeXFlag(moving); releaseWarp=null; };
                }
                setTimeout(function () {
                    if (revision !== panoramaRevision) return;
                    if (releaseWarp) releaseWarp();
                    resetFinder();
                    if (marker) marker.style.display="none";
                    if (!destination || !view.views.gp.visible() || view._xFlag || view._uiFlag ||
                        view._isTrainingMode || global.WSU_ORIGINAL.originalMenus !== false) return;
                    var position = destination.latlng.split(",");
                    view.goToByPanoIdAndLatLng(destination.panoid,
                        new google.maps.LatLng(Number(position[0]), Number(position[1])));
                }, 600);
            }
            return true;
        }
        if (!discover(catalog, storage, encounter.id, panoramaId, new Date())) return false;
        completed[encounter.id] = true;
        justCaught = encounter.id;
        if (view) {
            view._dispatchSoundEvent2("treasure-get");
            var root = view.getElement("gp");
            var discoveryRevision = panoramaRevision;
            if (root && root.ownerDocument && root.appendChild) {
                capturing=encounter.id;
                closeFinder();
                setTimeout(function () {
                    if (discoveryRevision !== panoramaRevision) return;
                    resetFinder();
                    if (!view.views.gp.visible() ||
                            view._uiFlag || view._xFlag || global.WSU_ORIGINAL.originalMenus !== false) return;
                    var notice = root.ownerDocument.createElement("div");
                    notice.className = "wsu-traveler-confirmation";
                    var label = root.ownerDocument.createElement("span");
                    label.textContent = localizedLabels(catalog)["742"] || catalog["742"] || "You got a stamp!";
                    notice.appendChild(label);
                    var notices = [notice];
                    var tv = view.getElement("tv");
                    if (!tv || !view.views.tv || !view.views.tv.visible()) {
                        var map = global.document && global.document.getElementById("map-view");
                        tv = map && map.offsetWidth > 0 ? map : null;
                    }
                    if (tv) {
                        var tvNotice = tv.ownerDocument.importNode(notice, true);
                        tvNotice.className += " tv-stamp";
                        tv.appendChild(tvNotice);
                        notices.push(tvNotice);
                    }
                    root.appendChild(notice);
                    view._setXFlag(view._enumXFlag.NO_SV);
                    view._setUiFlag(view._enumUiFlag.NO_SV);
                    var dismiss = function () {
                        if (dismissNotice !== dismiss) return;
                        dismissNotice = null;
                        notices.forEach(function (element) {
                            if (element.parentNode) element.parentNode.removeChild(element);
                        });
                        view._removeXFlag(view._enumXFlag.NO_SV);
                        view._removeUiFlag(view._enumUiFlag.NO_SV);
                    };
                    dismissNotice = dismiss;
                    setTimeout(dismiss, 3000);
                }, 2000);
            }
        }
        return true;
    }

    global.WSU_RECORDS = {read: read, discover: discover, unread: unread, acknowledge: acknowledge,
        visibleEncounter: visibleEncounter, localizedLabels: localizedLabels,
        timedTravelersAnytime: timedTravelersAnytime, setTimedTravelersAnytime: setTimedTravelersAnytime,
        prepare: prepare, panorama: setPanorama, update: update, touch: touch};
}(window));
