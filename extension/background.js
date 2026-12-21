import {configureAds, registeredAds} from './ad-settings.mjs';
import {appendHistory,originalVideoUrl} from './history.mjs';
import {t} from './i18n.mjs';
import {MENU_ID, normalizeSettings} from './settings.mjs';
import {fileName, isYouTubeVideo, shouldStopOnUpdate, validDownload, videoKey} from './shared.mjs';
import {controlFullPlayback} from './full-playback.mjs';
import {MAX_DURATION_MS} from './shared.mjs';
const offscreenUrl = chrome.runtime.getURL('offscreen.html');
const panelUrl = chrome.runtime.getURL('sidepanel.html');
let queue = Promise.resolve();
let capturedTab = null;
let playbackNote = null;
let historyQueue=Promise.resolve();

function recordHistory(message,id) {
  const sourceUrl=originalVideoUrl(message.sourceUrl);
  if (!sourceUrl) return Promise.resolve();
  const task=historyQueue.then(async()=>{
    const {history}=await chrome.storage.local.get('history');
    await chrome.storage.local.set({history:appendHistory(history,{id,sourceUrl,title:message.title,format:message.format,savedAt:Date.now()})});
  });
  historyQueue=task.catch(()=>{});
  return historyQueue;
}

function serial(work) {
  const op = queue.then(work);
  queue = op.catch(error => console.warn('[Tab audio]', error.message));
  return op;
}

async function hasRecorder() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [offscreenUrl]
  });
  return contexts.length !== 0;
}

function send(type, data = {}) {
  return chrome.runtime.sendMessage({target: 'offscreen', type, ...data});
}

async function currentSession() {
  return (await hasRecorder()) ? (await send('state'))?.session ?? null : null;
}

async function setBadge(tabId, text, title, color) {
  if (!Number.isInteger(tabId)) return;
  await Promise.allSettled([
    chrome.action.setBadgeText({tabId, text}),
    chrome.action.setBadgeBackgroundColor({tabId, color}),
    chrome.action.setTitle({tabId, title})
  ]);
}

function openSettings(tab) {
  if (Number.isInteger(tab?.windowId)) {
    void chrome.sidePanel.open({windowId:tab.windowId})
      .catch(error=>console.warn('[Tab audio panel]', error.message));
  }
}

