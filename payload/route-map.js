/* Draw recovered route pins over the replacement map tile service. */
(function (window) {
    "use strict";
    var playback = null;
    var fittedMap = null;
    function isPlaybackMap(map) {
        return map.div.ownerDocument === window.document && map.div.parentNode && map.div.parentNode.id === "tv-div-map";
    }
    function point(value) { return new google.maps.LatLng(value.lat, value.lng); }
    function mercator(value) {
        var latitude = Math.max(-85, Math.min(85, value.lat)) * Math.PI / 180;
        return {x:(value.lng + 180) / 360, y:(1 - Math.log(Math.tan(latitude) + 1 / Math.cos(latitude)) / Math.PI) / 2};
    }
    function fit(map, path) {
        var first = mercator(path[0]), west = first.x, east = first.x, north = first.y, south = first.y;
        path.forEach(function (p) {
            var xy = mercator(p);
            xy.x = first.x + ((xy.x - first.x + 1.5) % 1 - 0.5);
            west = Math.min(west, xy.x); east = Math.max(east, xy.x);
            north = Math.min(north, xy.y); south = Math.max(south, xy.y);
        });
        var width = Math.max(100, map.div.clientWidth - 180), height = Math.max(100, map.div.clientHeight - 180);
        var scale = Math.min(width / Math.max(0.000001, east - west), height / Math.max(0.000001, south - north));
        map.setZoom(Math.max(2, Math.min(18, Math.floor(Math.log(scale / 256) / Math.LN2))));
        var v = Math.PI * (1 - north - south);
        map.setCenter(new google.maps.LatLng(Math.atan((Math.exp(v) - Math.exp(-v)) / 2) * 180 / Math.PI,
            ((west + east) * 180 + 360) % 360 - 180));
    }
    function layer(map) {
        if (map._routeLayer) return map._routeLayer;
        var doc = map.div.ownerDocument, root = doc.createElement("div");
        root.className = "route-map-overlay";
        root.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:hidden;";
        var canvas = doc.createElement("canvas");
        root.appendChild(canvas);
        var pins = ["drc_icon_rootSelect_1.png", "drc_icon_rootSelect_2.png"].map(function (file) {
            var image = doc.createElement("img");
            image.src = "img/route/select/" + file;
            image.style.cssText = "position:absolute;width:80px;height:61px;";
            root.appendChild(image); return image;
        });
        map.div.appendChild(root);
        var position = doc.createElement("img");
        position.src = "img/map/110-00_sv_icon_common01.png";
        position.style.cssText = "position:absolute;width:35px;height:35px;display:none;";
        root.appendChild(position);
        return map._routeLayer = {root:root, canvas:canvas, pins:pins, position:position, key:""};
    }
    function draw(map) {
        var data = map._routeData || (isPlaybackMap(map) && playback);
        if (!data) { if (map._routeLayer) map._routeLayer.root.style.display = "none"; return; }
        if (data === playback && map !== fittedMap) {
            fittedMap = map;
            data.previousZoom = map.getZoom();
            map._routeFitting = true;
            fit(map, data.path);
            map._routeFitting = false;
            var mapRoot = window.document.getElementById("map-view");
            if (mapRoot) mapRoot.classList.add("wsu-map-route-active");
        }
        var ui = layer(map), width = map.div.clientWidth, height = map.div.clientHeight;
        ui.root.style.display = "block";
        var key = [map.getCenter().toUrlValue(), map.getZoom(), width, height, data.revision].join("/");
        if (ui.key === key) return;
        ui.key = key;
        ui.canvas.width = width; ui.canvas.height = height;
        var projection = map.projection(), ctx = ui.canvas.getContext("2d");
        ctx.strokeStyle = "#e74666"; ctx.lineWidth = width > 900 ? 5 : 3;
        // NWF can fill a complex joined path as a polygon. Keep the segments independent.
        ctx.lineCap = "round";
        var previous;
        data.path.forEach(function (location) {
            var pixel = projection.fromLatLngToContainerPixel(point(location));
            if (previous && (pixel.x !== previous.x || pixel.y !== previous.y)) {
                ctx.beginPath();
                ctx.moveTo(previous.x, previous.y);
                ctx.lineTo(pixel.x, pixel.y);
                ctx.stroke();
            }
            previous = pixel;
        });
        if (data.position) {
            var cursor = projection.fromLatLngToContainerPixel(point(data.position));
            ui.position.style.display = "block";
            ui.position.style.left = (cursor.x - 17) + "px";
            ui.position.style.top = (cursor.y - 17) + "px";
        } else ui.position.style.display = "none";
        [data.path[0], data.path[data.path.length - 1]].forEach(function (location, index) {
            var pixel = projection.fromLatLngToContainerPixel(point(location));
            ui.pins[index].style.left = (pixel.x - 40) + "px";
            ui.pins[index].style.top = (pixel.y - 61) + "px";
        });
    }
    window.WSU_ROUTE_MAP = {
        create: function (element, center, zoom) {
            var map = new google.maps.Map(element, {center:point(center), zoom:zoom || 16, mapTypeId:"roadmap"});
            return map;
        },
        set: function (map, route) {
            map._routeData = route ? {path:route.path, revision:Date.now()} : null;
            if (route) fit(map, route.path);
            draw(map);
        },
        playback: function (route) {
            if (route) { playback = {path:route.path, revision:Date.now()}; return; }
            var finished = playback, map = fittedMap;
            playback = null; fittedMap = null;
            if (map && finished) {
                map.setZoom(finished.previousZoom);
                if (finished.position) map.setCenter(point(finished.position));
                draw(map);
            }
            var root = window.document.getElementById("map-view");
            if (root) root.classList.remove("wsu-map-route-active");
        },
        position: function (position) {
            if (!playback) return;
            playback.position = position;
            playback.revision++;
            if (fittedMap) draw(fittedMap);
        },
        retainCenter: function (map) { return playback && isPlaybackMap(map) && !map._routeFitting; },
        draw: draw,
        fit: fit
    };
}(window));
