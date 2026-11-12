(function (window) {
    "use strict";

    // The original encounter table is missing. Keep the approximate research
    // reconstruction out of the normal restoration build.
    if (window.WSU_ENABLE_TRAVELER_RECONSTRUCTION !== true) {
        window.WSU_TRAVELERS = {
            panorama: function () {}, update: function () {},
            touch: function () { return false; }, mountRecords: function () {}
        };
        return;
    }

    var panoId = "wh0K3pUCdcbN3F9yFSx8aw";
    var character = "img/sprite/chara/10_sky_camera.png";
    var stamp = "img/sprite/stamp/10_sky_camera_stamp.png";
    var saveKey = "wsu-revival.traveler.3";
    var width = 854;
    var height = 480;
    var active = false;
    var unlocked = false;
    var discoveryTime = 0;
    var revealUntil = 0;
    var marker;
    var bounds;

    try {
        var saved = window.localStorage.getItem(saveKey);
        discoveryTime = Number(saved) > 1 ? Number(saved) : 0;
        unlocked = saved === "1" || discoveryTime > 0;
    } catch (error) {
        // Storage is optional in some emulator browser sessions.
    }

    function hide() {
        bounds = null;
        if (marker && marker.style.display !== "none") marker.style.display = "none";
    }

    function makeMarker(container) {
        var doc = container.ownerDocument;
        var element = doc.createElement("div");
        element.style.cssText = "display:none;position:absolute;z-index:4;text-align:center;" +
            "pointer-events:none;box-sizing:border-box;border:2px solid white;" +
            "border-radius:8px;box-shadow:0 0 8px #244;color:white;";
        var image = doc.createElement("img");
        image.style.cssText = "display:block;width:100%;height:100%;";
        element.appendChild(image);
        var label = doc.createElement("span");
        label.style.cssText = "position:absolute;bottom:-17px;left:50%;white-space:nowrap;" +
            "-webkit-transform:translateX(-50%);padding:3px 10px;background:#247543;" +
            "border-radius:12px;font:bold 16px sans-serif;";
        element.appendChild(label);
        container.appendChild(element);
        return element;
    }

    function update(view) {
        var revealing = Date.now() < revealUntil;
        if (!active || (unlocked && !revealing) || !view.views.gp.visible() ||
                view._xFlag !== 0 || view._uiFlag !== 0 || view._isTrainingMode) {
            hide();
            return;
        }
        var model = view._model;
        var camera = model.getLookAt();
        var fov = model.getFov();
        if (!camera || !isFinite(camera.yaw) || !isFinite(camera.pitch) ||
                !isFinite(fov) || fov <= 0 || fov >= 90) {
            hide();
            return;
        }
        // Compass heading and elevation estimated from Nintendo's screenshot.
        // The native camera reports its angles in turns and zoom in degrees.
        var yaw = (160 / 360 - camera.yaw) * 2 * Math.PI;
        var elevation = -9 * Math.PI / 180;
        var pitch = -camera.pitch * 2 * Math.PI;
        var right = Math.cos(elevation) * Math.sin(yaw);
        var up = Math.sin(elevation);
        var front = Math.cos(elevation) * Math.cos(yaw);
        var depth = front * Math.cos(pitch) + up * Math.sin(pitch);
        if (depth <= 0) {
            hide();
            return;
        }
        up = up * Math.cos(pitch) - front * Math.sin(pitch);
        var roll = (camera.roll || 0) * 2 * Math.PI;
        var focal = (height / 2) / Math.tan(fov * Math.PI / 180);
        var x = width / 2 + focal * (right * Math.cos(roll) + up * Math.sin(roll)) / depth;
        var y = height / 2 - focal * (up * Math.cos(roll) - right * Math.sin(roll)) / depth;
        var size = Math.max(56, Math.min(156, focal * 0.24 / depth));
        var left = Math.round(x - size / 2);
        var top = Math.round(y - size / 2);
        if (left < 0 || top < 0 || left + size > width || top + size + 18 > height) {
            hide();
            return;
        }
        var root = view.getElement("gp");
        var container = root && root.querySelector("#sv-ui");
        if (!container) {
            hide();
            return;
        }
        if (!marker || marker.parentNode !== container) marker = makeMarker(container);
        var image = marker.firstChild;
        var label = marker.lastChild;
        var src = revealing ? stamp : character;
        if (image.getAttribute("src") !== src) image.setAttribute("src", src);
        var prompt = revealing ? "Stamp unlocked!" : "Touch!";
        if (label.textContent !== prompt) label.textContent = prompt;
        marker.style.width = marker.style.height = Math.round(size) + "px";
        marker.style.left = left + "px";
        marker.style.top = top + "px";
        marker.style.display = "block";
        bounds = revealing ? null : [left, top, left + size, top + size + 18];
    }

    function mountRecords(menu) {
        if (!menu) return;
        var existing = menu.querySelector("#wsu-traveler-records");
        if (existing) {
            existing.style.display = "none";
            return;
        }
        var doc = menu.ownerDocument;
        var open = doc.createElement("button");
        open.textContent = "Records";
        open.style.cssText = "position:absolute;left:30px;top:366px;z-index:6;" +
            "padding:4px 16px;color:#124638;background:white;border:2px solid #00ae98;border-radius:8px;";
        var panel = doc.createElement("div");
        panel.id = "wsu-traveler-records";
        panel.style.cssText = "display:none;position:absolute;left:0;top:0;width:100%;height:100%;" +
            "z-index:7;background:#f5faf8;color:#153a32;padding:26px;box-sizing:border-box;";
        var heading = doc.createElement("h2");
        heading.textContent = "Records";
        var close = doc.createElement("button");
        close.textContent = "Close";
        close.style.cssText = "position:absolute;right:26px;top:26px;";
        var entry = doc.createElement("p");
        var icon = doc.createElement("img");
        icon.alt = "Photographer stamp";
        icon.src = stamp;
        icon.style.cssText = "width:72px;height:72px;object-fit:contain;background:white;";
        var date = doc.createElement("p");
        panel.appendChild(heading);
        panel.appendChild(close);
        panel.appendChild(entry);
        panel.appendChild(icon);
        panel.appendChild(date);
        open.onclick = function () {
            entry.textContent = unlocked ? "No. 3 · Photographer · Discovered" : "No. 3 · Undiscovered";
            icon.style.display = unlocked ? "block" : "none";
            date.textContent = discoveryTime ? new Date(discoveryTime).toLocaleString() : "";
            panel.style.display = "block";
        };
        close.onclick = function () { panel.style.display = "none"; };
        menu.appendChild(open);
        menu.appendChild(panel);
    }

    window.WSU_TRAVELERS = {
        panorama: function (id) {
            active = id === panoId;
            if (!active) revealUntil = 0;
            hide();
        },
        update: update,
        touch: function (x, y) {
            if (!bounds || unlocked || !isFinite(x) || !isFinite(y) ||
                    x < bounds[0] || x > bounds[2] ||
                    y < bounds[1] || y > bounds[3]) return false;
            try {
                var foundAt = Date.now();
                window.localStorage.setItem(saveKey, String(foundAt));
            } catch (error) {
                // Consume the tap so a failed write cannot trigger a movement arrow.
                return true;
            }
            unlocked = true;
            discoveryTime = foundAt;
            revealUntil = Date.now() + 3200;
            bounds = null;
            return true;
        },
        mountRecords: mountRecords
    };
}(window));
