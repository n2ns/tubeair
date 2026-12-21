import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../extension/ad-block.js',import.meta.url),'utf8');

function fixture() {
  const events = {}, timers = new Map(), clicks = [];
  let now = 0, id = 0, update, plays = 0;
  const video = {paused:false, muted:false, readyState:4, duration:30, currentTime:6,
    currentSrc:'ad1', playbackRate:1.25, async play(){ plays++; this.paused=false; }};
  const button = {
    matches:()=>false, getClientRects:()=>[{}], checkVisibility:()=>true,
    getBoundingClientRect:()=>({x:0,y:0,width:70,height:40}),
    dispatchEvent:e=>clicks.push(e.type)
  };
  const player = {id:'movie_player', ad:true, isConnected:true, matches:()=>player.ad,
    contains:e=>e===video || e===button, querySelector:()=>video, querySelectorAll:()=>[button]};
  const document = {visibilityState:'visible', createElement:()=>({isConnected:true,remove(){}}),
    addEventListener:(name,fn)=>events[name]=fn, querySelector:()=>null,
    querySelectorAll:()=>player.ad?[player]:[]};
  const context = {document, window:document, location:{pathname:'/watch',href:'https://www.youtube.com/watch?v=qaTest00001'},
    AbortController, MouseEvent:class {constructor(type){this.type=type;}},
    MutationObserver:class {constructor(fn){update=()=>fn([{type:'childList'}]);} observe(){} disconnect(){}},
    performance:{now:()=>now},getComputedStyle:()=>({visibility:'visible'}),
    setTimeout(fn,delay){timers.set(++id,{fn,at:now+delay});return id;},clearTimeout:i=>timers.delete(i)};
  runInNewContext(source,context);
  function advance(ms) {
    now+=ms;
    for(const [i,{fn,at}] of timers) if(at<=now){ timers.delete(i);fn(); }
  }
  return {context,video,player,events,clicks,advance,update,plays:()=>plays,
    finish(){ player.ad=false; update(); }};
}

test('one skip click per ad, accelerate only after progress, restore previous speed and sound',()=>{
  const f=fixture();
  f.advance(1000);
  assert.equal(f.video.playbackRate,1.25);
  f.video.currentTime++;
  f.update();
  assert.equal(f.video.playbackRate,8);
  f.advance(2000);
  assert.deepEqual(f.clicks,['mousedown','mouseup','click']);
  f.events.emptied({target:f.video});
  assert.equal(f.video.playbackRate,1.25);
  f.video.currentSrc='ad2';
  f.video.muted=false;
  f.events.volumechange({target:f.video});
  assert.equal(f.video.muted,true);
  f.update();
  assert.equal(f.clicks.filter(x=>x==='click').length,2);
  f.finish();
  assert.equal(f.video.muted,false);
  assert.equal(f.video.currentTime,7);
});

test('switching sources prevents acceleration, disabling cleans up',()=>{
  const f=fixture();
  f.video.currentSrc='content';
  f.video.currentTime++;
  f.advance(1200);
  assert.equal(f.video.playbackRate,1.25);
  f.context.__tabAudioStopAds();
  assert.equal(f.video.muted,false);
});

test('repair at most one unexpected pause immediately after the ad',()=>{
  const f=fixture();
  f.finish();
  for(let i=0;i<2;i++) {
    f.video.paused=true;
    f.events.pause({target:f.video});
    f.advance(310);
  }
  assert.equal(f.plays(),1);
});
for(const reason of ['keydown','pointerdown','expired','recording','navigation','hidden']) {
  test('do not resume after '+reason,()=>{
    const f=fixture();
    f.finish();
    if(reason==='expired') f.advance(4000);
    else if(reason==='recording') f.context.__tabAudioFullRun={};
    else if(reason==='navigation') f.context.location.href+='2';
    else if(reason==='hidden') f.context.document.visibilityState='hidden';
    else f.events[reason]({isTrusted:true});
    f.video.paused=true;
    f.events.pause({target:f.video});
    f.advance(310);
    assert.equal(f.plays(),0);
  });
}
