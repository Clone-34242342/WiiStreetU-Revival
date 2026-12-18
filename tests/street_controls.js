const assert=require("node:assert/strict");
global.window={WSU_ORIGINAL:{originalMenus:false},WSU_SLIDESHOW_SPOTS:[{panoidsv:"test",latsv:1,lngsv:2,yawsv:30}]};
global.google={maps:{LatLng:function(x,y){this.lat=x;this.lng=y;}}};
require("../payload/street-controls.js");
const controls=window.WSU_STREET_CONTROLS;
const ko={observable:v=>(...args)=>args.length?(v=args[0]):v};
let roll=0, jumps=0;
const view={views:{gp:{visible:()=>true}},_model:{getFrontArrow:()=>({yaw:360,index:2}),
getLookAt:()=>({yaw:0,pitch:0.002,roll}),getFov:()=>30},_cachedPanoList:["old"],_jogResult:99,
goToByPanoIdAndLatLng(id){assert.equal(id,"test");jumps++;}};
const map={isTrainingMode:()=>view._isTrainingMode,isActiveTrainingMap:()=>false,_dispatchSoundEvent2(){}};
controls.bind(map,ko);controls.bind(view,ko);
assert.equal(controls.hit(view,427,300),2);
assert.equal(controls.hit(view,427,361),-1);
roll=.25;
assert.equal(controls.hit(view,490,240),2);
assert.equal(controls.hit(view,360,240),-1);
map.toggleWalk();
const state=view.recoveredWalk;
assert.equal(state.enabled(),false);
view._isTrainingMode=true;
assert.equal(controls.hit(view,490,240),-1);
map.toggleWalk();
assert.equal(state.step(view),false);
assert.equal(state.remaining(),5);
for(let i=4;i>0;i--){assert.equal(state.step(view),false);state.moved(view);assert.equal(state.remaining(),i);}
assert.equal(state.step(view),true);
assert.equal(jumps,1);assert.equal(state.remaining(),5);
map.toggleWalk();assert.equal(state.enabled(),false);
window.WSU_ORIGINAL.originalMenus=true;
map.toggleWalk();assert.equal(state.enabled(),false);
view._isTrainingMode=false;
assert.equal(controls.hit(view,490,240),-1);
console.log("PASS: rotated touch, training gates, rejected step, fifth move, legacy controls");

// Exercise the generated controller functions when given a prepared US app.
if (process.argv[2]) {
    const src=require("fs").readFileSync(process.argv[2]+"/js/gm/views/SvViewModel.js","utf8");
    const run=require("vm").runInNewContext;
    const events=[];
    let mirror=false, place=null, guide=false;
    const ctx={window,Debug:{log(){}},Config:{SaveData:{Key:{SV_PLACE:"place"}}},
        CacheData:{getInstance:()=>({save:(k,v)=>events.push(v),loadJSON:()=>place})},
        _self:{usesLaterStreetControls:view.usesLaterStreetControls,
        _isFirstGuideVisible:()=>guide,_dispatchSoundEvent2:id=>events.push(id),
        isDisplaySv:value=>value===undefined?mirror:mirror=value,
        requestReplaceView:(a,b,id,screen)=>events.push(id,screen),
        _isSetUiFlag:()=>false,_enumUiFlag:{},_xFlag:0,
        _model:{setFreeze(){throw Error("camera entered");}}}};
    function handler(name){
        const start=src.indexOf("this."+name+"=function");
        assert.ok(start>=0);
        const end=src.indexOf("};this.",start);
        assert.ok(end>start);
        return run("("+src.slice(start,end+1).split("=").slice(1).join("=")+")",ctx);
    }
    const toggle=handler("toggleDisplay");
    const camera=handler("onClickCameraButton");
    window.WSU_ORIGINAL.originalMenus=false;
    toggle();assert.deepEqual(events,[]);
    window.WSU_ORIGINAL.tvMapAndSatellite=true;
    guide=true;toggle();assert.deepEqual(events,[]);
    guide=false;toggle();toggle();
    assert.deepEqual(events.splice(0),["mirror-to-sv-tv","mirror-to-sv","#sv-view","tv","true",
        "mirror-to-map-tv","mirror-to-map","#map-view","tv","false"]);
    camera();assert.equal(ctx._self._cameraMode,undefined);
    place={};assert.throws(camera,/camera entered/);
    window.WSU_ORIGINAL.originalMenus=true;
    toggle();assert.deepEqual(events,["mirror-to-sv-tv","#sv-view","tv","true"]);
    console.log("PASS: prepared TV switch, both sound events, startup guards, legacy audio");
}
if (process.argv[2]) {
    const src=require("node:fs").readFileSync(process.argv[2]+"/js/gm/views/SvViewModel.js","utf8");
    const start=src.indexOf("if(_self._jogResult>100");
    const end=src.indexOf("_self.jogMeter(0)",start);
    assert.ok(start>0 && end>start);
    const jog=new Function("_self","window","rotateCounter","traceBoardGate",src.slice(start,end));
    let accepted=false, normal=0, denied=0;
    Object.assign(view,{_isTrainingMode:true,_xFlag:0,_playWalkForwardWbcSound(){},
        _processBeforeMove(){normal++;}});
    view._model.gotoFrontPanorama=()=>accepted;
    window.WSU_ORIGINAL.originalMenus=false;
    map.toggleWalk();
    function tick(){view._jogResult=101;jog(view,window,0,()=>denied++);}
    tick();assert.equal(denied,1);assert.equal(state.remaining(),5);
    accepted=true;
    for(let n=0;n<5;n++) tick();
    assert.equal(normal,4);assert.equal(jumps,2);assert.equal(state.remaining(),5);
    map.toggleWalk();
    for(let n=0;n<5;n++) tick();
    assert.equal(normal,9);assert.equal(jumps,2);
    console.log("PASS: generated Balance Board movement with Random Walk on and off");
}
