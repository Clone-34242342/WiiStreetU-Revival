// Inserted inside CalibrationDrcViewModel for the recovered US title.
var idleTimer, slideTimer, activeTitle=false;
function stopTitleTimers(){
    activeTitle=false;
    clearTimeout(idleTimer);
    clearTimeout(slideTimer);
    slideTimer=null;
    cancelAutoEnter();
}
function restartIdle(){
    clearTimeout(idleTimer);
    idleTimer=setTimeout(function(){
        if(activeTitle&&!leaving)_self.startSlideshow();
    },60000);
}
function moveTitle(step){
    if(slideTimer||leaving)return;
    cancelAutoEnter();
    restartIdle();
    _self._dispatchSoundEvent2("switch");
    var previous=titleMode;
    titleMode=(titleMode+step+3)%3;
    _self.updateTitleMode(previous);
    slideTimer=setTimeout(function(){slideTimer=null;_self.updateTitleMode();},500);
}
function chooseTitle(index){
    if(slideTimer||leaving)return;
    stopTitleTimers();
    _self._dispatchSoundEvent2("decide");
    [_self.startBalanceBoard,_self.startGamePad,_self.startSlideshow][index]();
}
var oldActive=_self._onActive, oldDeactive=_self._onDeactive, oldHide=_self._onHide;
this._onActive=function(display){
    if(oldActive)oldActive.call(_self,display);
    if(display==="gp"&&!_self.originalMenus){
        activeTitle=true;
        _self.updateTitleMode();
        restartIdle();
    }
};
this._onDeactive=function(display){
    if(display==="gp")stopTitleTimers();
    if(oldDeactive)oldDeactive.call(_self,display);
};
this._onHide=function(display){
    if(display==="gp")stopTitleTimers();
    oldHide.call(_self,display);
};
