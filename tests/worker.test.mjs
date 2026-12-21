import test from 'node:test';
import assert from 'node:assert/strict';
const next = () => new Promise(resolve => setImmediate(resolve));
const url = 'https://www.youtube.com/watch?v=m18R38V8w1k';
const tab = {id: 4, active:true, windowId:19, url, title: '测试视频 - YouTube', status: 'complete'};
const id = 'abcdefghijklmnopabcdefghijklmnop';
class Event {
  addListener(listener) { this.listener = listener; }
  fire(...args) { return this.listener(...args); }
}

async function setup(settings, playback=true) {
  const installed = new Event(), menu = new Event();
  const actions = new Event(), updates = new Event(), removes = new Event(), messages = new Event(), calls = [];
  let doc = false, session, liveTab = tab, afterCapture;
  const set = (tag) => async (data) => { calls.push([tag, data]); };
  globalThis.chrome = {
    runtime: {
      id,
      getURL: path => 'chrome-extension://' + id + '/' + path,
      async getContexts() { return doc ? [{}] : []; },
      onMessage: messages, onInstalled:installed,
      async sendMessage(msg) {
        calls.push(['recorder', msg]);
        if (msg.type === 'state') return {session};
        if (msg.type === 'start') { session = {...msg, phase: 'recording'}; return {ok:true}; }
        if (msg.type === 'stop' || msg.type === 'discard') { session = null; return {ok:true}; }
      }
    },
    tabCapture:{async getMediaStreamId(arg) { calls.push(['capture', arg]); if(afterCapture)liveTab=afterCapture; return 'test-stream'; }},
    scripting:{async executeScript(arg){calls.push(['play',arg]);return [{result:arg.func.name==='controlFullPlayback' ? (arg.args[0]==='prepare' ? {status:'ready',duration:10} : {status:playback?'ready':'playFailed'}) : playback}];}},
    storage:{local:{get:async()=>({settings}),set:set('store')}},
    contextMenus:{onClicked:menu,remove(_id,cb){cb();},create(data,cb){calls.push(['menu',data]);cb();}},
    sidePanel:{open:set('sidePanel')},
    offscreen:{async createDocument(arg) { calls.push(['offscreen', arg]); doc = true; }},
    action:{onClicked:actions,setBadgeText:set('badge'),setBadgeBackgroundColor:set('badgeColor'),setTitle:set('title'),getBadgeText:async()=>'',getTitle:async()=>''},
    tabs:{onUpdated:updates,onRemoved:removes,get:async()=>liveTab},
    downloads:{async download(arg) { calls.push(['download', arg]); return 7; }}
  };
  await import('../extension/background.js?scenario=' + Math.random().toString(36).slice(2));
  const panel={id,url:'chrome-extension://'+id+'/sidepanel.html'};
  const ask=(type,tabId=4)=>new Promise(resolve=>messages.fire({target:'worker',type,tabId},panel,resolve));
  return {actions,updates,removes,messages,installed,menu,calls,ask,setTab(x){liveTab=x;},afterTabCapture(x){afterCapture=x;},
    async flush(){for(let i=0;i<4;i++)await next();}};
}
test('toolbar only opens the panel; panel button starts and a second click stops', async () => {
  const h = await setup();
  h.actions.fire(tab); await h.flush();
  assert.deepEqual(h.calls.filter(c=>c[0]==='sidePanel'),[['sidePanel',{windowId:19}]]);
  assert.equal(h.calls.filter(c=>c[0]==='capture').length,0);
  assert.equal((await h.ask('panel-toggle')).state,'recording');
  assert.equal(h.calls.filter(c=>c[0]==='capture').length,1);
  assert.deepEqual(h.calls.find(c=>c[0]==='capture')[1],{targetTabId:4});
  assert.equal(h.calls.some(([k,v])=>k==='badge'&&v.text==='REC'),true);
  await h.ask('panel-toggle'); await h.flush();
  assert.equal(h.calls.filter(c=>c[0]==='capture').length,1);
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='stop'&&v.tabId===4),true);
});
test('background navigation and look-alikes cannot start new recording', async () => {
  const h = await setup();
  h.setTab({...tab,url:'https://youtube.com.evil.invalid/watch?v=m18R38V8w1k'});
  assert.equal((await h.ask('panel-toggle')).state,'blocked');
  h.updates.fire(4,{status:'loading'});
  await h.flush();
  assert.equal(h.calls.some(c=>c[0]==='capture'),false);
  assert.equal(h.calls.some(c=>c[0]==='offscreen'),false);
});
test('leaving the captured page asks the recorder to stop and preserves unrelated tabs', async () => {
  const h = await setup();
  await h.ask('panel-toggle'); await h.flush();
  h.updates.fire(999,{status:'loading'}); await h.flush();
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='stop'),false);
  h.updates.fire(4,{status:'loading'});
  await h.flush();
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='stop'&&v.tabId===4),true);
});
test('navigating before capture starts invalidates the request', async () => {
  const h = await setup();
  h.afterTabCapture({...tab,url:'https://example.org/'});
  await h.ask('panel-toggle'); await h.flush();
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='start'),false);
  assert.equal(h.calls.some(([k,v])=>k==='badge'&&v.text==='ERR'),true);
});
test('download is accepted only from offscreen with a local blob', async () => {
  const h = await setup();
  const url = 'blob:chrome-extension://' + id + '/00000000-0000-4000-8000-000000000000';
  const msg={target:'worker',type:'save',url,title:'test',size:250,format:'m4a'};
  const own={id,url:'chrome-extension://'+id+'/offscreen.html'};
  assert.equal(h.messages.fire(msg,{id,url:'https://www.youtube.com/'},()=>{}),false);
  h.messages.fire({...msg,url:'https://evil.invalid/audio'},own,()=>{});
  assert.equal(h.calls.some(c=>c[0]==='download'),false);
  const result=await new Promise(resolve=>h.messages.fire(msg,own,resolve));
  assert.deepEqual(result,{ok:true,downloadId:7});
  const args=h.calls.find(c=>c[0]==='download')[1];
  assert.equal(args.conflictAction,'uniquify');
  assert.equal(args.saveAs,false);
  assert.match(args.filename,/^YouTube Audio\/.* test\.m4a$/);
});

