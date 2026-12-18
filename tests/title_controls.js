const fs=require("fs"),vm=require("vm"),assert=require("node:assert/strict");
const timers=new Map(), calls=[],gm={views:{}};
const modes=[0,1,2].map(()=>{const c=new Set();c.remove=c.delete;return {classList:c,querySelector(){}}});
const root={querySelector(){},querySelectorAll:()=>modes,ownerDocument:{body:{classList:new Set()}}};
const buttons={GAMEPAD_LEFT:1,GAMEPAD_RIGHT:2,GAMEPAD_A:3};
function Base(){
 this.onControllerDown=b=>this._onControllerDown(b);
 this.getElement=()=>root;
 this._dispatchSoundEvent2=(...args)=>calls.push(args);
 this._dispatchStopBgmEvent=()=>{};
}
const ctx={gm,namespace(){},window:{WSU_ORIGINAL:{originalMenus:false}},nwf:{input:{ControllerButton:buttons}},
 setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout(fn){timers.delete(fn)},
 define(deps,f){f({observable(value){return function(next){if(arguments.length)value=next;return value}}},{},{},{},{},{},Base)}};
vm.runInNewContext(fs.readFileSync(process.argv[2],"utf8"),ctx);
const v=new gm.views.CalibrationDrcViewModel();
v._onShow("gp");v._onActive("gp");
assert.deepEqual(calls[0],["init",true]);
function fire(ms){const fn=[...timers].find(x=>x[1]===ms)[0];timers.delete(fn);fn()}
v.onControllerDown(2);
assert(modes[0].classList.has("left-to-right"));
v.onControllerDown(1);assert.equal(calls.length,2);
fire(500);assert(modes[2].classList.has("center"));
v.onControllerDown(1);fire(500);assert(modes[1].classList.has("center"));
v._onDeactive("gp");assert.equal(timers.size,0);
v._onActive("gp");v.startSlideshow=()=>calls.push("idle");fire(60000);
assert.equal(calls.pop(),"idle");
v.startBalanceBoard=()=>calls.push("board");v.selectTitleMode(0);
assert.equal(calls.pop(),"board");
console.log("PASS title music, wrap, input lock, idle, touch");
