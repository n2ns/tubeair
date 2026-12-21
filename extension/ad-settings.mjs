export const adScripts = [
  {id:'youtube-ad-filter', js:['ad-filter.js'], world:'MAIN'},
  {id:'youtube-ads', js:['ad-block.js'], world:'ISOLATED'}
];
const filter = {ids:adScripts.map(s=>s.id)};
export const adRules = ['/pagead/', '/get_midroll_info^', '/youtubei/v1/player/ad_break^'].map((path,i)=>({
  id:810+i, action:{type:'block'},
  condition:{
    initiatorDomains:['youtube.com'], urlFilter:'||youtube.com'+path,
    resourceTypes:['xmlhttprequest','script','image','sub_frame','media','other']
  }
}));

export async function registeredAds() {
  return chrome.scripting.getRegisteredContentScripts(filter);
}

export async function configureAds(enable, origins) {
  const existing = await registeredAds();
  const missing = adScripts.filter(s=>!existing.some(old=>old.id===s.id));
  const rules = chrome.declarativeNetRequest;
  const removeRuleIds = adRules.map(r=>r.id);
  if (enable) {
    await rules.updateDynamicRules({removeRuleIds,addRules:adRules});
    try {
      if (missing.length) await chrome.scripting.registerContentScripts(
        missing.map(s=>({...s,matches:origins,runAt:'document_start'})));
    } catch (error) {
      await rules.updateDynamicRules({removeRuleIds});
      throw error;
    }
  } else {
    await rules.updateDynamicRules({removeRuleIds});
    if (existing.length) await chrome.scripting.unregisterContentScripts({ids:existing.map(s=>s.id)});
  }
  const tabs = await chrome.tabs.query({url:origins});
  // A tab can close between query and injection. New documents use the registrations.
  await Promise.allSettled(tabs.flatMap(({id})=>adScripts.map(({world,js})=>{
    const func = world==='MAIN'
      ? ()=>window[Symbol.for('tabAudio.stopAdFilter')]?.()
      : ()=>globalThis.__tabAudioStopAds?.();
    return chrome.scripting.executeScript({target:{tabId:id},world,...(enable?{files:js}:{func})});
  })));
}
