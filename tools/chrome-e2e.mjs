import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {readFile, readdir, mkdir, mkdtemp, writeFile} from 'node:fs/promises';

const testDir = process.env.TEST_TOOLS;
const binary = process.env.CHROME_FOR_TESTING;
assert.ok(testDir && binary, 'Set TEST_TOOLS and CHROME_FOR_TESTING');
const req = createRequire(join(testDir, 'package.json'));
const imported = await import(pathToFileURL(req.resolve('puppeteer-core')));
const puppeteer = imported.default?.launch ? imported.default : imported;
const extensionPath = process.env.TEST_EXTENSION_PATH || fileURLToPath(new URL('../extension', import.meta.url));
const fresh = await mkdtemp(join(testDir, 'run-'));
const profile = join(fresh, 'profile');
const downloadDir = join(fresh, 'downloads');
const prefs={folder:process.env.YT_FOLDER ?? 'YouTube Audio',format:process.env.YT_FORMAT ?? 'auto',playOnRecord:process.env.YT_PLAY_ON_RECORD !== '0'};
const outputDir=join(downloadDir,prefs.folder);
const full=process.env.YT_FULL==='1';
const locale=process.env.TEST_LOCALE || 'en';
const fixture = 'https://www.youtube.com/watch?v=qaTest00001';
const outside = 'https://example.invalid/not-youtube';
await mkdir(downloadDir, {recursive:true});
await mkdir(join(profile, 'Default'), {recursive:true});
await writeFile(join(profile, 'Default', 'Preferences'), JSON.stringify({download:{default_directory:downloadDir,prompt_for_download:false,directory_upgrade:true}}));

function sineWav() {
  const rate = 16000;
  const n = 4 * rate;
  const b = Buffer.alloc(44 + 2*n);
  b.write('RIFF',0); b.writeUInt32LE(b.length-8,4);
  b.write('WAVEfmt ',8); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20);
  b.writeUInt16LE(1,22); b.writeUInt32LE(rate,24); b.writeUInt32LE(2*rate,28);
  b.writeUInt16LE(2,32); b.writeUInt16LE(16,34);
  b.write('data',36); b.writeUInt32LE(2*n,40);
  for(let i=0;i<n;i++) b.writeInt16LE(Math.round(0.22*32767*Math.sin(i*2*Math.PI*440/rate)), 44+i*2);
  return b.toString('base64');
}
const html = '<!doctype html><title>Generated 440 Hz audio test - YouTube</title>'
  + '<div id="movie_player"><video id="audio" '+(full?'':'loop')+' src="data:audio/wav;base64,' + sineWav() + '"></video></div>'
  + '<button id="play">Play test signal</button>'
  + '<script>document.querySelector("#play").onclick=()=>document.querySelector("#audio").play()</script>';

async function until(fn, label, timeout = 12500) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(label);
}
async function webms() {
  try {
    return (await readdir(outputDir)).filter(name=>name.match(/\.(m4a|wav)$/i));
  } catch (e) { if(e.code === 'ENOENT') return []; throw e; }
}

