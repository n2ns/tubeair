import test from 'node:test';
import assert from 'node:assert/strict';

const id = 'abcdefghijklmnopabcdefghijklmnop';
const tabId = 9;
const ping = () => new Promise(resolve=>setImmediate(resolve));

async function setup({deny=false, aac=true} = {}) {
  const out = [], tracks = [], contexts = [];
  let listener;
  class Track extends EventTarget {
    readyState = 'live';
    stop(){this.readyState='ended'; out.push(['track-stop']);}
  }
  class AudioGraph {
    state='suspended';
    destination={};
    constructor(){contexts.push(this);}
    createMediaStreamSource(){return {connect:()=>out.push(['loopback'])};}
    async resume(){this.state='running';}
    async close(){this.state='closed';}
  }
  class Recorder extends EventTarget {
    static isTypeSupported(s){return s==='audio/webm;codecs=opus' || (aac&&s==='audio/mp4;codecs=mp4a.40.2');}
    state='inactive';
    start(slice){this.state='recording';out.push(['recording',slice]);}
    stop(){
      if(this.state!=='recording')return;
      this.state='inactive';
      const d=new Event('dataavailable');
      Object.defineProperty(d,'data',{value:new Blob(['synthetic sample'])});
      this.dispatchEvent(d); this.dispatchEvent(new Event('stop'));
    }
  }
  globalThis.chrome = {runtime:{id,
    onMessage:{addListener(fn){listener=fn;}},
    async sendMessage(msg){out.push(['message',msg]);return {ok:true,downloadId:3};}
  }};
  Object.defineProperty(globalThis,'navigator',{value:{mediaDevices:{async getUserMedia(spec){
    out.push(['constraints',spec]); if (deny) throw new Error('permission denied');
    const t = new Track(); tracks.push(t);return {getTracks:()=>[t],getAudioTracks:()=>[t]};
  }}},configurable:true});
  globalThis.MediaRecorder=Recorder;
  globalThis.AudioContext=AudioGraph;
  globalThis.OfflineAudioContext=class { async decodeAudioData(){ return {numberOfChannels:1,sampleRate:48000, getChannelData:()=>Float32Array.of(0.5,-0.5)}; } };
  await import('../extension/offscreen.js?scenario=' + Math.random().toString(36).slice(2));
  const message=(type, body={})=>new Promise(resolve=>listener({target:'offscreen',type,...body},{id},resolve));
  return {out,tracks,contexts,message};
}
const startArgs = {tabId,key:'m18R38V8w1k',title:'示例',token:'token'};

test('recorder uses tab audio only, restores playback, finalizes once, and closes audio devices',async()=>{
  const realTimer=globalThis.setTimeout;
  globalThis.setTimeout = (fn, delay, ...args) => {
    const t=realTimer(fn,delay,...args);
    if (delay>=4000) t.unref();
    return t;
  };
  try {
    const h=await setup();
    const started=await h.message('start',startArgs);
    assert.equal(started.ok,true);
    assert.ok(Number.isFinite(started.startedAt));
    const cs=h.out.find(x=>x[0]==='constraints')[1];
    assert.deepEqual(cs,{audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:'token'}},video:false});
    assert.equal(h.out.some(x=>x[0]==='loopback'),true);
    assert.equal((await h.message('state')).session.phase,'recording');
    await h.message('stop',{tabId:202});
    assert.equal((await h.message('state')).session.phase,'recording');
    await h.message('stop',{tabId});
    await ping(); await ping();
    assert.equal(h.out.filter(([k,v])=>k==='message'&&v.type==='save').length,1);
    assert.equal(h.out.find(([k,v])=>k==='message'&&v.type==='save')[1].format,'m4a');
    assert.equal(h.out.some(([k,v])=>k==='message'&&v.type==='finished'&&v.ok),true);
    assert.equal(h.tracks[0].readyState,'ended');
    assert.equal(h.contexts[0].state,'closed');
    assert.equal((await h.message('state')).session,null);
  } finally {globalThis.setTimeout=realTimer;}
});

test('a failed capture never reports success or offers a download',async()=>{
  const h=await setup({deny:true});
  const r=await h.message('start',startArgs);
  assert.deepEqual(r,{ok:false,error:'permission denied'});
  assert.equal((await h.message('state')).session,null);
  assert.equal(h.out.some(([k])=>k==='message'),false);
});

test('when AAC is unavailable, stop saves a locally converted WAV', async () => {
  const realTimer=globalThis.setTimeout;
  globalThis.setTimeout=(fn,delay,...args)=>{
    const t=realTimer(fn,delay,...args);
    if(delay>=4000)t.unref();
    return t;
  };
  try {
    const h=await setup({aac:false});
    const started=await h.message('start',startArgs);
    assert.equal(started.ok,true);
    assert.ok(Number.isFinite(started.startedAt));
    await h.message('stop',{tabId});
    await ping(); await ping();
    const msg=h.out.find(([k,v])=>k==='message'&&v.type==='save')[1];
    assert.equal(msg.format,'wav');
    assert.equal(msg.size,48);
    assert.equal(h.contexts[0].state,'closed');
  } finally {globalThis.setTimeout=realTimer;}
});
