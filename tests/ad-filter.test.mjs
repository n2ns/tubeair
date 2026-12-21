import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {adScripts,adRules,configureAds} from '../extension/ad-settings.mjs';

const source = readFileSync(new URL('../extension/ad-filter.js',import.meta.url),'utf8');
const origin = 'https://www.youtube.com';
function setup() {
  class Response {
    constructor(url){ this.url=url; }
    async json(){ return payload(); }
  }
  const ctx={window:{}, JSON:{parse:JSON.parse}, Response, URL, location:{origin}};
  runInNewContext(source,ctx);
  return ctx;
}
function payload(){
  return {videoDetails:{videoId:'qaTest00001'},streamingData:{formats:[1]},
    adPlacements:[{}],playerAds:[{}],adSlots:[{instreamVideoAdRenderer:{}}]};
}
const clean={videoDetails:payload().videoDetails,streamingData:payload().streamingData};

test('filter initial player data before consumption and restore hooks when stopped',()=>{
  const ctx=setup();
  const page=ctx.window;
  page.ytInitialPlayerResponse=payload();
  assert.deepEqual(page.ytInitialPlayerResponse,clean);
  page[Symbol.for('tabAudio.stopAdFilter')]();
  assert.equal(ctx.JSON.parse,JSON.parse);
  page.ytInitialPlayerResponse=payload();
  assert.deepEqual(page.ytInitialPlayerResponse,payload());
});
test('filter watch navigation chunks without rewriting unrelated JSON',()=>{
  const ctx=setup();
  const parse=data=>ctx.JSON.parse(JSON.stringify(data));
  assert.deepEqual(parse(payload()),clean);
  assert.deepEqual(parse({playerResponse:payload()}),{playerResponse:clean});
  assert.deepEqual(parse([{playerResponse:payload()}]),[{playerResponse:clean}]);
  assert.deepEqual(parse({adSlots:[1]}),{adSlots:[1]});
  assert.deepEqual(parse(null),null);
  assert.throws(()=>ctx.JSON.parse('{'),SyntaxError);
});
test('native response decoding is scoped to same-origin player endpoints',async()=>{
  const ctx=setup();
  for(const path of ['/youtubei/v1/player?test','/youtubei/v1/get_watch']){
    assert.deepEqual(await new ctx.Response(origin+path).json(),clean);
    assert.deepEqual(await new ctx.Response('https://example.org'+path).json(),payload());
  }
  assert.deepEqual(await new ctx.Response(origin+'/youtubei/v1/next').json(),payload());
});
test('enable, upgrade existing fallback, and disable both script worlds and request rules',async()=>{
  let scripts=[adScripts[1]],rules=[];
  const origins=[origin+'/*'];
  globalThis.chrome={
    tabs:{query:async()=>[{id:1}]},
    scripting:{
      getRegisteredContentScripts:async()=>scripts,
      registerContentScripts:async s=>scripts.push(...s),
      unregisterContentScripts:async()=>{scripts=[];},
      executeScript:async()=>{}
    },
    declarativeNetRequest:{updateDynamicRules:async({removeRuleIds,addRules=[]})=>{
      rules=rules.filter(r=>!removeRuleIds.includes(r.id)).concat(addRules);
    }}
  };
  await configureAds(true,origins);
  await configureAds(true,origins);
  assert.equal(scripts.length,2);
  assert.equal(scripts[1].world,'MAIN');
  assert.equal(scripts[1].runAt,'document_start');
  assert.deepEqual(rules,adRules);
  for(const r of rules){
    assert.deepEqual(r.condition.initiatorDomains,['youtube.com']);
    assert.match(r.condition.urlFilter,/^\|\|youtube\.com\/(pagead\/|get_midroll_info\^|youtubei\/v1\/player\/ad_break\^)$/);
  }
  await configureAds(false,origins);
  assert.deepEqual(scripts,[]);
  assert.deepEqual(rules,[]);
});
