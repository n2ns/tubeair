import catalog from '../extension/locale-catalog.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {appendHistory,validHistoryItem,HISTORY_LIMIT,originalVideoUrl} from '../extension/history.mjs';

test('history only links approved playback pages, deduplicates, and stays bounded',()=>{
  const source='https://www.youtube.com/watch?v=m18R38V8w1k';
  assert.equal(originalVideoUrl(source+'&t=2'),source);
  assert.equal(originalVideoUrl('javascript:alert(1)'),null);
  assert.equal(originalVideoUrl('https://www.youtube.com.example.org/watch?v=m18R38V8w1k'),null);
  const base={sourceUrl:source,title:'test',format:'m4a',savedAt:1};
  assert.equal(validHistoryItem({...base,id:1,sourceUrl:null}),false);
  let history=[];
  for(let id=0;id<80;id++) history=appendHistory(history,{...base,id});
  assert.equal(history.length,HISTORY_LIMIT);
  assert.equal(appendHistory(history,{...base,id:55}).filter(row=>row.id===55).length,1);
});

test('all UI message keys exist in English, Simplified and Traditional Chinese, and Japanese',async()=>{
  const read=path=>readFile(new URL('../extension/'+path,import.meta.url),'utf8');
  const ui=await Promise.all(['sidepanel.html','sidepanel.js','background.js','offscreen.js'].map(read));
  const used=new Set(ui.join('\n').matchAll(/(?:data-(?:i18n|label)="|\bt\(')([A-Za-z0-9_]+)/g).map(m=>m[1]));
  const manifest=JSON.parse(await read('manifest.json'));
  assert.equal(manifest.default_locale,'en');
  assert.equal(manifest.name,'__MSG_extName__');
  const l=await Promise.all(['en','zh_CN','zh_TW','ja'].map(lang=>read('_locales/'+lang+'/messages.json').then(JSON.parse)));
  for(const [i,locale] of l.entries()){
    const key=['en','zh_CN','zh_TW','ja'][i];
    assert.equal(locale.extName.message,'TubeAir');
    assert.deepEqual(catalog[key],Object.fromEntries(Object.entries(locale).map(([k,v])=>[k,v.message])));
    assert.deepEqual(Object.keys(locale),Object.keys(l[0]));
    for(const key of used)assert.ok(locale[key]?.message,key);
  }
});
