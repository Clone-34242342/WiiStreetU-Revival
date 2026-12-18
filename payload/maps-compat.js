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
        credit.style.cssText="position:absolute;right:6px;bottom:4px;max-width:95%;background:rgba(255,255,255,0.86);color:#263238;font:13px sans-serif;text-align:right;padding:1px 4px;pointer-events:none";
        pane.appendChild(credit);
        o._mapCredit=credit;
        o._mapCredit.style.display="none";
        o._updateTimer=setInterval(function(){
            if(!div.parentNode||!div.offsetWidth||!div.offsetHeight)return;
            if(o._weatherLayer)o._weatherLayer.refresh();
            o.redraw();
        },350);
        div.addEventListener("click",function(e){var r=div.getBoundingClientRect();trigger(o,"click",{latLng:o.projection().fromContainerPixelToLatLng(new Point(e.clientX-r.left,e.clientY-r.top)),pixel:new Point(e.clientX-r.left,e.clientY-r.top)});},false);
        setTimeout(function(){trigger(o,"tilesloaded");},0);
        o._scheduleIdle();
    }
    Map.prototype.dispose=function(){
        clearInterval(this._updateTimer);
        clearTimeout(this._idleTimer);
        this._listeners={};
    };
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
        if(global.WSU_ROUTE_MAP&&global.WSU_ROUTE_MAP.retainCenter(this))return;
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
    function televisionMapHost(map){
        for(var node=map.div;node&&node.nodeType===1;node=node.parentNode){
            if(/^tv-div-map/.test(node.id))return node;
        }
        return null;
    }
    function tvMapEnabled(map){
        return global.WSU_ORIGINAL.tvMapAndSatellite!==false || !televisionMapHost(map);
    }
    function tvGuideEnabled(map){
        return global.WSU_ORIGINAL.tvStreetViewCoverage!==false || !televisionMapHost(map);
    }
    global.WSU_REFRESH_TV_MAPS=function(){
        var nodes=global.document.querySelectorAll("[id^='tv-div-map']");
        for(var i=0;i<nodes.length;i++){
            if(nodes[i]._wsuMap)nodes[i]._wsuMap.redraw();
        }
    };
    Map.prototype._drawTileGrid=function(kind,z,l,t,w,h){
        var map=this, doc=map.div.ownerDocument, guide=kind==="guide", satellite=kind==="satellite";
        var layerKey="_"+kind+"Layer", tilesKey="_"+kind+"Tiles", tagKey="_"+kind+"Tag";
        var sourceZoom=guide?(z===16?17:Math.min(20,z)):z, size=256*Math.pow(2,z-sourceZoom);
        var croppedRaster=satellite||kind==="road";
        var x=Math.floor(l/size), y=Math.floor(t/size);
        var right=Math.ceil((l+w)/size), bottom=Math.ceil((t+h)/size);
        if(!map[layerKey]){
            map[layerKey]=doc.createElement("div");
            map[layerKey].style.cssText="position:absolute;top:0;left:0;pointer-events:none;";
            map.pane.insertBefore(map[layerKey],!guide&&map._guideLayer?map._guideLayer:map._mapCredit);
        }
        var surface=map[layerKey];
        surface.style.display="block";
        var offsetX=Math.round(x*size-l), offsetY=Math.round(y*size-t);
        surface.style.webkitTransform="translate("+offsetX+"px,"+offsetY+"px)";
        if(guide)map._guideGrid={x:x,y:y,size:size,offsetX:offsetX,offsetY:offsetY,width:w,height:h};
        var tag=[z,x,y,right,bottom].join("/");
        if(tag===map[tagKey]){if(croppedRaster&&map._creditLayer!==kind)showRasterCredits();return;}
        map[tagKey]=tag;
        if(guide)drawArchive(map,z,x*size,y*size,(right-x)*size,(bottom-y)*size);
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
                var tile=visible[key]=old[key]||doc.createElement(guide||croppedRaster?"div":"img");
                tile.style.cssText="position:absolute;overflow:"+(guide?"visible":"hidden")+";width:"+size+"px;height:"+size+"px;left:"+((col-x)*size)+"px;top:"+((row-y)*size)+"px;";
                if(guide)tile.style.visibility=tile._coverageVisible?"visible":"hidden";
                if(tile._coverageCanvas){
                    var padding=coveragePadding*size/256;
                    tile._coverageCanvas.style.marginLeft=tile._coverageCanvas.style.marginTop=-padding+"px";
                    tile._coverageCanvas.style.width=tile._coverageCanvas.style.height=(size+2*padding)+"px";
                }
                if(!old[key]){
                    surface.appendChild(tile);
                }
                if(guide&&tile._coverageVector&&tile._gridSize!==size)paintCoverage(tile._coverageVector,tile._gridData,size);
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
        if(croppedRaster)showRasterCredits();
        function showRasterCredits(){
            map._creditLayer=kind;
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
                return active&&tvMapEnabled(map)&&(!guide||tvGuideEnabled(map))&&map[tilesKey][key]===tile;
            }
            function stillWanted(){
                if(wanted())return true;
                tile._gridPending=false;
                return false;
            }
            stillWanted.priority=function(){return tile._gridDistance;};
            tile._gridPending=true;
            if(guide)checkDots(map,tile,sourceZoom,col,row,wanted,key);
            var request=global.WSU_ORIGINAL[kind+"Tile"];
            request(sourceZoom,col,row,function(data){
                tile._gridPending=false;
                if(!wanted())return;
                if(data){
                    tile._gridData=data;
                    if(guide){
                        if(!data.src&&!data.length)return;
                        tile._coverageVisible=true;
                        tile.style.visibility="visible";
                        if(data.src){
                            var overlay=doc.createElement("img");
                            overlay.style.cssText="display:block;width:100%;height:100%;";
                            overlay.src=data.src;
                            tile.appendChild(overlay);
                        }else{
                            var vector=tile._coverageVector=createCoverageTile(doc);
                            vector.style.cssText="display:block;width:100%;height:100%;overflow:visible;";
                            if(vector._coverageContext){
                                tile._coverageCanvas=vector;
                                var padding=coveragePadding*tile._gridSize/256;
                                vector.style.marginLeft=vector.style.marginTop=-padding+"px";
                                vector.style.width=vector.style.height=(tile._gridSize+2*padding)+"px";
                            }
                            tile.appendChild(vector);
                            paintCoverage(vector,data,tile._gridSize);
                        }
                        map._showGuideCredit();
                    }else if(croppedRaster){
                        var image=doc.createElement("img"), pixels=256*data.scale;
                        image.style.cssText="position:absolute;width:"+pixels+"px;height:"+pixels+"px;max-width:none;left:"+(-256*data.x)+"px;top:"+(-256*data.y)+"px;";
                        image.src=data.src;
                        tile.appendChild(image);
                        if(croppedRaster)showRasterCredits();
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
    // Coverage responses can contain links that cross into a neighboring tile.
    // Keep those ends visible even when the neighbor does not repeat the link.
    var coveragePadding=32, reportedGuideFallback=false;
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
            try{context=canvas.getContext&&canvas.getContext("2d");}catch(error){}
            if(context && context.createImageData && context.putImageData){canvas._coverageContext=context;return canvas;}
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
            var factor=pixels/256;
            var padding=coveragePadding*factor;
            tile.width=pixels+2*padding;tile.height=pixels+2*padding;
            // Wii U WebKit sometimes fills the entire canvas when stroking
            // short paths. Rasterize bounded disks along each projected link.
            var frame=context.createImageData(tile.width,tile.height), rgba=frame.data;
            var radius=1.5*pixels/size, limit=radius+0.5;
            for(var c=0;c<lines.length;c++){
                var part=lines[c], ax=part[0]*factor+padding, ay=part[1]*factor+padding;
                var dx=(part[2]-part[0])*factor, dy=(part[3]-part[1])*factor;
                var steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)));
                if(!steps || steps>pixels*4)continue;
                for(var j=0;j<=steps;j++){
                    var px=ax+dx*j/steps, py=ay+dy*j/steps;
                    if(px < -limit || py < -limit || px > frame.width+limit || py > frame.height+limit)continue;
                    var xmax=Math.min(frame.width,Math.ceil(px+limit)), ymax=Math.min(frame.height,Math.ceil(py+limit));
                    for(var y=Math.max(0,Math.floor(py-limit));y<ymax;y++){
                        for(var x=Math.max(0,Math.floor(px-limit));x<xmax;x++){
                            var u=x+0.5-px, v=y+0.5-py, d=u*u+v*v;
                            if(d>=limit*limit)continue;
                            var k=(y*frame.width+x)*4;
                            rgba[k]=36;rgba[k+1]=165;rgba[k+2]=247;
                            rgba[k+3]=Math.max(rgba[k+3],Math.min(255,255*(limit-Math.sqrt(d))));
                        }
                    }
                }
            }
            context.putImageData(frame,0,0);
            tile._coverageVisible=true;
            tile.style.visibility="visible";
            return;
        }
        var path=tile._coveragePath;
        if(!path){
            var scale=size/256, segments=tile._coverageSegments;
            var paintVersion=(tile._coveragePaintVersion||0)+1;
            tile._coveragePaintVersion=paintVersion;
            while(segments.length>lines.length)tile.removeChild(segments.pop());
            // Yield between batches so a dense coverage tile cannot monopolize
            // the Wii U browser while the player is moving the map.
            function paintBatch(start){
                if(tile._coveragePaintVersion!==paintVersion||!tile.parentNode)return;
                var end=Math.min(start+24,lines.length);
                for(var j=start;j<end;j++){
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
                if(end<lines.length)setTimeout(function(){paintBatch(end);},16);
            }
            paintBatch(0);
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
            this._guideCredit.style.cssText="position:absolute;left:6px;bottom:4px;background:rgba(255,255,255,0.86);color:#263238;font:13px sans-serif;text-align:right;padding:1px 4px;pointer-events:none;";
            this.pane.appendChild(this._guideCredit);
        }
        this._guideCredit.style.display="block";
    };
    function checkDots(map, tile, z, col, row, wanted, key) {
        if (!global.WSU_ORIGINAL.checkGuideDots || z<17) return;
        setTimeout(function(){
            function visible(){return wanted() && map.div.offsetWidth && map.div.offsetHeight;}
            // Use the translated grid even when a small pan keeps the same tiles.
            var gridCol=Number(key.split("/")[1]);
            visible.priority=function(u,v){
                var grid=map._guideGrid, size=grid.size;
                var dx=gridCol-grid.x+(grid.offsetX-grid.width/2)/size;
                var dy=row-grid.y+(grid.offsetY-grid.height/2)/size;
                if(u===undefined){
                    // Nearest possible point on a still-unread tile.
                    dx=Math.max(0,dx,-1-dx);
                    dy=Math.max(0,dy,-1-dy);
                }else{
                    dx+=(u+0.5)/256;
                    dy+=(v+0.5)/256;
                    if(Math.abs(dx)*size>grid.width/2+8 || Math.abs(dy)*size>grid.height/2+8)
                        return 1000+dx*dx+dy*dy;
                }
                return dx*dx+dy*dy;
            };
            if(!visible())return;
            global.WSU_ORIGINAL.checkGuideDots(z,col,row,visible,function(dots){
                if(!visible())return;
                var previous=tile._verifiedDots || [];
                for(var i=previous.length;i<dots.length;i++){
                    var icon=tile.ownerDocument.createElement("span");
                    icon.style.cssText="position:absolute;pointer-events:none;width:9px;height:9px;border:2px solid #1089be;background:#bdefff;border-radius:50%;margin:-6.5px;z-index:1;";
                    icon.style.left=dots[i].x*100/256+"%";
                    icon.style.top=dots[i].y*100/256+"%";
                    tile.appendChild(icon);
                    tile._coverageVisible=true;
                    tile.style.visibility="visible";
                }
                tile._verifiedDots=dots.slice();
            });
        },televisionMapHost(map)?650:240);
    }
    // Coordinates are relative to the translated guide grid, including during pans.
    function drawArchive(map,z,left,top,width,height){
        var surface=map._guideLayer, world=256*Math.pow(2,z);
        (map._archiveLines||[]).forEach(function(line){surface.removeChild(line.node);});
        map._archiveLines=[];
        if(z<12)return;
        function project(scene){
            var loc=scene.Location, rad=loc.lat*Math.PI/180;
            var x=(loc.lng+180)*world/360-left;
            x+=Math.round((width/2-x)/world)*world;
            return {x:x,y:(1-Math.log(Math.tan(rad)+1/Math.cos(rad))/Math.PI)*world/2-top,scene:scene};
        }
        (global.WSU_ORIGINAL.archiveEdges||[]).forEach(function(edge){
            var a=project(edge[0]),b=project(edge[1]);
            if(Math.max(a.x,b.x)<-4||Math.min(a.x,b.x)>width+4||
               Math.max(a.y,b.y)<-4||Math.min(a.y,b.y)>height+4)return;
            var dx=b.x-a.x,dy=b.y-a.y,len=Math.sqrt(dx*dx+dy*dy);
            if(!len||len>world/2)return;
            var node=map.div.ownerDocument.createElement("div");
            node.style.cssText="position:absolute;pointer-events:none;z-index:1;height:4px;border-radius:2px;"+
                "background:#119fba;box-shadow:0 0 0 1px #a5edfa;-webkit-transform-origin:0 50%;"+
                "left:"+a.x+"px;top:"+(a.y-2)+"px;width:"+len+"px;-webkit-transform:rotate("+Math.atan2(dy,dx)+"rad)";
            surface.appendChild(node);
            map._archiveLines.push({a:a,b:b,node:node});
        });
    }
    Map.prototype.guideCenterScene=function(){
        var hit=this.guideTapPoint(new Point(this.div.clientWidth/2,this.div.clientHeight/2));
        return hit.scene||null;
    };
    Map.prototype.guideTapPoint=function(point){
        if(!this._guideVisible||!this._guideTiles||!this._guideGrid)return point;
        var grid=this._guideGrid, size=grid.size, closest=12*12, hit=point;
        (this._archiveLines||[]).forEach(function(line){
            var a=line.a,b=line.b,dx=b.x-a.x,dy=b.y-a.y;
            var px=point.x-grid.offsetX-a.x,py=point.y-grid.offsetY-a.y;
            var t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy)));
            var ex=px-t*dx,ey=py-t*dy,d=ex*ex+ey*ey;
            if(d<closest && d<=49){
                closest=d;
                var endpoint=t<0.5?a:b;
                hit=new Point(endpoint.x+grid.offsetX,endpoint.y+grid.offsetY);
                hit.scene=endpoint.scene;
            }
        });
        for(var key in this._guideTiles){
            var tile=this._guideTiles[key], dots=tile._verifiedDots;
            if(!dots||!dots.length)continue;
            var indices=key.split("/").map(Number);
            var x=grid.offsetX+(indices[1]-grid.x)*size;
            var y=grid.offsetY+(indices[2]-grid.y)*size;
            if(point.x<x-12||point.y<y-12||point.x>x+size+12||point.y>y+size+12)continue;
            for(var i=0;i<dots.length;i++){
                var rx=x+dots[i].x*size/256, ry=y+dots[i].y*size/256;
                var dx=rx-point.x, dy=ry-point.y, distance=dx*dx+dy*dy;
                if(distance<=closest){
                    closest=distance;
                    hit=new Point(rx,ry);
                    hit.scene=dots[i].scene;
                }
            }
        }
        return hit;
    };
    Map.prototype._updateGuide=function(z,l,t,w,h){
        this._guideVisible=!!(this._coverageLayer&&global.WSU_ORIGINAL.guideTile&&tvGuideEnabled(this)&&
            !(global.WSU_SLIDESHOW&&global.WSU_SLIDESHOW.active())&&
            !(global.WSU_ROUTE_MAP&&global.WSU_ROUTE_MAP.retainCenter(this)));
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
        var television=televisionMapHost(this);
        if(television)television._wsuMap=this;
        if(!tvMapEnabled(this)){
            this.pane.style.display="none";
            this._guideVisible=false;
            this._guideTag=this._roadTag=this._satelliteTag=this._mapTag=null;
            return;
        }
        this.pane.style.display="";
        var o=this, z=Math.max(0,Math.min(21,Math.round(o._zoom))), n=Math.pow(2,z);
        var lon=(o._center.lng()+540)%360-180, lat=Math.max(-85.051,Math.min(85.051,o._center.lat()));
        if(!isFinite(lat)||!isFinite(lon))return;
        var w=o.div.clientWidth,h=o.div.clientHeight, rad=lat*Math.PI/180;
        var worldX=(lon+180)*n*256/360, worldY=(1-Math.log(Math.tan(rad)+1/Math.cos(rad))/Math.PI)*n*128;
        var l=worldX-w/2,t=worldY-h/2;
        if(o._weatherLayer)o._weatherLayer.positionMarker();
        if(global.WSU_ROUTE_MAP)global.WSU_ROUTE_MAP.draw(o);
        var satellite=o._usesSatelliteTiles();
        if(o._satelliteLayer&&!satellite)o._satelliteLayer.style.display="none";
        if(o._mapType==="roadmap"&&global.WSU_ORIGINAL.roadTile){
            o._drawTileGrid("road",z,l,t,w,h);
            o._mapImage.style.display="none";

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
            if(!tvMapEnabled(o))return;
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
        var scale=360/(256*Math.pow(2,Math.max(0,Math.min(21,Math.round(o._zoom)))));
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
        this.markers=[];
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
    // Recovered MargeFile10.js, gm.util.Config.Map.WEATHER_ZOOM_LEVEL.
    var weatherMaxZoom=12;
    WeatherLayer.prototype.setMap=function(map){
        if(this._map===map)return;
        if(this._map)this._map._weatherLayer=null;
        this.markers.forEach(function(marker){marker.element.parentNode.removeChild(marker.element);});
        this.markers=[];
        this._map=map;
        this.target=null;
        this.selected=null;
        if(map){
            map._weatherLayer=this;
            this.refresh();
        }
    };
    function weatherPixel(map,position){
        var lng=position.lng(), center=map.getCenter().lng();
        lng+=360*Math.round((center-lng)/360);
        return map.getProjection().fromLatLngToContainerPixel(new LatLng(position.lat(),lng));
    }
    function weatherCities(map){
        var width=map.div.clientWidth, height=map.div.clientHeight;
        var projection=map.getProjection();
        var northwest=projection.fromContainerPixelToLatLng(new Point(0,0));
        var southeast=projection.fromContainerPixelToLatLng(new Point(width,height));
        var center=map.getCenter().lng(), visible=[];
        var minimumLongitude=northwest.lng(), maximumLongitude=southeast.lng();
        var places=global.WSU_WEATHER_PLACES||[];
        for(var i=0;i<places.length;i++){
            var city=places[i], lng=city[1]+360*Math.round((center-city[1])/360);
            if(city[0]>northwest.lat()||city[0]<southeast.lat()||
                    lng<minimumLongitude||lng>maximumLongitude)continue;
            var point=projection.fromLatLngToContainerPixel(new LatLng(city[0],lng));
            if(point.x<14||point.x>width-105||point.y<13||point.y>height-35)continue;
            visible.push({city:city, x:point.x, y:point.y,
                distance:Math.pow(point.x-width/2,2)+Math.pow(point.y-height/2,2)});
        }
        // Show regional centers first at low zoom. At higher zoom prefer places
        // close to the map center, including smaller towns.
        visible.sort(function(a,b){
            return (map.getZoom()<7?a.city[3]-b.city[3]:0)||a.distance-b.distance;
        });
        var selected=[];
        for(var j=0;j<visible.length&&selected.length<3;j++){
            var candidate=visible[j];
            if(selected.some(function(other){
                return Math.abs(candidate.x-other.x)<140&&Math.abs(candidate.y-other.y)<42;
            }))continue;
            selected.push(candidate);
        }
        return selected.map(function(item){return item.city;});
    }
    WeatherLayer.prototype.positionMarker=function(){
        var map=this._map;
        if(!map)return;
        this.markers.forEach(function(marker){
            var pixel=weatherPixel(map,marker.position);
            var show=marker.forecast&&map.getZoom()<=weatherMaxZoom&&
                pixel.x>=14&&pixel.x<=map.div.clientWidth-105&&
                pixel.y>=13&&pixel.y<=map.div.clientHeight-35;
            marker.element.style.display=show?"block":"none";
            if(!show)return;
            marker.element.style.left=Math.round(pixel.x-12)+"px";
            marker.element.style.top=Math.round(pixel.y-12)+"px";
        });
    };
    WeatherLayer.prototype.refresh=function(){
        if(!this._map||!global.WSU_ORIGINAL||!global.WSU_ORIGINAL.weather)return;
        var layer=this, map=this._map, zoom=map.getZoom();
        if(zoom>weatherMaxZoom||!map.div.clientWidth||!map.div.clientHeight)return;
        var center=map.getCenter(), now=Date.now();
        var key=[zoom,center.lat(),center.lng(),map.div.clientWidth,map.div.clientHeight].join(",");
        if(this.target!==key){
            this.target=key;
            this.requestAfter=now+900;
            return;
        }
        if(now<this.requestAfter)return;
        this.requestAfter=now+60000;
        if(this.selected!==key){
            this.selected=key;
            var cities=weatherCities(map);
            this.markers=this.markers.filter(function(marker){
                if(cities.indexOf(marker.city)!==-1)return true;
                marker.element.parentNode.removeChild(marker.element);
                return false;
            });
            cities.forEach(function(city){
                if(layer.markers.some(function(marker){return marker.city===city;}))return;
                var element=map.div.ownerDocument.createElement("div");
                element.style.cssText="position:absolute;z-index:2;white-space:nowrap;" +
                    "color:#111;font:bold 15px sans-serif;text-shadow:0 1px 2px #fff,0 0 3px #fff;" +
                    "pointer-events:none;display:none;";
                map.pane.appendChild(element);
                layer.markers.push({city:city,position:new LatLng(city[0],city[1]),
                    element:element,expires:0,forecast:null});
            });
        }
        this.markers.forEach(function(marker){
            if(now<marker.expires)return;
            marker.expires=now+60000;
            loadWeather(marker.city[0],marker.city[1],function(forecast){
                if(layer._map!==map||layer.markers.indexOf(marker)===-1)return;
                marker.forecast=forecast&&typeof forecast.temperature==="number"&&
                    isFinite(forecast.temperature)?forecast:null;
                marker.expires=Date.now()+(marker.forecast?600000:60000);
                if(marker.forecast&&global.WSU_TRACE)global.WSU_TRACE.event("weather-marker",[map.getZoom(),layer.unit]);
                layer.render();
            });
        });
    };
    WeatherLayer.prototype.render=function(){
        var japanese=global.WSU_WEATHER_JAPANESE||
            (global.navigator&&/^ja(?:-|$)/i.test(global.navigator.language));
        var fahrenheit=this.unit===1;
        this.markers.forEach(function(marker){
            var forecast=marker.forecast, element=marker.element, doc=element.ownerDocument;
            element.textContent="";
            if(!forecast)return;
            var name=marker.city[japanese?4:2];
            var reading=Math.round(fahrenheit?forecast.temperature*1.8+32:forecast.temperature)+
                (fahrenheit?"°F":"°C");
            var current=weatherCondition(forecast.code);
            element.setAttribute("aria-label",name+" "+reading+" "+current[1]+" · Open-Meteo");
            element.appendChild(weatherIcon(doc,current[0]));
            var label=doc.createElement("span");
            label.style.cssText="display:inline-block;vertical-align:middle;line-height:15px;";
            label.appendChild(doc.createTextNode(reading));
            var city=doc.createElement("span");
            city.style.cssText="display:block;font-weight:normal;font-size:13px;";
            city.textContent=name;
            label.appendChild(city);
            element.appendChild(label);
        });
        this.positionMarker();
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
