// Run against the generated SvViewModel.js.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(process.argv[2],'utf8');
const first = source.indexOf('this._onLv3WaitComplete=function');
const last = source.indexOf(';this._loadCountryCode=',first);
assert(first>=0 && last>first);
const context={Debug:{log(){}},window:{WSU_ORIGINAL:{parallelDetail:true}},Date:{now:()=>1000}};
let events=[];
const view=context._self={
 _walkDetailDeadline:4000,
 _lv3Timer:{start(){events.push('retry')}},
 _model:{loadHiQualityPanorama(){events.push('load')},isForwardPrefetchPending(){return true}}
};
vm.runInNewContext(source.slice(first,last),context);
for(const held of [{a:true},{b:true},{}]){
 view._isPressingButton=held;
 context._onLv3WaitComplete();
}
view._isPressingButton={a:true};
view._walkDetailDeadline=1000;
context._onLv3WaitComplete();
context.window.WSU_ORIGINAL.parallelDetail=false;
context._onLv3WaitComplete();
assert.deepEqual(events,['retry','retry','load','load','retry']);
console.log('PASS: held forward/back, release, dead end and older plugin');
events=[];
context.window.WSU_ORIGINAL.parallelDetail=true;
view._isPressingButton={};
view._model.loadHiQualityPanorama=()=>false;
context._onLv3WaitComplete();
context.Date.now=()=>15000;
context._onLv3WaitComplete();
assert.deepEqual(events,['retry']);
console.log('PASS: temporary busy state retried, deadline enforced');
