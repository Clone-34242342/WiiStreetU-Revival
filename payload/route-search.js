/* Route entry using the same Wii U software keyboard as place search. */
(function (window) {
    "use strict";

    var routeLabels = {
    "English": [
        "Recommended",
        "Enter a start and destination.",
        "Loading…",
        "Place not found.",
        "No route found.",
        "Street View is unavailable here.",
        "Choose a route",
        "Choose a starting point",
        "Choose a destination",
        "Choose a waypoint",
        "Enter a starting point",
        "Enter a waypoint",
        "Enter a destination",
        "Driving",
        "Walking",
        "This service cannot exclude highways or toll roads."
    ],
    "Japanese": [
        "おすすめ",
        "出発地と目的地を入力してください。",
        "読み込み中…",
        "場所が見つかりません。",
        "ルートが見つかりません。",
        "ここではストリートビューを利用できません。",
        "ルートを選択",
        "出発地を選択",
        "目的地を選択",
        "経由地を選択",
        "出発地を入力",
        "経由地を入力",
        "目的地を入力",
        "車",
        "徒歩",
        "このサービスでは高速道路や有料道路を除外できません。"
    ],
    "French": [
        "Recommandé",
        "Indiquez un départ et une destination.",
        "Chargement…",
        "Lieu introuvable.",
        "Aucun itinéraire trouvé.",
        "Street View indisponible ici.",
        "Choisir un itinéraire",
        "Choisir un départ",
        "Choisir une destination",
        "Choisir une étape",
        "Saisir le départ",
        "Saisir une étape",
        "Saisir la destination",
        "En voiture",
        "À pied",
        "Ce service ne peut pas éviter les autoroutes ou les péages."
    ],
    "German": [
        "Empfohlen",
        "Start und Ziel eingeben.",
        "Laden…",
        "Ort nicht gefunden.",
        "Keine Route gefunden.",
        "Street View ist hier nicht verfügbar.",
        "Route wählen",
        "Start wählen",
        "Ziel wählen",
        "Zwischenziel wählen",
        "Start eingeben",
        "Zwischenziel eingeben",
        "Ziel eingeben",
        "Mit dem Auto",
        "Zu Fuß",
        "Autobahnen und Mautstraßen können nicht ausgeschlossen werden."
    ],
    "Italian": [
        "Consigliato",
        "Inserisci partenza e destinazione.",
        "Caricamento…",
        "Luogo non trovato.",
        "Nessun percorso trovato.",
        "Street View non è disponibile qui.",
        "Scegli un percorso",
        "Scegli la partenza",
        "Scegli la destinazione",
        "Scegli una tappa",
        "Inserisci la partenza",
        "Inserisci una tappa",
        "Inserisci la destinazione",
        "In auto",
        "A piedi",
        "Il servizio non può escludere autostrade o pedaggi."
    ],
    "Spanish": [
        "Recomendado",
        "Introduce el origen y el destino.",
        "Cargando…",
        "No se encontró el lugar.",
        "No se encontró ninguna ruta.",
        "Street View no está disponible aquí.",
        "Elige una ruta",
        "Elige el origen",
        "Elige el destino",
        "Elige una parada",
        "Introduce el origen",
        "Introduce una parada",
        "Introduce el destino",
        "En coche",
        "A pie",
        "Este servicio no permite evitar autopistas ni peajes."
    ],
    "Dutch": [
        "Aanbevolen",
        "Voer een startpunt en bestemming in.",
        "Laden…",
        "Plaats niet gevonden.",
        "Geen route gevonden.",
        "Street View is hier niet beschikbaar.",
        "Kies een route",
        "Kies een startpunt",
        "Kies een bestemming",
        "Kies een tussenstop",
        "Voer een startpunt in",
        "Voer een tussenstop in",
        "Voer een bestemming in",
        "Met de auto",
        "Te voet",
        "Deze dienst kan snelwegen en tolwegen niet vermijden."
    ],
    "Portuguese": [
        "Recomendado",
        "Introduz a partida e o destino.",
        "A carregar…",
        "Local não encontrado.",
        "Não foi encontrado um percurso.",
        "Street View indisponível aqui.",
        "Escolhe um percurso",
        "Escolhe a partida",
        "Escolhe o destino",
        "Escolhe uma paragem",
        "Introduz a partida",
        "Introduz uma paragem",
        "Introduz o destino",
        "De carro",
        "A pé",
        "Este serviço não permite evitar autoestradas ou portagens."
    ],
    "Russian": [
        "Рекомендуем",
        "Укажите начало и конец маршрута.",
        "Загрузка…",
        "Место не найдено.",
        "Маршрут не найден.",
        "Здесь недоступен Просмотр улиц.",
        "Выберите маршрут",
        "Выберите точку старта",
        "Выберите пункт назначения",
        "Выберите остановку",
        "Введите точку старта",
        "Введите остановку",
        "Введите пункт назначения",
        "На машине",
        "Пешком",
        "Сервис не позволяет исключить автомагистрали и платные дороги."
    ]
};
    function labelFor(index) {
        var handler = window.gm && window.gm.util && window.gm.util.LocalizationHandler;
        var locale = handler && handler.getInstance().getLanguageName();
        return (routeLabels[(locale || "").split("_")[1]] || routeLabels.English)[index];
    }

    var form = null;
    var lastRoute = null;
    var resumeRoute = false, recommendedTrip = null;
    var historyKey = "wsu_route_history_v1";
    var historyLimit = 20;

    function historyEntries(state) {
        try {
            var entries = state.storage.loadJSON(historyKey, []);
            return Array.isArray(entries) ? entries.filter(function (entry) {
                return entry && (entry.mode === "walking" || entry.mode === "driving") &&
                    Array.isArray(entry.stops) && entry.stops.length === 5 &&
                    entry.stops[0] && entry.stops[4] && entry.stops.every(function (stop) {
                        return stop === null || (stop && typeof stop.query === "string" &&
                            typeof stop.name === "string" && typeof stop.lat === "number" &&
                            typeof stop.lng === "number" && Math.abs(stop.lat) <= 90 && Math.abs(stop.lng) <= 180);
                    });
            }).slice(0, historyLimit) : [];
        } catch (error) {
            return [];
        }
    }

    function remember(state, fields, mode, points, meters) {
        var index = 0;
        var stops = Array.prototype.map.call(fields, function (field) {
            var query = field.getAttribute("data-value");
            if (!query) return null;
            var point = points[index++];
            return {query:query, name:point.name || query, lat:point.lat, lng:point.lng};
        });
        function identity(entry) {
            return JSON.stringify([entry.mode, entry.stops.map(function (stop) {
                return stop && [stop.lat, stop.lng];
            })]);
        }
        var item = {mode:mode, stops:stops, meters:meters};
        var key = identity(item);
        var entries = historyEntries(state).filter(function (entry) { return identity(entry) !== key; });
        entries.unshift(item);
        try { state.storage.saveJSON(historyKey, entries.slice(0, historyLimit)); }
        catch (error) { /* A full save must not stop playback. */ }
    }

    function showHistory(state, fields) {
        if (state.keyboard || state.searching) return;
        var panel = state.history;
        var list = panel.querySelector(".wsu-route-history-list");
        list.textContent = "";
        var recommended = window.WSU_ORIGINAL && window.WSU_ORIGINAL.originalMenus === false
            ? window.WSU_RECOMMENDED_ROUTES || [] : [];
        var entries = window.WSU_ROUTE_SEARCH.hasTabs ? historyEntries(state) : recommended.concat(historyEntries(state));
        var mode = state.element.querySelector(".wsu-route-mode");
        panel.querySelector(".wsu-route-history-empty").style.display = entries.length ? "none" : "block";
        entries.forEach(function (entry) {
            var button = state.element.ownerDocument.createElement("button");
            button.type = "button";
            button.className = "search-route-history-button";
            button.textContent = entry.name ? labelFor(0) + " · " + entry.name : entry.stops[0].name + " → " + entry.stops[4].name + " · " +
                mode.querySelector('option[value="' + entry.mode + '"]').textContent +
                (typeof entry.meters === "number" && isFinite(entry.meters) ?
                    " · " + (entry.meters / 1000).toFixed(1) + " km" : "");
            button.onclick = function () {
                if (form !== state || panel.style.display !== "block") return;
                entry.stops.forEach(function (stop, index) {
                    var field = fields[index];
                    field.routePlace = stop;
                    if (index > 0 && index < 4) field.parentNode.style.display = stop ? "block" : "none";
                    field.setAttribute("data-value", stop ? stop.query : "");
                    field.textContent = stop ? stop.name : field.getAttribute("data-placeholder");
                });
                mode.value = entry.mode;
                panel.style.display = "none";
                message(state, "");
            };
            list.appendChild(button);
        });
        panel.style.display = "block";
    }

    function message(state, key) {
        var status = state.element.querySelector(".wsu-route-message");
        var messages = {required:labelFor(1), searching:labelFor(2), "no-place":labelFor(3), "no-route":labelFor(4), "no-panoramas":labelFor(5)};
        status.textContent = key ? messages[key] || "" : "";
    }

    function edit(state, field, keyboard) {
        if (state.keyboard || state.searching) return;
        var software = nwf.input.SoftwareKeyboard;
        state.keyboard = keyboard;
        var value = field.getAttribute("data-value") || "";
        function finish(text) {
            if (form !== state || state.keyboard !== keyboard) return;
            state.keyboard = null;
            if (typeof text !== "string") return;
            var query = text.replace(/^\s+|\s+$/g, "");
            field.routePlace = null;
            field.setAttribute("data-value", query);
            field.textContent = query || field.getAttribute("data-placeholder");
        }
        var accepted = keyboard.invoke(function (event) {
            if (form !== state || state.keyboard !== keyboard) return;
            if (event.user_select === software.USER_CANCEL) {
                finish(null);
            } else if (event.user_select === software.USER_OK) {
                var fallback = event.str;
                var exact = window.WSU_ORIGINAL.keyboard;
                if (exact) exact(function (text) { finish(typeof text === "string" ? text : fallback); });
                else finish(fallback);
            }
        }, {text:value, prediction:true, mode:software.MODE_FULL,
            display:software.DISPLAY_GAMEPAD_0, invalid_chars:1});
        if (!accepted) {
            // SwkbdUtil leaves its open flag set when the native invoke throws.
            // Dismiss that failed invocation before allowing another edit.
            keyboard.dismiss(software.DISMISS_CANCEL);
            state.keyboard = null;
        }
    }

    function locate(query, callback) {
        var coordinates = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(query);
        if (coordinates) {
            var lat = Number(coordinates[1]), lng = Number(coordinates[2]);
            callback(Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [{lat:lat, lng:lng}] : []);
            return;
        }
        window.WSU_ORIGINAL.search(query, callback);
    }

    function clearResults(state) {
        state.results.style.display = "none";
        state.resultsList.textContent = "";
        state.resultButtons = [];
    }

    function selectResult(state, index) {
        state.selectedResult = (index + state.resultButtons.length) % state.resultButtons.length;
        state.resultButtons.forEach(function (button, position) {
            button.setAttribute("aria-current", position === state.selectedResult ? "true" : "false");
        });
    }

    function choosePlace(state, field, places, next) {

        places.forEach(function (place) {
            var button = state.element.ownerDocument.createElement("button");
            button.type = "button";
            button.className = "search-route-history-button";
            button.textContent = place.name;
            button.onclick = function () {
                if (form !== state || state.results.style.display !== "block") return;
                clearResults(state);
                field.routePlace = place;
                field.textContent = place.name;
                next(place);
            };
            state.resultsList.appendChild(button);
            state.resultButtons.push(button);
        });
        selectResult(state, 0);
        state.results.style.display = "block";
    }

    function picker(state, field, route) {
        state.searching = false;
        state.picking = field;
        state.route = route || null;
        state.picker.classList[field === 4 ? "add" : "remove"]("wsu-route-pick-goal");
        state.picker.style.display = "block";
        var doc = state.element.ownerDocument;
        var canvas = state.picker.querySelector(".gamePad-div-map");
        if (!state.map) {
            state.map = window.WSU_ROUTE_MAP.create(canvas, state.origin, 16);
            var tv = state.tv = window.document.createElement("div");
            tv.className = "wsu-route-tv-map";
            window.document.body.appendChild(tv);
            state.tvMap = window.WSU_ROUTE_MAP.create(tv, state.origin, 16);
            var dragging = null;
            canvas.onmousedown = function (event) { dragging = {x:event.clientX, y:event.clientY}; };
            canvas.onmousemove = function (event) {
                if (!dragging) return;
                pan(state, dragging.x - event.clientX, dragging.y - event.clientY);
                dragging = {x:event.clientX, y:event.clientY};
            };
            canvas.onmouseup = canvas.onmouseleave = function () { dragging = null; };
            google.maps.event.addListener(state.map, "idle", function () { preview(state); });
        }
        state.tv.style.display = "block";
        var zoom = state.picker.querySelector(".zoom-level-ui");
        zoom.parentNode.style.display = route ? "none" : "block";
        zoom.querySelector(".map-plus-button").onclick = function () { state.map.setZoom(Math.min(20,state.map.getZoom()+1)); pan(state,0,0); };
        zoom.querySelector(".map-minus-button").onclick = function () { state.map.setZoom(Math.max(2,state.map.getZoom()-1)); pan(state,0,0); };
        state.picker.querySelector("#map-search-route-history").onclick = function () {
            state.picker.style.display = "none";
            state.tv.style.display = "none";
            showHistory(state, state.fields);
        };
        var title = state.picker.querySelector("#map-search-route-title");
        title.style.display = "block";
        title.querySelector("li:last-child").textContent = route ? labelFor(6) :
            field === 0 ? labelFor(7) : field === 4 ? labelFor(8) : labelFor(9);
        var previewPanel = state.picker.querySelector("#map-search-route-preview");
        previewPanel.style.display = route ? "none" : "block";
        previewPanel.onclick = function () { confirmPicker(state); };
        state.picker.querySelector("#map-search-route-place-button").style.display = route ? "none" : "block";
        state.picker.querySelector("#map-search-route-place-button").onclick = function () {
            state.picker.style.display = "none";
            edit(state, state.fields[field], state.softwareKeyboard);
        };
        var decide = state.picker.querySelector("#map-search-route-decide");
        decide.style.display = route ? "block" : "none";
        decide.onclick = function () { startRoute(state); };
        state.picker.querySelector("#map-search-close-button").onclick = function () {
            state.picker.style.display = "none";
            state.tv.style.display = "none";
        };
        state.picker.querySelector("#map-search-route-distance").style.display = route ? "block" : "none";
        state.picker.querySelector("#map-search-route-distance").textContent = route ? (route.meters / 1000).toFixed(2) + " km" : "";
        state.picker.querySelector("#map-search-route-alter").style.display = route ? "block" : "none";
        var list = state.picker.querySelector("#map-search-route-alter-list");
        list.textContent = "";
        if (route) {
            state.alternatives = [route].concat(route.alternatives || []);
            state.alternatives.forEach(function (choice, index) {
                var item = doc.createElement("li");
                item.className = "map-search-route-alter-item";
                item.textContent = String(index + 1);
                item.onclick = function () {
                    state.route = choice;
                    Array.prototype.forEach.call(list.children, function (button) {
                        button.classList[button === item ? "add" : "remove"]("map-search-route-alter-selected");
                    });
                    window.WSU_ROUTE_MAP.set(state.map, choice);
                    window.WSU_ROUTE_MAP.set(state.tvMap, choice);
                    state.picker.querySelector("#map-search-route-distance").textContent = (choice.meters / 1000).toFixed(2) + " km";
                };
                list.appendChild(item);
                if (index === 0) item.onclick();
            });
        } else {
            window.WSU_ROUTE_MAP.set(state.map, null);
            window.WSU_ROUTE_MAP.set(state.tvMap, null);
            var location = state.fields[field].routePlace || state.origin;
            state.map.setCenter(new google.maps.LatLng(location.lat, location.lng));
            state.tvMap.setCenter(state.map.getCenter());
            preview(state);
        }
    }

    function pan(state, x, y) {
        state.map.panBy(x, y);
        state.tvMap.setCenter(state.map.getCenter());
        state.tvMap.setZoom(state.map.getZoom());
    }

    function preview(state) {
        if (form !== state || state.route || state.picker.style.display !== "block") return;
        var center = state.map.getCenter(), key = center.toUrlValue();
        state.previewKey = key;
        var label = state.picker.querySelector(".map-search-route-preview-label");
        label.style.display = "none";
        var image = state.picker.querySelector(".map-search-route-preview-image");
        image.style.display = "none";
        state.pickerSpot = null;
        window.WSU_ORIGINAL.routePanorama({lat:center.lat(), lng:center.lng()}, 100, function (spot) {
            if (form !== state || state.previewKey !== key || state.route) return;
            state.pickerSpot = spot;
            if (!spot) return;
            window.WSU_ORIGINAL.preview({panoidsv:spot.panoId, latsv:spot.lat, lngsv:spot.lng,
                yawsv:0, width:160, height:100}, function (src) {
                if (form !== state || state.previewKey !== key || !src) return;
                image.src = src;
                image.style.display = "block";
                label.style.display = "block";
            });
        });
    }

    function confirmPicker(state) {
        if (state.route) { startRoute(state); return; }
        var spot = state.pickerSpot;
        if (!spot) { message(state, "no-panoramas"); return; }
        var field = state.fields[state.picking];
        var name = spot.name || spot.lat.toFixed(5) + ", " + spot.lng.toFixed(5);
        field.routePlace = {lat:spot.lat, lng:spot.lng, name:name};
        field.setAttribute("data-value", name);
        field.textContent = name;
        state.origin = field.routePlace;
        if (state.picking === 0 && !state.fields[4].routePlace) picker(state, 4);
        else {
            state.picker.style.display = "none";
            state.tv.style.display = "none";
        }
    }

    function startRoute(state) {
        if (state.searching || !state.route) return;
        state.searching = true;
        message(state, "searching");
        state.route.presentSummary = true;
        state.route.stops = state.points;
        window.WSU_ROUTE_PLAYBACK.start(state.route, state.menu, function (found) {
            if (form !== state) return;
            if (found) {
                remember(state, state.fields, state.route.mode, state.points, state.route.meters);
                lastRoute = {route:state.route, points:state.points, fields:state.fields.map(function (field) {
                    return {value:field.getAttribute("data-value"), name:field.textContent, place:field.routePlace};
                })};
                close(false);
            } else {
                state.searching = false;
                message(state, "no-panoramas");
            }
        });
    }

    function bindOriginal(state, keyboard) {
        var element = state.element;
        var panels = element.children;
        state.history = panels[1];
        state.history.classList.add("wsu-route-history");
        state.history.querySelector("#search-route-history-list").classList.add("wsu-route-history-list");
        state.history.querySelector("#y-close-button").classList.add("wsu-route-history-back");
        var empty = element.ownerDocument.createElement("p");
        empty.className = "wsu-route-history-empty";
        empty.textContent = "";
        state.history.appendChild(empty);
        state.picker = element.querySelector(".wsu-route-picker");
        state.fields = [];
        var labels = [labelFor(10), labelFor(11), labelFor(11), labelFor(11), labelFor(12)];
        Array.prototype.forEach.call(element.querySelectorAll(".search-route-item"), function (row, index) {
            var field = row.querySelector(".search-route-text");
            field.classList.add("wsu-route-field");
            field.setAttribute("data-placeholder", labels[index]);
            field.textContent = labels[index];
            state.fields.push(field);
            row.onclick = function () { edit(state, field, keyboard); };
            row.querySelector(".search-route-pin-icon").onclick = function (event) {
                event.stopPropagation(); picker(state, index);
            };
            row.querySelector(".search-route-remove").onclick = function (event) {
                event.stopPropagation(); field.routePlace = null;
                field.setAttribute("data-value", ""); field.textContent = labels[index];
                if (index > 0 && index < 4) row.style.display = "none";
            };
            if (index > 0 && index < 4) row.style.display = "none";
        });
        element.querySelector(".search-route-add").onclick = function () {
            for (var i = 1; i < 4; i++) {
                if (state.fields[i].parentNode.style.display === "none") {
                    state.fields[i].parentNode.style.display = "block"; return;
                }
            }
        };
        element.querySelector("#search-route-button").classList.add("wsu-route-find");
        element.querySelector("#search-route-back").classList.add("wsu-route-back");
        element.querySelector("#search-route-history").classList.add("wsu-route-history-open");
        var mode = element.ownerDocument.createElement("select");
        mode.className = "wsu-route-mode";
        mode.style.display = "none";
        mode.innerHTML = '<option value="driving">' + labelFor(13) + '</option><option value="walking">' + labelFor(14) + '</option>';
        element.appendChild(mode);
        ["driving", "walking"].forEach(function (name) {
            element.querySelector("#search-route-travel-" + name).onclick = function () {
                mode.value = name;
                element.querySelector("#search-route-option-list").style.display = name === "driving" ? "block" : "none";
                ["driving", "walking"].forEach(function (choice) {
                    element.querySelector("#search-route-travel-" + choice).classList[name === choice ? "add" : "remove"]("search-route-travel-selected");
                });
            };
        });
        element.querySelector("#search-route-travel-driving").onclick();
        Array.prototype.forEach.call(element.querySelectorAll(".search-route-option"), function (option) {
            option.onclick = function () {
                option.classList.toggle("search-route-option-selected");
            };
        });
        element.querySelector("#search-route-y").onclick = function () { close(true); };
        state.history.style.display = "none";
    }

    function submit(state) {
        if (state.keyboard || state.searching) return;
        var fields = state.element.querySelectorAll(".wsu-route-field");
        var start = fields[0].getAttribute("data-value");
        var destination = fields[fields.length - 1].getAttribute("data-value");
        if (state.element.querySelector(".search-route-option-selected")) {
            state.element.querySelector(".wsu-route-message").textContent = labelFor(15);
            return;
        }
        if (!start || !destination) { message(state, "required"); return; }
        var stops = Array.prototype.filter.call(fields, function (field) {
            return field.getAttribute("data-value");
        });
        var mode = state.element.querySelector(".wsu-route-mode").value;
        var points = [];
        state.searching = true;
        message(state, "searching");

        function fail(key) {
            if (form !== state) return;
            state.searching = false;
            message(state, key);
        }

        function append(point) {
            points.push(point);
            resolve();
        }

        function resolve() {
            if (form !== state) return;
            if (points.length === stops.length) {
                window.WSU_ORIGINAL.directions(mode, points, function (route) {
                    if (form !== state) return;
                    if (!route) { fail("no-route"); return; }
                    message(state, "");
                    state.points = points;
                    picker(state, null, route);
                });
                return;
            }
            var field = stops[points.length];
            if (field.routePlace) { append(field.routePlace); return; }
            locate(field.getAttribute("data-value"), function (places) {
                if (form !== state) return;
                if (!places.length) { fail("no-place"); return; }
                if (places.length === 1) append(places[0]);
                else choosePlace(state, field, places, append);
            });
        }

        resolve();
    }

    function close(cancelPlayback) {
        var state = form;
        if (!state) return;
        form = null;
        if (state.keyboard) state.keyboard.dismiss(nwf.input.SoftwareKeyboard.DISMISS_CANCEL);
        clearResults(state);
        state.history.style.display = "none";
        state.element.style.display = "none";
        if (state.map) state.map.dispose();
        if (state.tvMap) state.tvMap.dispose();
        if (state.tv && state.tv.parentNode) state.tv.parentNode.removeChild(state.tv);
        if (cancelPlayback) state.menu._dispatchSoundEvent2("main", true);
        if (cancelPlayback) window.WSU_ROUTE_PLAYBACK.stop();
    }

    window.WSU_ROUTE_SEARCH = {
        show: function (menu, keyboard, storage) {
            if (form) return;
            var root = menu.getElement("gp");
            var element = root && root.querySelector(".wsu-route-form");
            if (!element) return;
            if (element._routeTemplate) element.innerHTML = element._routeTemplate;
            else element._routeTemplate = element.innerHTML;
            var results = element.querySelector(".wsu-route-results");
            var state = form = {menu:menu, element:element, keyboard:null, searching:false,
                results:results, resultsList:results.querySelector(".wsu-route-result-list"), resultButtons:[],
                storage:storage, origin:menu.routeOrigin && isFinite(menu.routeOrigin.lat) && isFinite(menu.routeOrigin.lng) ? menu.routeOrigin : {lat:35.68, lng:139.76}, softwareKeyboard:keyboard};
            bindOriginal(state, keyboard);
            function back() {
                if (state.results.style.display === "block") {
                    clearResults(state);
                    state.searching = false;
                    message(state, "");
                } else if (state.history.style.display === "block") {
                    state.history.style.display = "none";
                } else if (state.picker.style.display === "block") {
                    state.picker.style.display = "none"; if (state.tv) state.tv.style.display = "none";
                } else close(true);
            }
            state.back = back;
            var fields = element.querySelectorAll(".wsu-route-field");
            Array.prototype.forEach.call(fields, function (field) {
                field.onclick = function () { edit(state, field, keyboard); };
            });
            element.querySelector(".wsu-route-find").onclick = function () { submit(state); };
            element.querySelector(".wsu-route-back").onclick = back;
            element.querySelector(".wsu-route-history-open").onclick = function () { showHistory(state, fields); };
            state.history.querySelector(".wsu-route-history-back").onclick = back;
            results.querySelector(".wsu-route-results-back").onclick = back;
            message(state, "");
            element.style.display = "block";
            menu._dispatchSoundEvent2("route-settings", true);
            if (recommendedTrip) {
                var trip = recommendedTrip;
                recommendedTrip = null;
                trip.stops.forEach(function (stop, index) {
                    if (!stop) return;
                    var field = state.fields[index];
                    field.routePlace = stop;
                    field.parentNode.style.display = "block";
                    field.setAttribute("data-value", stop.query);
                    field.textContent = stop.name;
                });
                element.querySelector("#search-route-travel-" + trip.mode).onclick();
                submit(state);
            } else if (resumeRoute && lastRoute) {
                resumeRoute = false;
                state.points = lastRoute.points;
                lastRoute.fields.forEach(function (saved, index) {
                    var field = state.fields[index];
                    if (!saved.value) return;
                    field.setAttribute("data-value", saved.value); field.textContent = saved.name;
                    field.routePlace = saved.place; field.parentNode.style.display = "block";
                });
                picker(state, null, lastRoute.route);
            } else picker(state, 0);
        },
        button: function (button) {
            if (!form) return false;
            var keys = nwf.input.ControllerButton;
            if (!form.keyboard) {
                if (form.picker.style.display === "block") {
                    if (button === keys.GAMEPAD_A) confirmPicker(form);
                    if (button === keys.GAMEPAD_PLUS) { form.map.setZoom(Math.min(20, form.map.getZoom()+1)); pan(form,0,0); }
                    if (button === keys.GAMEPAD_MINUS) { form.map.setZoom(Math.max(2, form.map.getZoom()-1)); pan(form,0,0); }
                    if (button === keys.GAMEPAD_LEFT) pan(form,-50,0);
                    if (button === keys.GAMEPAD_RIGHT) pan(form,50,0);
                    if (button === keys.GAMEPAD_UP) pan(form,0,-50);
                    if (button === keys.GAMEPAD_DOWN) pan(form,0,50);
                } else if (form.resultButtons.length) {
                    if (button === keys.GAMEPAD_A) form.resultButtons[form.selectedResult].onclick();
                    if (button === keys.GAMEPAD_UP) selectResult(form, form.selectedResult - 1);
                    if (button === keys.GAMEPAD_DOWN) selectResult(form, form.selectedResult + 1);
                } else if (button === keys.GAMEPAD_A && form.history.style.display !== "block") submit(form);
                if (button === keys.GAMEPAD_B) form.back();
            }
            return true;
        },
        stick: function (left) {
            if (!form || form.keyboard || form.picker.style.display !== "block") return;
            if (Math.abs(left.movementX) > 0.15 || Math.abs(left.movementY) > 0.15)
                pan(form,left.movementX*10,left.movementY*10);
        },
        resume: function () { resumeRoute = true; },
        recommend: function (trip) { recommendedTrip = trip; resumeRoute = false; },
        reopen: function (menu) { if (recommendedTrip || resumeRoute) menu.onClickRoute(); },
        hide: function () { close(true); }
    };
}(window));