test('a live YouTube player can start even while non-video page resources are loading', async () => {
  const h = await setup();
  h.setTab({...tab,status:'loading'});
  await h.ask('panel-toggle'); await h.flush();
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='start'),true);
});
test('a different pending navigation is rejected before starting', async () => {
  const h = await setup();
  h.setTab({...tab,pendingUrl:'https://example.org/'});
  await h.ask('panel-toggle'); await h.flush();
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='start'),false);
});

test('contact menu opens the settings panel without requesting tab audio', async () => {
  const h=await setup();
  h.installed.fire();
  assert.equal(h.calls.find(c=>c[0]==='menu')[1].id,'youtube-audio-open-settings');
  h.menu.fire({menuItemId:'unrelated'},{windowId:8});
  h.menu.fire({menuItemId:'youtube-audio-open-settings'},{windowId:8});
  await h.flush();
  assert.deepEqual(h.calls.filter(c=>c[0]==='sidePanel'),[['sidePanel',{windowId:8}]]);
  assert.equal(h.calls.some(c=>c[0]==='capture'),false);
});
test('records with a normalized snapshot of the user’s settings', async () => {
  const h=await setup({folder:'项目/音轨',format:'wav',saveAs:true});
  await h.ask('panel-toggle'); await h.flush();
  const req=h.calls.find(([k,v])=>k==='recorder'&&v.type==='start')[1];
  assert.deepEqual(req.settings,{folder:'项目/音轨',format:'wav',saveAs:true,playOnRecord:false});
});
test('uses the configured safe folder and forwards the save picker preference', async()=>{
  const h=await setup();
  const own={id,url:'chrome-extension://'+id+'/offscreen.html'};
  const msg={target:'worker',type:'save',format:'wav',url:'blob:chrome-extension://'+id+'/00000000-0000-4000-8000-000000000000',title:'one',size:20,
    settings:{folder:'项目/音轨',format:'wav',saveAs:true}};
  const result=await new Promise(resolve=>h.messages.fire(msg,own,resolve));
  assert.equal(result.ok,true);
  const args=h.calls.find(c=>c[0]==='download')[1];
  assert.equal(args.saveAs,true);
  assert.match(args.filename,/^项目\/音轨\/.* one\.wav$/);
});

