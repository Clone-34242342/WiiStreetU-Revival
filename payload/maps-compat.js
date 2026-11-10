/* Compatibility for the obsolete Google Maps v3 JavaScript interface. */
(function (global) {
    function noop() {}
    // Keep Nintendo's URL builders in charge of preview framing and dimensions.
    function previewParameters(url,panoId){
        function param(name){
            var match=new RegExp("[?&]"+name+"=([^&]+)").exec(url);
            return match?decodeURIComponent(match[1]):"";
        }
        var point=(param("ll")||param("location")).split(",");
        var size=param("size").split("x");
        var width=Number(param("w")||size[0]), height=Number(param("h")||size[1]);
        if(!width||!height||point.length!==2)return null;
        return {
            panoidsv:panoId||param("panoid"),latsv:Number(point[0]),lngsv:Number(point[1]),
            yawsv:Number(param("yaw")||param("heading")),pitch:Number(param("pitch")),
            width:width,height:height,radius:Math.max(1,Number(param("radius")||50))
        };
    }
    global.WSU_CACHED_PREVIEW_URL=function(url,panoId){
        var spot=previewParameters(url,panoId);
        return spot&&global.WSU_ORIGINAL.cachedPreview?global.WSU_ORIGINAL.cachedPreview(spot):null;
    };
    global.WSU_PREVIEW_URL=function(url,panoId,callback){
        var spot=previewParameters(url,panoId);
        if(!spot){callback(null);return;}
        global.WSU_ORIGINAL.preview(spot,callback);
    };
    global.WSU_STATIC_MAP=function(center,zoom,width,height,callback){
        var bridge=global.WSU_ORIGINAL, world=Math.pow(2,zoom)*256;
        var lat=Math.max(-85.051,Math.min(85.051,center.lat()))*Math.PI/180;
        var lon=(center.lng()+540)%360-180;
        var left=Math.round((lon+180)*world/360-width/2);
        var top=Math.round((1-Math.log(Math.tan(lat)+1/Math.cos(lat))/Math.PI)*world/2-height/2);
        var x=Math.floor(left/256), y=Math.floor(top/256);
        var nx=Math.ceil((left+width)/256)-x, ny=Math.ceil((top+height)/256)-y;
        var viewport={x:left-x*256,y:top-y*256,width:width,height:height};
        bridge.map(zoom,x,y,nx,ny,"m",function(src,credit,cropped){
            if(!src){callback(null);return;}
            if(cropped){callback(src,credit);return;}
            var image=new global.Image();
            image.onerror=function(){callback(null);};
            image.onload=function(){
                var result=null;
                try{
                    var canvas=global.document.createElement("canvas");
                    canvas.width=width;canvas.height=height;
                    var ctx=canvas.getContext("2d");
                    ctx.drawImage(image,x*256-left,y*256-top);
                    result=canvas.toDataURL("image/jpeg",0.85);
                }catch(error){}
                callback(result,credit);
            };
            image.src=src;
        },viewport);
    };

    function Point(x,y) { this.x=Number(x);this.y=Number(y); }
    function LatLng(lat,lng) { this._lat=Number(lat);this._lng=Number(lng); }
    LatLng.prototype.lat=function(){return this._lat;};
    LatLng.prototype.lng=function(){return this._lng;};
    LatLng.prototype.toUrlValue=function(){return this._lat.toFixed(6)+","+this._lng.toFixed(6);};
    LatLng.prototype.toString=LatLng.prototype.toUrlValue;
    LatLng.prototype.equals=function(p){return !!p&&p.lat()===this._lat&&p.lng()===this._lng;};
    function trigger(o,n,data) {
        var a=o&&o._listeners&&o._listeners[n];
        if (a) { a=a.slice();for(var i=0;i<a.length;++i) if(a[i].fn) a[i].fn.call(o,data); }
    }
    function add(o,n,f) {
        if(!o._listeners)o._listeners={};
        var a=o._listeners[n]||(o._listeners[n]=[]), h={fn:f};
        a.push(h); return h;
    }
    var event={addListener:add,addDomListener:function(o,n,f){o.addEventListener(n,f,false);return {fn:f};},trigger:trigger,
        addListenerOnce:function(o,n,f){var h=add(o,n,function(x){h.fn=null;f(x);});return h;},
        removeListener:function(h){if(h)h.fn=null;},clearListeners:function(o,n){if(o._listeners)delete o._listeners[n];},
        clearInstanceListeners:function(o){o._listeners={};}};
    function Map(div,opt) {
        var o=this;
        o.div=div;o._center=opt.center||new LatLng(0,0);o._zoom=opt.zoom||5;o._mapType=opt.mapTypeId||"roadmap";o._heading=0;
        o.controls={1:{push:function(node){div.appendChild(node);return 1;}}};
        var pane=div.ownerDocument.createElement("div");pane.style.cssText="position:absolute;inset:0;left:0;top:0;width:100%;height:100%;background:#d8e8e7;pointer-events:none;";div.insertBefore(pane,div.firstChild);
        o.pane=pane;
        var tiles=o._mapImage=div.ownerDocument.createElement("img");
        tiles.style.cssText="position:absolute;top:0;left:0;display:none;pointer-events:none;";
        pane.style.overflow="hidden";
        pane.appendChild(tiles);
        var credit=div.ownerDocument.createElement("div");
        credit.textContent="Google Maps";
        credit.style.cssText="position:absolute;right:6px;bottom:4px;max-width:95%;background:#fff;color:#345;font:13px sans-serif;padding:2px 5px;pointer-events:none";
        pane.appendChild(credit);
        o._mapCredit=credit;
        o._mapCredit.style.display="none";
        setInterval(function(){
            if(!div.parentNode||!div.offsetWidth||!div.offsetHeight)return;
            if(o._weatherLayer)o._weatherLayer.refresh();
            o.redraw();
        },350);
        div.addEventListener("click",function(e){var r=div.getBoundingClientRect();trigger(o,"click",{latLng:o.projection().fromContainerPixelToLatLng(new Point(e.clientX-r.left,e.clientY-r.top)),pixel:new Point(e.clientX-r.left,e.clientY-r.top)});},false);
        setTimeout(function(){trigger(o,"tilesloaded");},0);
        o._scheduleIdle();
    }
    Map.prototype.getDiv=function(){return this.div;};
    Map.prototype.getCenter=function(){return this._center;};
    Map.prototype._scheduleIdle=function(){
        var map=this;
        clearTimeout(map._idleTimer);
        // Nintendo looks up the panorama and saves the map center on idle.
        // Let a continuous stick pan settle before firing that event.
        map._idleTimer=setTimeout(function(){trigger(map,"idle");},180);
    };
    Map.prototype.setCenter=function(p){
        if(this._center.equals(p))return;
        this._center=p;
        this.redraw();
        trigger(this,"center_changed");
        this._scheduleIdle();
    };
    Map.prototype.panTo=Map.prototype.setCenter;
    Map.prototype.panBy=function(x,y){this.setCenter(this.projection().fromContainerPixelToLatLng(new Point(this.div.clientWidth/2+x,this.div.clientHeight/2+y)));};
    Map.prototype.getZoom=function(){return this._zoom;};
    Map.prototype.setZoom=function(z){
        if(this._zoom===z)return;
        this._zoom=z;
        this.redraw();
        trigger(this,"zoom_changed");
        this._scheduleIdle();
    };
    Map.prototype.getHeading=function(){return this._heading;};
    Map.prototype.setHeading=function(n){this._heading=n;};
    Map.prototype.getTilt=function(){return 0;};
    Map.prototype.setTilt=noop;Map.prototype.setOptions=noop;Map.prototype.setStreetView=noop;
    Map.prototype.getMapTypeId=function(){return this._mapType;};
    Map.prototype.setMapTypeId=function(t){
        if(this._mapType!==t){
            this._roadTag=null;
            this._satelliteTag=null;
        }
        this._mapType=t;
        this.redraw();
        trigger(this,"maptypeid_changed");
    };
    Map.prototype._drawTileGrid=function(kind,z,l,t,w,h){
        var map=this, doc=map.div.ownerDocument, guide=kind==="guide", satellite=kind==="satellite";
        var layerKey="_"+kind+"Layer", tilesKey="_"+kind+"Tiles", tagKey="_"+kind+"Tag";
        var sourceZoom=guide?17:z, size=256*Math.pow(2,z-sourceZoom);
        var croppedRaster=satellite||kind==="road"&&z>19;
        var x=Math.floor(l/size), y=Math.floor(t/size);
        var right=Math.ceil((l+w)/size), bottom=Math.ceil((t+h)/size);
        if(!map[layerKey]){
            map[layerKey]=doc.createElement("div");
            map[layerKey].style.cssText="position:absolute;top:0;left:0;pointer-events:none;";
            map.pane.insertBefore(map[layerKey],!guide&&map._guideLayer?map._guideLayer:map._mapCredit);
        }
        var surface=map[layerKey];
        surface.style.display="block";
        surface.style.webkitTransform="translate("+Math.round(x*size-l)+"px,"+Math.round(y*size-t)+"px)";
        var tag=[z,x,y,right,bottom].join("/");
        if(tag===map[tagKey])return;
        map[tagKey]=tag;
        if(kind==="road"&&global.WSU_TRACE&&Date.now()-(map._roadTraceTime||0)>750){
            map._roadTraceTime=Date.now();
            global.WSU_TRACE.event("road-grid",[z,x,y,right-x,bottom-y]);
        }
        var old=map[tilesKey]||{}, visible={}, count=Math.pow(2,sourceZoom), needed=[];
        var centerX=(l+w/2)/size, centerY=(t+h/2)/size;
        map[tilesKey]=visible;
        for(var row=Math.max(0,y);row<Math.min(count,bottom);row++){
            for(var col=x;col<right;col++){
                var key=[sourceZoom,col,row].join("/");
                var tile=visible[key]=old[key]||(guide?createCoverageTile(doc):doc.createElement(croppedRaster?"div":"img"));
                tile.style.cssText="position:absolute;overflow:"+(guide?"visible":"hidden")+";width:"+size+"px;height:"+size+"px;left:"+((col-x)*size)+"px;top:"+((row-y)*size)+"px;";
                if(guide)tile.style.visibility=tile._coverageVisible?"visible":"hidden";
                if(!old[key]){
                    surface.appendChild(tile);
                }
                if(guide&&tile._gridData&&tile._gridSize!==size)paintCoverage(tile,tile._gridData,size);
                tile._gridSize=size;
                var dx=col+.5-centerX, dy=row+.5-centerY;
                tile._gridDistance=dx*dx+dy*dy;
                if(!tile._gridData&&!tile._gridPending&&Date.now()>=(tile._gridRetry||0)){
                    needed.push({key:key,tile:tile,col:((col%count)+count)%count,row:row});
                }
            }
        }
        for(var key in old){
            if(!visible[key])surface.removeChild(old[key]);
        }
        needed.sort(function(a,b){return a.tile._gridDistance-b.tile._gridDistance;});
        for(var i=0;i<needed.length;i++){
            var item=needed[i];
            loadTile(item.key,item.tile,item.col,item.row);
        }
        if(satellite)showSatelliteCredits();
        function showSatelliteCredits(){
            var credits={};
            var current=map[tilesKey];
            for(var key in current){
                var data=current[key]._gridData;
                if(data)credits[data.credit]=true;
            }
            var names=Object.keys(credits);
            map._mapCredit.textContent=names.join(" · ");
            map._mapCredit.style.display=names.length?"block":"none";
        }
        function loadTile(key,tile,col,row){
            function wanted(){
                var active=guide?map._guideVisible:satellite?map._usesSatelliteTiles():map._mapType==="roadmap";
                return active&&map[tilesKey][key]===tile;
            }
            function stillWanted(){
                if(wanted())return true;
                tile._gridPending=false;
                return false;
            }
            stillWanted.priority=function(){return tile._gridDistance;};
            tile._gridPending=true;
            var request=global.WSU_ORIGINAL[kind+"Tile"];
            request(sourceZoom,col,row,function(data){
                tile._gridPending=false;
                if(!wanted())return;
                if(data){
                    tile._gridData=data;
                    if(guide){
                        paintCoverage(tile,data,tile._gridSize);
                        if(data.length)map._showGuideCredit();
                    }else if(croppedRaster){
                        var image=doc.createElement("img"), pixels=256*data.scale;
                        image.style.cssText="position:absolute;width:"+pixels+"px;height:"+pixels+"px;max-width:none;left:"+(-256*data.x)+"px;top:"+(-256*data.y)+"px;";
                        image.src=data.src;
                        tile.appendChild(image);
                        if(satellite)showSatelliteCredits();
                    }else{
                        tile.src=data;
                        if(global.WSU_TRACE&&Date.now()-(map._roadTileTraceTime||0)>750){
                            map._roadTileTraceTime=Date.now();
                            global.WSU_TRACE.event("road-tile",[sourceZoom,col,row]);
                        }
                    }
                    return;
                }
                tile._gridRetry=Date.now()+45000;
                setTimeout(function(){if(wanted())map[tagKey]=null;},45000);
            },stillWanted);
        }
    };
    Map.prototype._usesSatelliteTiles=function(){
        return !!(global.WSU_ORIGINAL.satelliteTile&&(this._mapType==="satellite"||this._mapType==="hybrid"));
    };
    var reportedGuideFallback=false;
    function createCoverageTile(doc){
        var ns="http://www.w3.org/2000/svg";
        var svg=doc.createElementNS(ns,"svg"), path=doc.createElementNS(ns,"path");
        if(!svg||!svg.style||!path){
            if(global.WSU_TRACE&&!reportedGuideFallback){
                reportedGuideFallback=true;
                global.WSU_TRACE.event("guide-lines",[]);
            }
            // Keep coverage on one drawing surface per tile. Thousands of
            // transformed span elements stall this version of WebKit's layout.
            // Draw directly: encoding a PNG with toDataURL crashes its encoder.
            var canvas=doc.createElement("canvas"), context=null;
            try{context=global.WSU_ORIGINAL.directCoverageCanvas&&canvas.getContext&&canvas.getContext("2d");}catch(error){}
            if(context){canvas._coverageContext=context;return canvas;}
            var fallback=doc.createElement("div");
            fallback._coverageSegments=[];
            return fallback;
        }
        svg.setAttribute("viewBox","0 0 256 256");
        svg.appendChild(path);
        svg._coveragePath=path;
        return svg;
    }
    function paintCoverage(tile,lines,size){
        if(!lines.length)return;
        var context=tile._coverageContext;
        if(context){
            var pixels=Math.min(512,Math.max(128,Math.round(size)));
            tile.width=pixels;tile.height=pixels;
            var factor=pixels/256;
            context.strokeStyle="#24a5f7";
            context.lineWidth=3*pixels/size;
            context.lineCap="round";
            context.beginPath();
            for(var c=0;c<lines.length;c++){
                var part=lines[c];
                context.moveTo(part[0]*factor,part[1]*factor);
                context.lineTo(part[2]*factor,part[3]*factor);
            }
            context.stroke();
            tile._coverageVisible=true;
            tile.style.visibility="visible";
            return;
        }
        var path=tile._coveragePath;
        if(!path){
            var scale=size/256, segments=tile._coverageSegments;
            while(segments.length>lines.length)tile.removeChild(segments.pop());
            for(var j=0;j<lines.length;j++){
                var line=lines[j], segment=segments[j];
                if(!segment){
                    segment=tile.ownerDocument.createElement("span");
                    segment.style.cssText="position:absolute;display:block;height:3px;background:#24a5f7;border-radius:2px;pointer-events:none;-webkit-transform-origin:0 50%;transform-origin:0 50%;";
                    tile.appendChild(segment);
                    segments.push(segment);
                }
                var dx=(line[2]-line[0])*scale, dy=(line[3]-line[1])*scale;
                segment.style.left=(line[0]*scale)+"px";
                segment.style.top=(line[1]*scale-1.5)+"px";
                segment.style.width=Math.sqrt(dx*dx+dy*dy)+"px";
                var rotation="rotate("+Math.atan2(dy,dx)+"rad)";
                segment.style.webkitTransform=rotation;
                segment.style.transform=rotation;
            }
            tile._coverageVisible=true;
            tile.style.visibility="visible";
            return;
        }
        tile._coverageVisible=true;
        tile.style.visibility="visible";
        path.setAttribute("stroke-width",3*256/size);
        if(tile._coverageDrawn)return;
        tile._coverageDrawn=true;
        var segments=[];
        for(var i=0;i<lines.length;i++){
            var line=lines[i];
            segments.push("M"+line[0].toFixed(3)+" "+line[1].toFixed(3)+"L"+line[2].toFixed(3)+" "+line[3].toFixed(3));
        }
        path.setAttribute("d",segments.join(" "));
        path.setAttribute("fill","none");
        path.setAttribute("stroke","#24a5f7");
        path.setAttribute("stroke-linecap","round");
    }
    Map.prototype._showGuideCredit=function(){
        if(!this._guideCredit){
            this._guideCredit=this.div.ownerDocument.createElement("div");
            this._guideCredit.textContent="Street View © Google";
            this._guideCredit.style.cssText="position:absolute;left:6px;bottom:4px;background:#fff;color:#345;font:13px sans-serif;padding:2px 5px;pointer-events:none;";
            this.pane.appendChild(this._guideCredit);
        }
        this._guideCredit.style.display="block";
    };
    Map.prototype._updateGuide=function(z,l,t,w,h){
        this._guideVisible=!!(this._coverageLayer&&global.WSU_ORIGINAL.guideTile&&z>=16);
        if(this._guideVisible){
            this._drawTileGrid("guide",z,l,t,w,h);
            if(this._guideCredit)this._guideCredit.style.display="block";
        }else{
            if(this._guideLayer)this._guideLayer.style.display="none";
            if(this._guideCredit)this._guideCredit.style.display="none";
            this._guideTag=null;
        }
    };
    Map.prototype.redraw=function(){
        if(!global.WSU_ORIGINAL||!this.div.offsetWidth||!this.div.offsetHeight)return;
        var o=this, z=Math.max(0,Math.min(21,Math.round(o._zoom))), n=Math.pow(2,z);
        var lon=(o._center.lng()+540)%360-180, lat=Math.max(-85.051,Math.min(85.051,o._center.lat()));
        if(!isFinite(lat)||!isFinite(lon))return;
        var w=o.div.clientWidth,h=o.div.clientHeight, rad=lat*Math.PI/180;
        var worldX=(lon+180)*n*256/360, worldY=(1-Math.log(Math.tan(rad)+1/Math.cos(rad))/Math.PI)*n*128;
        var l=worldX-w/2,t=worldY-h/2;
        var satellite=o._usesSatelliteTiles();
        if(o._satelliteLayer&&!satellite)o._satelliteLayer.style.display="none";
        if(o._mapType==="roadmap"&&global.WSU_ORIGINAL.roadTile){
            o._drawTileGrid("road",z,l,t,w,h);
            o._mapImage.style.display="none";
            o._mapCredit.textContent="© OpenStreetMap contributors";
            o._mapCredit.style.display="block";
            o._updateGuide(z,l,t,w,h);
            return;
        }
        if(o._roadLayer){
            o._roadLayer.style.display="none";
            if(o._mapTag)o._mapImage.style.display="block";
        }
        if(satellite){
            o._drawTileGrid("satellite",z,l,t,w,h);
            o._mapImage.style.display="none";
            o._updateGuide(z,l,t,w,h);
            return;
        }
        o._updateGuide(z,l,t,w,h);
        var x=Math.floor(l/256),y=Math.floor(t/256), nx=Math.ceil((l+w)/256)-x,ny=Math.ceil((t+h)/256)-y;
        var layer={roadmap:"m",hybrid:"y",satellite:"s",terrain:"p"}[o._mapType]||"m";
        var tag=[z,x,y,nx,ny,layer].join(".");
        function position(){
            o._mapImage.style.left=Math.round(o._mapX*256-l)+"px";
            o._mapImage.style.top=Math.round(o._mapY*256-t)+"px";
        }
        if(o._mapZ===z)position();
        if(tag===o._mapTag||o._mapLoading)return;
        if(o._mapRetry&&Date.now()<o._mapRetry)return;
        o._mapLoading=true;
        global.WSU_ORIGINAL.map(z,x,y,nx,ny,layer,function(src,attribution){
            o._mapLoading=false;
            if(o._usesSatelliteTiles()||o._mapType==="roadmap"&&global.WSU_ORIGINAL.roadTile)return;
            if(!src){o._mapRetry=Date.now()+3000;return;}
            o._mapTag=tag;o._mapZ=z;o._mapX=x;o._mapY=y;
            o._mapImage.src=src;
            o._mapImage.style.display="block";
            o._mapCredit.textContent=attribution||"Google Maps";
            o._mapCredit.style.display="block";
            position();
            o.redraw();
        });
    };
    Map.prototype.projection=function(){
        var o=this;
        var scale=360/(256*Math.pow(2,o._zoom));
        var ox=o.div.clientWidth/2,oy=o.div.clientHeight/2;
        var c=o._center, cy=Math.log(Math.tan(Math.PI/4+c.lat()*Math.PI/360))*180/Math.PI;
        var to=function(p){var py=Math.log(Math.tan(Math.PI/4+p.lat()*Math.PI/360))*180/Math.PI;return new Point(ox+(p.lng()-c.lng())/scale,oy-(py-cy)/scale);};
        var from=function(p){var lat=(2*Math.atan(Math.exp((cy-(p.y-oy)*scale)*Math.PI/180))-Math.PI/2)*180/Math.PI;return new LatLng(lat,c.lng()+(p.x-ox)*scale);};
        return {fromLatLngToDivPixel:to,fromLatLngToContainerPixel:to,fromContainerPixelToLatLng:from,fromDivPixelToLatLng:from};
    };
    Map.prototype.getProjection=Map.prototype.projection;
    function Overlay() {}
    Overlay.prototype.setMap=function(m){var old=this._map;this._map=m;if(old&&!m&&this.onRemove)this.onRemove();if(m){if(this.onAdd)this.onAdd();if(this.draw)this.draw();}};
    Overlay.prototype.getMap=function(){return this._map||null;};
    Overlay.prototype.getProjection=function(){return this._map.projection();};
    Overlay.prototype.getPanes=function(){var p=this._map.pane;return {floatPane:p,overlayLayer:p,overlayMouseTarget:p,overlayImage:p,markerLayer:p};};
    function Layer(){this._map=null;}
    Layer.prototype.setMap=Overlay.prototype.setMap;Layer.prototype.getMap=Overlay.prototype.getMap;Layer.prototype.setOptions=noop;
    function CoverageLayer(){this._map=null;}
    CoverageLayer.prototype=new Layer();
    CoverageLayer.prototype.setMap=function(map){
        var old=this._map;
        if(old===map)return;
        this._map=map;
        if(old){old._coverageLayer=null;old.redraw();}
        if(map){map._coverageLayer=this;map.redraw();}
    };

    function WeatherLayer(){
        this._map=null;
        this.unit=0;
    }
    function weatherCondition(code){
        if(typeof code!=="number")return ["",""];
        if(code<=1)return ["sun",code===0?"Clear":"Mostly clear"];
        if(code===2)return ["partly","Partly cloudy"];
        if(code===3)return ["cloud","Overcast"];
        if(code<=48)return ["fog","Fog"];
        if(code<=57)return ["rain","Drizzle"];
        if(code<=67)return ["rain","Rain"];
        if(code<=77)return ["snow","Snow"];
        if(code<=82)return ["rain","Rain showers"];
        if(code<=86)return ["snow","Snow showers"];
        return ["storm","Thunderstorms"];
    }
    function weatherIcon(doc,kind){
        var icon=doc.createElement("canvas");
        icon.width=icon.height=24;
        icon.style.verticalAlign="middle";
        icon.setAttribute("aria-hidden","true");
        var ctx=icon.getContext("2d");
        if(!ctx)return icon;
        if(kind==="sun"||kind==="partly"){
            var x=kind==="sun"?12:8, y=kind==="sun"?12:8;
            ctx.fillStyle="#f6b629";
            ctx.strokeStyle="#f6b629";
            ctx.lineWidth=1.5;
            ctx.beginPath();
            ctx.arc(x,y,4.4,0,Math.PI*2);
            ctx.fill();
            ctx.beginPath();
            for(var ray=0;ray<8;ray++){
                var angle=ray*Math.PI/4, dx=Math.cos(angle), dy=Math.sin(angle);
                ctx.moveTo(x+dx*6,y+dy*6);
                ctx.lineTo(x+dx*8,y+dy*8);
            }
            ctx.stroke();
        }
        if(kind&&kind!=="sun"){
            ctx.fillStyle="#aabcc8";
            ctx.beginPath();
            ctx.moveTo(6,16);
            ctx.bezierCurveTo(1,16,1,9,7,9);
            ctx.bezierCurveTo(8,3,17,4,18,10);
            ctx.bezierCurveTo(24,9,25,16,19,16);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle=kind==="storm"?"#df9e20":"#328ec3";
            ctx.lineWidth=1.5;
            ctx.beginPath();
            if(kind==="rain"||kind==="snow"){
                for(var drop=8;drop<=18;drop+=5){
                    ctx.moveTo(drop,18);
                    ctx.lineTo(drop-1,22);
                    if(kind==="snow"){
                        ctx.moveTo(drop-2,20);
                        ctx.lineTo(drop+1,20);
                    }
                }
            }else if(kind==="fog"){
                ctx.moveTo(5,19);ctx.lineTo(19,19);
                ctx.moveTo(8,22);ctx.lineTo(16,22);
            }else if(kind==="storm"){
                ctx.moveTo(13,17);ctx.lineTo(10,21);ctx.lineTo(14,21);ctx.lineTo(12,24);
            }
            ctx.stroke();
        }
        return icon;
    }
    var weatherCache={}, weatherOrder=[], weatherPending={};
    function loadWeather(lat,lng,callback){
        var key=lat+","+lng, cached=weatherCache[key];
        if(cached&&Date.now()<cached.expires){callback(cached.forecast);return;}
        if(weatherPending[key]){weatherPending[key].push(callback);return;}
        weatherPending[key]=[callback];
        global.WSU_ORIGINAL.weather(lat,lng,function(forecast){
            var listeners=weatherPending[key];
            delete weatherPending[key];
            if(!cached){
                weatherOrder.push(key);
                if(weatherOrder.length>16)delete weatherCache[weatherOrder.shift()];
            }
            weatherCache[key]={forecast:forecast,expires:Date.now()+(forecast?600000:60000)};
            listeners.forEach(function(listener){listener(forecast);});
        });
    }
    WeatherLayer.prototype.getMap=Layer.prototype.getMap;
    WeatherLayer.prototype.setOptions=function(options){
        this.unit=options.temperatureUnits;
        this.render();
    };
    WeatherLayer.prototype.setMap=function(map){
        if(this._map===map)return;
        if(this._map)this._map._weatherLayer=null;
        if(this.panel&&this.panel.parentNode)this.panel.parentNode.removeChild(this.panel);
        if(this.marker&&this.marker.parentNode)this.marker.parentNode.removeChild(this.marker);
        this._map=map;
        this.panel=null;
        this.marker=null;
        this.target=null;
        this.forecast=null;
        this.open=false;
        if(!map)return;
        var layer=this, doc=map.div.ownerDocument;
        map._weatherLayer=this;
        this.marker=doc.createElement("button");
        this.marker.type="button";
        this.marker.style.cssText="position:absolute;right:12px;top:64px;z-index:2;background:#fff;color:#263a41;border:1px solid #bdcbd3;border-radius:5px;padding:2px 7px;font:15px sans-serif;pointer-events:auto";
        this.marker.addEventListener("click",function(e){
            e.stopPropagation();layer.open=!layer.open;layer.render();
        },false);
        map.pane.appendChild(this.marker);
        this.panel=doc.createElement("div");
        this.panel.style.cssText="position:absolute;right:12px;top:98px;z-index:2;background:#fff;color:#263a41;padding:8px 11px;font:15px sans-serif;line-height:1.35;border-radius:6px;box-shadow:0 1px 5px #555;pointer-events:none";
        map.pane.appendChild(this.panel);
        this.render();
    };
    WeatherLayer.prototype.refresh=function(){
        if(!this._map||!global.WSU_ORIGINAL||!global.WSU_ORIGINAL.weather)return;
        var layer=this, map=this._map, center=map.getCenter();
        var lat=center.lat(), lng=((center.lng()+180)%360+360)%360-180;
        if(!isFinite(lat)||!isFinite(lng)||Math.abs(lat)>90)return;
        var latKey=lat.toFixed(1), lngKey=lng.toFixed(1);
        var key=latKey+","+lngKey, now=Date.now();
        if(this.target!==key){
            this.target=key;
            this.requestAfter=now+900;
            this.forecast=null;
            this.render();
            return;
        }
        if(now<this.requestAfter)return;
        this.requestAfter=now+60000;
        loadWeather(latKey,lngKey,function(forecast){
            if(layer._map!==map||layer.target!==key)return;
            layer.forecast=forecast;
            layer.requestAfter=Date.now()+(forecast?600000:60000);
            layer.render();
        });
    };
    WeatherLayer.prototype.render=function(){
        if(!this.panel||!this.marker)return;
        var fahrenheit=this.unit===1, doc=this.panel.ownerDocument;
        function temperature(value){
            return typeof value==="number"?Math.round(fahrenheit?value*1.8+32:value)+"°"+(fahrenheit?"F":"C"):"—";
        }
        var forecast=this.forecast;
        this.marker.style.display=forecast?"block":"none";
        this.panel.style.display=forecast&&this.open?"block":"none";
        this.marker.setAttribute("aria-expanded",this.open?"true":"false");
        this.marker.textContent="";
        this.panel.textContent="";
        if(!forecast)return;
        var current=weatherCondition(forecast.code), reading=temperature(forecast.temperature);
        this.marker.setAttribute("aria-label","Weather: "+reading+" "+current[1]+". Show forecast");
        this.marker.appendChild(weatherIcon(doc,current[0]));
        this.marker.appendChild(doc.createTextNode(" "+reading));
        var title=doc.createElement("div");
        title.textContent=current[1]+" · Open-Meteo";
        this.panel.appendChild(title);
        var conditions=[];
        if(typeof forecast.humidity==="number")conditions.push("Humidity "+Math.round(forecast.humidity)+"%");
        if(typeof forecast.wind==="number")conditions.push("Wind "+Math.round(fahrenheit?forecast.wind/1.609344:forecast.wind)+(fahrenheit?" mph":" km/h"));
        if(conditions.length){
            var details=doc.createElement("div");
            details.textContent=conditions.join(" · ");
            this.panel.appendChild(details);
        }
        for(var i=0;i<forecast.days.length;i++){
            var day=forecast.days[i], label=i===0?"Today":i===1?"Tomorrow":day.date.substr(5);
            var row=doc.createElement("div"), condition=weatherCondition(day.code);
            row.appendChild(weatherIcon(doc,condition[0]));
            row.appendChild(doc.createTextNode(" "+label+"  "+temperature(day.high)+" / "+temperature(day.low)));
            row.setAttribute("aria-label",condition[1]+" "+row.textContent);
            this.panel.appendChild(row);
        }
    };
    function Marker(options){this.options=options||{};this._map=this.options.map||null;}
    Marker.prototype=new Layer();Marker.prototype.setOptions=function(o){this.options=o||{};};
    Marker.prototype.getPosition=function(){return this.options.position;};Marker.prototype.setPosition=function(p){this.options.position=p;};
    Marker.prototype.setVisible=noop;Marker.prototype.setIcon=noop;
    function Geocoder(){}
    Geocoder.prototype.geocode=function(req,cb){
        var q=String(req.address||"").replace(/^\s+|\s+$/g,"");
        function results(values){
            var found=[];
            for(var i=0;i<values.length;++i){
                var value=values[i], components=[];
                if(value.locality)components.push({long_name:value.locality,short_name:value.locality,types:["locality"]});
                if(value.region)components.push({long_name:value.region,short_name:value.region,types:["administrative_area_level_1"]});
                if(value.country)components.push({long_name:value.country,short_name:value.countryCode||value.country,types:["country"]});
                found.push({formatted_address:value.name,geometry:{location:new LatLng(value.lat,value.lng)},address_components:components});
            }
            setTimeout(function(){cb(found,found.length?"OK":"ZERO_RESULTS");},0);
        }
        var coords=/^(-?[0-9.]+)\s*,\s*(-?[0-9.]+)$/.exec(q);
        if(coords&&Math.abs(Number(coords[1]))<=90&&Math.abs(Number(coords[2]))<=180) {
            results([{name:q,lat:Number(coords[1]),lng:Number(coords[2])}]);return;
        }
        if(req.localOnly||!req.submit||!q||/^[\s.,\/#?!-]+$/.test(q)||!global.WSU_ORIGINAL){results([]);return;}
        global.WSU_ORIGINAL.search(q,results);
    };
    var heightCache={}, heightOrder=[], heightPending={};
    function ElevationService(){this._seq=0;}
    ElevationService.prototype.getElevationForLocations=function(req,cb){
        var self=this, seq=++this._seq, locations=req.locations||[], rows=new Array(locations.length);
        var remaining=locations.length, failed=false;
        if(!remaining||!global.WSU_ORIGINAL||!global.WSU_ORIGINAL.elevation){
            setTimeout(function(){if(self._seq===seq)cb([],"ZERO_RESULTS");},0);return;
        }
        function height(location,index){
            var lat=location.lat().toFixed(3), lng=location.lng().toFixed(3), key=lat+","+lng;
            function result(value){
                if(typeof value!=="number"||!isFinite(value))failed=true;
                rows[index]={location:location,elevation:value,resolution:90};
                if(!--remaining&&self._seq===seq)cb(failed?[]:rows,failed?"ZERO_RESULTS":"OK");
            }
            if(Object.prototype.hasOwnProperty.call(heightCache,key)){
                setTimeout(function(){result(heightCache[key]);},0);return;
            }
            if(heightPending[key]){heightPending[key].push(result);return;}
            heightPending[key]=[result];
            global.WSU_ORIGINAL.elevation(lat,lng,function(value){
                if(typeof value==="number"&&isFinite(value)){
                    heightCache[key]=value;heightOrder.push(key);
                    if(heightOrder.length>256)delete heightCache[heightOrder.shift()];
                }
                var callbacks=heightPending[key];delete heightPending[key];
                for(var j=0;j<callbacks.length;++j)callbacks[j](value);
            });
        }
        for(var i=0;i<locations.length;++i)height(locations[i],i);
    };
    function distance(a,b){var r=Math.PI/180,x=(b.lat()-a.lat())*r,y=(b.lng()-a.lng())*r,s=Math.sin(x/2),t=Math.sin(y/2);return 12756274*Math.asin(Math.min(1,Math.sqrt(s*s+Math.cos(a.lat()*r)*Math.cos(b.lat()*r)*t*t))); }
    function heading(a,b){var r=Math.PI/180,x=a.lat()*r,y=b.lat()*r,z=(b.lng()-a.lng())*r;return Math.atan2(Math.sin(z)*Math.cos(y),Math.cos(x)*Math.sin(y)-Math.sin(x)*Math.cos(y)*Math.cos(z))/r;}
    var codes={OK:"OK",ZERO_RESULTS:"ZERO_RESULTS",OVER_QUERY_LIMIT:"OVER_QUERY_LIMIT",UNKNOWN_ERROR:"UNKNOWN_ERROR",REQUEST_DENIED:"REQUEST_DENIED",INVALID_REQUEST:"INVALID_REQUEST",ERROR:"ERROR"};
    global.google={maps:{LatLng:LatLng,Point:Point,Size:Point,Map:Map,Marker:Marker,MarkerImage:noop,OverlayView:Overlay,Geocoder:Geocoder,ElevationService:ElevationService,
        StreetViewCoverageLayer:CoverageLayer,MapTypeId:{ROADMAP:"roadmap",HYBRID:"hybrid",SATELLITE:"satellite",TERRAIN:"terrain"},ControlPosition:{TOP_LEFT:1},event:event,
        GeocoderStatus:codes,ElevationStatus:codes,geometry:{spherical:{computeDistanceBetween:distance,computeHeading:heading}},weather:{WeatherLayer:WeatherLayer,TemperatureUnit:{CELSIUS:0,FAHRENHEIT:1}}}};
}(window));