const browser = await puppeteer.launch({executablePath:binary, userDataDir:profile,
  headless:process.env.HEADED ? false : true, enableExtensions:true,
  ignoreDefaultArgs:['--mute-audio'],
  args:['--disable-background-networking','--no-first-run','--lang='+locale,'-AppleLanguages','('+locale+')'],
  timeout:20000
});
async function run(){
  const ext = await browser.installExtension(extensionPath);
  const extId = typeof ext === 'string' ? ext : ext.id;
  assert.match(extId, /^[a-p]{32}$/);
  const installed = typeof ext === 'string' ? (await browser.extensions()).get(extId) : ext;
  assert.ok(installed, 'Installed extension not returned');
  const panel=await browser.newPage();
  const panelUrl='chrome-extension://'+extId+'/sidepanel.html';
  await panel.setViewport({width:358,height:640,deviceScaleFactor:2});
  await panel.goto(panelUrl,{waitUntil:'load',timeout:15000});
  await panel.waitForFunction(()=>!document.querySelector('#save').disabled,{timeout:5000});
  const localeGroup=locale.startsWith('zh-Hant') || locale==='zh-TW'?'zh_TW':locale.startsWith('zh')?'zh_CN':locale.startsWith('ja')?'ja':'en';
  const messages=JSON.parse(await readFile(join(extensionPath,'_locales',localeGroup,'messages.json'),'utf8'));
  const read = key=>messages[key].message;
  assert.equal(await panel.$eval('#save',x=>x.textContent),read('save'));
  assert.equal(await panel.$eval('html',x=>x.lang),read('localeTag'));
  if(process.env.YT_LANG_PICK) {
    await panel.waitForFunction(()=>!document.querySelector('#ui-language').disabled,{timeout:5000});
    assert.equal(await panel.$eval('#ui-language',x=>x.value),'auto');
    await panel.select('#format','wav');
    for(const [value,label,lang,history] of [
      ['zh_CN','语言','zh-Hans','录制历史'],['zh_TW','語言','zh-Hant','錄音記錄'],
      ['ja','表示言語','ja','録音履歴'],['en','Language','en','History']
    ]) {
      await panel.select('#ui-language',value);
      await panel.waitForFunction((selected,label,lang,history)=>{
        const p=document.querySelector('#ui-language');
        return p.value===selected && !p.disabled &&
          document.querySelector('label[for=ui-language]').textContent===label &&
          document.documentElement.lang===lang && document.querySelector('#history-tab').textContent===history;
      },{timeout:5000},value,label,lang,history);
      assert.equal(await panel.$eval('#format',x=>x.value),'wav','language selection must preserve the unsaved format');
      if(value==='zh_CN') await panel.screenshot({path:join(fresh,'language-zh.png'),fullPage:true});
    }
    await panel.select('#ui-language','ja');
    await panel.waitForFunction(()=>document.documentElement.lang==='ja'&&!document.querySelector('#ui-language').disabled,{timeout:5000});
    await panel.reload({waitUntil:'load'});
    await panel.waitForFunction(()=>document.querySelector('#ui-language').value==='ja'&&!document.querySelector('#ui-language').disabled &&
      document.documentElement.lang==='ja'&&document.querySelector('#format').value==='auto',{timeout:5000});
    await panel.click('#history-tab');
    await panel.waitForFunction(()=>document.querySelector('#history-status').textContent.includes('録音履歴はまだありません'),{timeout:5000});
    await panel.click('#settings-tab');
    await panel.select('#ui-language','auto');
    await panel.waitForFunction(()=>!document.querySelector('#ui-language').disabled && document.documentElement.lang==='en' &&
      document.querySelector('#history-tab').textContent==='History',{timeout:5000});
    console.log(JSON.stringify({languageSwitch:true,persisted:true,autoRestored:true,unrelatedSettingsPreserved:true,path:fresh}));
    return;
  }
  if(process.env.YT_LOCALE_ONLY) {
    await panel.click('#history-tab');
    assert.equal(await panel.$eval('#history-status',x=>x.textContent),read('historyEmpty'));
    await panel.screenshot({path:join(fresh,'locale-history.png')});
    await panel.click('#settings-tab');
    await panel.screenshot({path:join(fresh,'locale-settings.png'),fullPage:true});
    console.log(JSON.stringify({locale,expected:localeGroup,path:fresh}));
    return;
  }
  await panel.select('#format',prefs.format);
  await panel.click('#folder');
  await panel.evaluate(value=>{
    const input=document.querySelector('#folder');
    input.value=value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  },prefs.folder);
  assert.equal(await panel.$eval('#play-on-record', x=>x.checked),false);
  if (prefs.playOnRecord) await panel.click('#play-on-record');
  await panel.click('#save');
  await panel.waitForFunction(t=>document.querySelector('#status').textContent===t,{timeout:5000},read('settingsSaved'));
  await panel.reload({waitUntil:'load'});
  await panel.waitForFunction((f,p,s)=>!document.querySelector('#save').disabled &&
    document.querySelector('#format').value===f && document.querySelector('#folder').value===p &&
    document.querySelector('#play-on-record').checked===s,
    {timeout:5000},prefs.format,prefs.folder,prefs.playOnRecord);
  await panel.screenshot({path:join(fresh,'sidepanel.png')});
  await panel.close();
  const p = await browser.newPage();
  const useLive = process.env.YT_LIVE === '1';
  const liveUrl = 'https://www.youtube.com/watch?v=m18R38V8w1k';
  const failures = [];
  p.on('pageerror', e => failures.push(e.message));
  if (!useLive) {
    await p.setRequestInterception(true);
    p.on('request', r => {
      if (r.url() === fixture) void r.respond({status:200,contentType:'text/html; charset=utf-8',body:html});
      else if (r.url() === outside) void r.respond({status:200, contentType:'text/html',body:'OK'});
      else if (r.url().startsWith('data:')) void r.continue();
      else void r.abort();
    });
    await p.goto(fixture,{waitUntil:'domcontentloaded',timeout:20000});
    assert.equal(await p.$eval('#audio',a=>a.paused),true);
    if (process.env.YT_AD_TEST) {
      const settings = await browser.newPage();
      await settings.goto(panelUrl);
      const toggle = async checked => {
        await settings.waitForSelector('#block-ads:enabled');
        await settings.click('#block-ads');
        await settings.waitForSelector('#block-ads:enabled',{timeout:30000});
        assert.equal(await settings.$eval('#ads-error', e=>e.hidden),true);
        assert.equal(await settings.$eval('#block-ads', e=>e.checked),checked);
      };
      await p.evaluate(()=>{
        document.body.append(document.createElement('ytd-ad-slot-renderer'));
        document.querySelector('#audio').currentTime=1;
      });
      await toggle(true);
      await p.waitForFunction(()=>getComputedStyle(document.querySelector('ytd-ad-slot-renderer')).display==='none');
      await settings.reload();
      await settings.waitForSelector('#block-ads:checked:enabled');
      await p.$eval('#movie_player',player=>player.className='ad-showing');
      await p.waitForFunction(()=>document.querySelector('video').muted);
      await p.click('#play');
      await p.$eval('#movie_player',player=>{
        const button=document.createElement('button');
        button.className='ytp-skip-ad-button';
        button.onclick=()=>{ window.positionAtSkip=player.querySelector('video').currentTime; player.className=''; };
        player.append(button);
      });
      await p.waitForFunction(()=>!document.querySelector('video').muted);
      assert.ok(await p.evaluate(()=>window.positionAtSkip>=1 && window.positionAtSkip<2));
      await p.evaluate(()=>{
        document.querySelector('video').muted=true;
        document.querySelector('button.ytp-skip-ad-button').remove();
        document.querySelector('#movie_player').className='ad-showing';
      });
      await p.waitForFunction(()=>getComputedStyle(document.querySelector('video')).filter==='brightness(0)');
      await p.$eval('#movie_player',player=>player.className='');
      await p.waitForFunction(()=>getComputedStyle(document.querySelector('video')).filter==='none');
      assert.equal(await p.$eval('#audio',a=>a.muted),true);
      await p.reload();
      await p.$eval('#movie_player',player=>player.className='ad-interrupting');
      await p.waitForFunction(()=>document.querySelector('video').muted);
      await toggle(false);
      await p.waitForFunction(()=>!document.querySelector('video').muted && getComputedStyle(document.querySelector('video')).filter==='none');
      console.log('Ad filtering passed');
      return;
    }
    if (full) {
      await p.$eval('#audio',async a=>{
        a.currentTime=1.5;
        if (a.seeking) await new Promise(resolve=>a.addEventListener('seeked',resolve,{once:true}));
        window.qaRewound=false;
        a.addEventListener('seeked',()=>{ if(a.currentTime<.08) window.qaRewound=true; });
      });
    }
  } else {
    await p.goto(liveUrl,{waitUntil:'domcontentloaded',timeout:15000});
    await p.waitForSelector('#movie_player video', {timeout:8000});
    if (await p.evaluate(()=> document.querySelector('#movie_player video')?.paused)) {
      await p.click('#movie_player .ytp-play-button');
    }
    await p.waitForFunction(()=>{
      const v=document.querySelector('#movie_player video');
      return v && v.duration>240 && v.duration<260 && v.currentTime>0.3 &&
        !v.paused && !v.muted && !document.querySelector('#movie_player.ad-showing');
    }, {timeout:10000});
    if (prefs.playOnRecord) {
      await p.click('#movie_player .ytp-play-button');
      await p.waitForFunction(()=>document.querySelector('#movie_player video')?.paused,{timeout:3000});
    }
  }
  const workerTarget=await browser.waitForTarget(t=>t.type()==='service_worker'&&t.url().includes(extId),{timeout:10000});
  const worker=await workerTarget.worker();
  assert.ok(worker);
  assert.equal(await worker.evaluate(()=>chrome.runtime.getManifest().version), '0.7.0');
  const badge = () => worker.evaluate(async () => {
    const t=(await chrome.tabs.query({active:true,currentWindow:true}))[0];
    return t?.id ? {
      text:await chrome.action.getBadgeText({tabId:t.id}),
      title:await chrome.action.getTitle({tabId:t.id})
    } : {};
  });
  const checkBadge = async expected => until(async()=>{
    const s=await badge();
    if(s.text==='ERR')throw new Error(s.title);
    return s.text===expected;
  }, 'Toolbar did not enter ' + expected);
  const initial=await webms();
  await p.triggerExtensionAction(installed);
  const sideTarget=await browser.waitForTarget(t=>t.url()===panelUrl,{timeout:10000});
  const side=await sideTarget.asPage();
  await side.waitForFunction(()=>!document.querySelector('#record').disabled,{timeout:6500});
  const size=await side.evaluate(()=>['#save','#reset'].map(x=>{
    const {width,height}=document.querySelector(x).getBoundingClientRect();
    return {width,height};
  }));
  assert.deepEqual(size[0],size[1]);
  const before=await badge();
  assert.notEqual(before.text,'REC','clicking the toolbar must not record');
  await side.screenshot({path:join(fresh,'sidepanel-real.png')});
  await side.click(full?'#full-record':'#record');
  await checkBadge('REC');
  if (useLive && prefs.playOnRecord) {
    await p.waitForFunction(()=>document.querySelector('#movie_player video')?.paused===false,{timeout:5000});
  }
  if (!useLive) {
    if (!full && !prefs.playOnRecord) {
      await side.waitForFunction(()=>!document.querySelector('#record').disabled,{timeout:5000});
      assert.equal(await p.$eval('#audio',a=>a.paused),true);
      await p.click('#play');
    }
    await p.waitForFunction(()=>{
      const a=document.querySelector('#audio');
      return !a.paused && a.currentTime>0.08;
    },{timeout:5000});
  }
  if (full) {
    if (!useLive) {
      assert.equal(await p.evaluate(()=>window.qaRewound),true);
      await p.$eval('#audio',a=>a.pause());
      await new Promise(resolve=>setTimeout(resolve,700));
      assert.equal((await badge()).text,'REC','Pausing must not end the recording');
      await p.click('#play');
    }
    await until(async()=> {
      const s=await badge();
      if(s.text==='ERR')throw new Error(s.title);
      return s.text==='OK';
    },'Video ended but automatic save did not happen',useLive?270000:12000);
  } else {
    await new Promise(resolve=>setTimeout(resolve,2200));
    await side.click('#record');
    await checkBadge('OK');
  }
  const names=await until(async()=>{
    const x=(await webms()).filter(n=>!initial.includes(n));return x.length ? x : null;
  },'No completed edit-ready audio download');
  assert.equal(names.length,1);
  const data=await readFile(join(outputDir,names[0]));
  const format=names[0].endsWith('.m4a')?'m4a':'wav';
  if(prefs.format !== 'auto') assert.equal(format,prefs.format);
  assert.equal(format==='m4a'?data.subarray(4,8).toString('ascii'):data.subarray(0,4).toString('ascii'),format==='m4a'?'ftyp':'RIFF');
  assert.ok(data.length>2000);
  const result=await p.evaluate(async base64=>{
    const b=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const c=new AudioContext();
    try {
      const audio=await c.decodeAudioData(b.buffer);
      const s=audio.getChannelData(0), rate=audio.sampleRate;
      let sq=0, crossings=0;
      for(let i=0;i<s.length;i++){
        sq+=s[i]*s[i];
        if(i&&s[i-1]<0&&s[i]>=0)crossings++;
      }
      return {duration:audio.duration,rms:Math.sqrt(sq/s.length),approxHz:crossings*rate/s.length};
    } finally {await c.close();}
  },data.toString('base64'));
  assert.ok(full && useLive ? result.duration>245 && result.duration<258 :
    full ? result.duration>4 && result.duration<6.6 : result.duration>1.75 && result.duration<6,JSON.stringify(result));
  assert.ok(result.rms>0.01,JSON.stringify(result));
  await side.waitForFunction(()=>document.querySelector('#record').dataset.state==='idle',{timeout:5000});
  await side.click('#history-tab');
  await side.waitForSelector('#history-list a',{timeout:6000});
  assert.equal(await side.$eval('#history-list a',a=>a.href),useLive?liveUrl:fixture);
  await side.waitForSelector('#history-list button',{timeout:6000});
  await side.screenshot({path:join(fresh,'history-real.png')});
  if (full || useLive) {
    console.log(JSON.stringify({autoSave:full,historyOriginalUrl:true,path:fresh,browser:await browser.version(),test:useLive?'live public YouTube playback':'finite local audio fixture in real Chrome',outcome:'passed',panelToolbarOnly:true,panelControls:true,equalButtons:true,settingsPersisted:true,playOnRecord:prefs.playOnRecord,folder:prefs.folder,format,bytes:data.length,duration:result.duration,rms:result.rms},null,2));
    return;
  }
  await side.click('#settings-tab');
  assert.ok(result.approxHz>380 && result.approxHz<510,JSON.stringify(result));
  await side.waitForFunction(()=>!document.querySelector('#record').disabled,{timeout:5000});
  await side.click('#record');
  await checkBadge('REC');
  await side.waitForFunction(()=>!document.querySelector('#record').disabled,{timeout:5000});
  assert.equal(await p.$eval('#audio',a=>a.paused),false);
  await new Promise(resolve=>setTimeout(resolve,1250));
  await p.goto(outside,{waitUntil:'domcontentloaded',timeout:10000});
  await until(async()=> (await webms()).filter(n=>!initial.includes(n)).length===2,
    'Switching to another site did not save the partial recording');
  await side.waitForFunction(()=>document.querySelector('#record').disabled,{timeout:5000});
  assert.equal((await webms()).filter(n=>!initial.includes(n)).length,2);
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({browser:await browser.version(), test:'synthetic 440 Hz signal on intercepted HTTPS watch page', outcome:'passed', panelToolbarOnly:true,panelControls:true,equalButtons:true,settingsPersisted:true,playOnRecord:prefs.playOnRecord,folder:prefs.folder,format, bytes:data.length, ...result, navigationAutoStop:true, blocksOffSiteCapture:true},null,2));
}
try { await run(); } finally { await browser.close(); }