test('untrusted messages and background tabs cannot start recording', async () => {
  const h=await setup();
  const msg={target:'worker',type:'panel-toggle',tabId:4};
  assert.equal(h.messages.fire(msg,{id,url:'https://www.youtube.com/'},()=>{}),false);
  assert.equal(h.messages.fire(msg,{id,url:'chrome-extension://'+id+'/offscreen.html'},()=>{}),false);
  h.setTab({...tab,active:false});
  assert.equal((await h.ask('panel-toggle')).state,'blocked');
  assert.equal(h.calls.some(c=>c[0]==='capture'),false);
});

test('opt-in plays the selected video only after capture starts, never on stop', async () => {
  const h = await setup({playOnRecord:true});
  h.actions.fire(tab);
  await h.flush();
  assert.equal(h.calls.some(([k])=>k==='play'),false);
  assert.equal((await h.ask('panel-toggle')).state,'recording');
  const start=h.calls.findIndex(([k,v])=>k==='recorder' && v.type==='start');
  const play=h.calls.findIndex(([k])=>k==='play');
  assert.ok(play>start && start>=0);
  assert.deepEqual(h.calls[play][1].target,{tabId:4});
  assert.deepEqual(h.calls[play][1].args,[url]);
  await h.ask('panel-toggle');
  assert.equal(h.calls.filter(([k])=>k==='play').length,1);
});

test('autoplay failure preserves the recording and offers manual playback', async () => {
  const h = await setup({playOnRecord:true},false);
  const state=await h.ask('panel-toggle');
  assert.equal(state.state,'recording');
  assert.match(state.detail,/Press Play/);
  assert.equal((await h.ask('panel-state')).detail,state.detail);
});

test('without opt-in, never invokes playback', async () => {
  const h = await setup({playOnRecord:'true'});
  assert.equal((await h.ask('panel-toggle')).state,'recording');
  assert.equal(h.calls.some(([k])=>k==='play'),false);
});

test('full recording only saves on the current top-frame player end signal', async () => {
  const h=await setup();
  await h.ask('panel-full');
  const prepared=h.calls.find(([k,v])=>k==='play' && v.args[0]==='prepare')[1];
  const start=h.calls.find(([k,v])=>k==='recorder'&&v.type==='start')[1];
  assert.equal(prepared.args[2],start.runId);
  const player={id,url,tab:{id:4},frameId:0};
  const ended=(runId,sender=player)=>new Promise(resolve=>{
    const async=h.messages.fire({target:'worker',type:'player-ended',runId},sender,resolve);
    if(!async)resolve(null);
  });
  await ended('stale');
  await ended(start.runId,{...player,frameId:1});
  await ended(start.runId,{...player,url:'https://www.youtube.com/watch?v=another0001'});
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='stop'),false);
  await ended(start.runId);
  assert.equal(h.calls.filter(([k,v])=>k==='recorder'&&v.type==='stop').length,1);
  await ended(start.runId);
  assert.equal(h.calls.filter(([k,v])=>k==='recorder'&&v.type==='stop').length,1);
});

test('when full playback fails, discard the silent recording instead of downloading it', async () => {
  const h=await setup({},false);
  const state=await h.ask('panel-full');
  assert.equal(state.error,true);
  assert.match(state.detail,/video did not start/);
  assert.equal(h.calls.some(([k,v])=>k==='recorder'&&v.type==='discard'),true);
});

test('history records the original video reference, excluding tracking parameters',async()=>{
  const h=await setup();
  const own={id,url:'chrome-extension://'+id+'/offscreen.html'};
  const sourceUrl=url+'&si=tracking&t=24s';
  const msg={target:'worker',type:'save',format:'wav',url:'blob:chrome-extension://'+id+'/00000000-0000-4000-8000-000000000000',title:'one',size:20,sourceUrl};
  const result=await new Promise(resolve=>h.messages.fire(msg,own,resolve));
  assert.equal(result.ok,true);
  assert.equal(h.calls.find(([key])=>key==='store')[1].history[0].sourceUrl,url);
});
