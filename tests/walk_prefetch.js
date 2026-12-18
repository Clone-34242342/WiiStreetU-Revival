// Exercise the generated SvModel metadata callback in both delivery orders.
const assert = require('node:assert/strict');
const source = require('node:fs').readFileSync(process.argv[2], 'utf8');
const start = source.indexOf('this._onSuccessJSON=function');
const end = source.indexOf(';var earlyDetail=', start);
assert(start >= 0 && end > start);
for (const order of [['cache','goto'], ['goto','cache'], ['cache']]) {
    const requests = [];
    const model = {
        DOWNLOAD_TYPE:{SPLIT_WORD:'#', CACHE:'cache', GOTO:'goto', QUALITY:'quality'},
        _checkMetaFormat:()=>true, _placeHistory:{append(){}}, traceBalancePanorama(){},
        _downloadPanoramaDataByJSON(data, level){requests.push(level)}
    };
    const context = {
        _self:model, Debug:{log(){}}, arrivalZoom:()=>1,
        window:{WSU_ORIGINAL:{walkingDestination:order.length===2?'target':null}},
        gm:{models:{SvModel:{MOVE_TYPE:{ARROW:'arrow'}}}}
    };
    require('node:vm').runInNewContext(source.slice(start,end), context);
    for (const type of order) context._onSuccessJSON({
        tag:'arrow#'+type+'#2', data:{Location:{panoId:'target'},Data:{}}
    });
    assert.deepEqual(requests,order.length===2?[1]:[2]);
}