async function upgradeAds() {
  const origins = chrome.runtime.getManifest().optional_host_permissions;
  if ((await registeredAds()).length && await chrome.permissions.contains({origins})) {
    await configureAds(true, origins);
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details?.reason === 'update') void upgradeAds().catch(error=>console.warn('[Ads]',error.message));
  chrome.contextMenus.remove(MENU_ID, () => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create({id: MENU_ID, title: t('openPanel'), contexts: ['action']}, () => {
      void chrome.runtime.lastError;
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) openSettings(tab);
});
chrome.action.onClicked.addListener(openSettings);

const blocked = detail => ({state:'blocked',detail});

function acceptsFull(raw) {
  if (!isYouTubeVideo(raw)) return false;
  const url=new URL(raw);
  return url.pathname==='/watch' && ['www.youtube.com','youtube.com'].includes(url.hostname) && !url.searchParams.has('list');
}

async function fullPlayer(tabId, command, url, runId) {
  const [r]=await chrome.scripting.executeScript({
    target:{tabId},func:controlFullPlayback,args:[command,url,runId]
  }).catch(()=>[]);
  return r?.result ?? {status:'playerUnavailable'};
}

async function saveRecording(tabId, runId) {
  if (runId) await fullPlayer(tabId,'cancel','',runId);
  await setBadge(tabId, '…', t('badgeSaving'), '#915c14');
  await send('stop', {tabId});
}


async function panelState(tabId) {
  const s = await currentSession();
  if (s?.tabId === tabId) {
    return {state:s.phase, startedAt:s.startedAt ?? null, detail:s.phase==='recording' && playbackNote?.tabId===tabId ? playbackNote.detail : s.runId ? t('fullActive') : undefined};
  }
  if (s) return blocked(t('otherTab'));
  const tab = await chrome.tabs.get(tabId).catch(()=>null);
  if (!tab?.active || !isYouTubeVideo(tab.url)) {
    return blocked(t('openVideo'));
  }
  const fullAllowed=acceptsFull(tab.url);
  const badge = await chrome.action.getBadgeText({tabId}).catch(()=> '');
  if (badge === 'OK') return {state:'idle', fullAllowed, detail:t('saveSubmitted')};
  if (badge === 'ERR') {
    const title = await chrome.action.getTitle({tabId}).catch(()=> '');
    return {state:'idle', fullAllowed, detail:title || t('retryRecording'), error:true};
  }
  return {state:'idle', fullAllowed};
}

// Serialized by Chrome into the active tab's isolated world. No persistent site access.
export async function playCurrentVideo(expectedUrl) {
  if (location.href !== expectedUrl || document.visibilityState !== 'visible') return true;
  const shorts = document.querySelector('ytd-reel-video-renderer[is-active]');
  const video = location.pathname.startsWith('/shorts/')
    ? shorts?.querySelector('video') ?? document.querySelector('reel-video-in-sequence[is-active] video')
    : document.querySelector('#movie_player video, ytmusic-player video');
  if (!video) return false;
  if (!video.paused) return true;
  // Do not rewind, unmute, skip, or change the video's play position.
  return await new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), 2000);
    Promise.resolve().then(() => video.play()).then(() => {
      clearTimeout(timer);
      resolve(!video.paused);
    }, () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

async function toggleFromPanel(tabId, full=false) {
  let runId;
  let fullStarted=false;
  const tab = await chrome.tabs.get(tabId).catch(()=>null);
  if (!tab?.active) return blocked(t('switchVideo'));
  try {
    const active = await currentSession();
    if (active) {
      if (active.tabId !== tabId) return blocked(t('otherTab'));
      if (active.phase === 'recording') {
        if (full) return {state:'recording',startedAt:active.startedAt};
        await saveRecording(tabId,active.runId);
        return {state:'saving'};
      }
      return {state:active.phase, startedAt:active.startedAt ?? null};
    }
    if (!isYouTubeVideo(tab.url)) return blocked(t('openVideo'));
    if (full && !acceptsFull(tab.url)) return {state:'idle',detail:t('fullUnavailable'),error:true};
    if (!(await hasRecorder())) {
      await chrome.offscreen.createDocument({
        url:'offscreen.html', reasons:['USER_MEDIA'],
        justification:t('captureReason')
      });
    }
    await setBadge(tabId, '…', t('stateStarting'), '#915c14');
    const key = videoKey(tab.url);
    const stored = await chrome.storage.local.get('settings');
    const settings = normalizeSettings(stored.settings);
    let token;
    if (!full) token = await chrome.tabCapture.getMediaStreamId({targetTabId:tabId});
    const liveTab = await chrome.tabs.get(tabId);
    if (!liveTab.active || videoKey(liveTab.url) !== key ||
        (liveTab.pendingUrl && videoKey(liveTab.pendingUrl) !== key)) {
      throw new Error(t('pageChanged'));
    }
    let fullDuration;
    if (full) {
      runId=crypto.randomUUID();
      const prepared=await fullPlayer(tabId,'prepare',liveTab.url,runId);
      if (prepared.status!=='ready') throw new Error(t(prepared.status));
      fullDuration=prepared.duration;
      token=await chrome.tabCapture.getMediaStreamId({targetTabId:tabId});
      const confirmed=await chrome.tabs.get(tabId);
      if (!confirmed.active || confirmed.url!==liveTab.url ||
          (confirmed.pendingUrl && confirmed.pendingUrl!==confirmed.url)) throw new Error(t('pageChanged'));
      if (!Number.isFinite(fullDuration) || fullDuration*1000+4500>MAX_DURATION_MS) throw new Error(t('wholeTooLong'));
    }
    capturedTab = tabId;
    playbackNote = null;
    const response = await send('start',{
      token,tabId,key,settings,runId,fullDuration,sourceUrl:liveTab.url,title:String(tab.title || 'YouTube').slice(0,250)
    });
    if (!response?.ok) throw new Error(response?.error || t('captureFailed'));
    await setBadge(tabId,'REC',t('badgeRecording'),'#b21d28');
    if (full) {
      fullStarted=true;
      const played=await fullPlayer(tabId,'run',liveTab.url,runId);
      if (played.status!=='ready') throw new Error(t(played.status));
    } else if (settings.playOnRecord) {
      const [result] = await chrome.scripting.executeScript({
        target:{tabId}, func:playCurrentVideo, args:[liveTab.url]
      }).catch(() => []);
      if (result?.result !== true) {
        playbackNote = {tabId,detail:t('playManually')};
      }
    }
    return {state:'recording', startedAt:response.startedAt ?? null, detail:playbackNote?.detail ?? (full ? t('fullActive') : undefined)};
  } catch (error) {
    if (runId) await fullPlayer(tabId,'cancel','',runId);
    if (fullStarted) await send('discard',{tabId,runId}).catch(()=>{});
    capturedTab = null;
    const known=['playerUnavailable','fullUnavailable','adPlaying','disableLoop','playFailed','wholeTooLong','pageChanged','captureFailed','audioNotSupported'].map(t);
    const detail = known.includes(error.message) ? error.message : t('retryRecording');
    await setBadge(tabId,'ERR',detail,'#a12b31');
    return {state:'idle', detail, error:true};
  }
}

async function endOnNavigation(tabId, change) {
  if (capturedTab !== null && capturedTab !== tabId) return;
  const session = await currentSession();
  if (shouldStopOnUpdate(session, tabId, change)) await saveRecording(tabId,session.runId);
}

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'loading' || typeof change.url === 'string') {
    void serial(() => endOnNavigation(tabId, change));
  }
});
chrome.tabs.onRemoved.addListener(tabId => {
  void serial(() => endOnNavigation(tabId, {status:'loading'}));
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.target !== 'worker') return false;

  if (sender.url === panelUrl && Number.isInteger(message.tabId)) {
    const work = message.type === 'panel-state' ? panelState(message.tabId)
      : message.type === 'panel-toggle' || message.type === 'panel-full'
        ? serial(() => toggleFromPanel(message.tabId,message.type==='panel-full')) : null;
    if (!work) return false;
    work.then(respond,()=>respond({
      state:'idle',error:true,detail:t('stateError')
    }));
    return true;
  }
  if (message.type==='player-ended' && sender.frameId===0 && Number.isInteger(sender.tab?.id) &&
      acceptsFull(sender.url) && typeof message.runId==='string') {
    void serial(async()=>{
      const session=await currentSession();
      if (session?.phase!=='recording' || session.tabId!==sender.tab.id ||
          session.runId!==message.runId || session.key!==videoKey(sender.url)) return;
      // Let the tab-audio output drain its short tail before saving.
      await new Promise(resolve=>setTimeout(resolve,220));
      await saveRecording(session.tabId,session.runId);
    }).then(()=>respond({ok:true}),()=>respond({ok:false}));
    return true;
  }
  if (sender.url !== offscreenUrl) return false;

  if (message.type === 'save') {
    if (!validDownload(message, chrome.runtime.id)) {
      respond({ok:false,error:t('nothingSaved')});
      return false;
    }
    const settings = normalizeSettings(message.settings);
    chrome.downloads.download({
      url:message.url, filename:fileName(message.title,new Date(),message.format,settings.folder),
      conflictAction:'uniquify', saveAs:settings.saveAs
    }).then(async downloadId=>{
      await recordHistory(message,downloadId);
      respond({ok:true,downloadId});
    },
      error=>respond({ok:false,error:error.message}));
    return true;
  }

  if (message.type === 'finished' && Number.isInteger(message.tabId)) {
    capturedTab = null;
    playbackNote = null;
    if (typeof message.runId==='string') void fullPlayer(message.tabId,'cancel','',message.runId);
    if (message.discarded) { respond({ok:true}); return false; }
    const saved = Boolean(message.ok);
    void setBadge(message.tabId,saved ? 'OK' : 'ERR',
      saved ? t('saveSubmitted') : t('nothingSaved'),
      saved ? '#22745a' : '#a12b31');
    respond({ok:true});
  }
  return false;
});
