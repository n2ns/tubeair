import {adScripts, configureAds, registeredAds} from './ad-settings.mjs';
import {t,setLanguage,normalizeLanguage,languageReady} from './i18n.mjs';
import {validHistoryItem} from './history.mjs';

function localizePanel() {
  document.documentElement.lang=t('localeTag');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent=t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label',t(el.dataset.label));
}
localizePanel();

import {checkedFolder, normalizeSettings, DEFAULT_SETTINGS} from './settings.mjs';

const form = document.querySelector('#settings');
const folder = document.querySelector('#folder');
const format = document.querySelector('#format');
const saveAs = document.querySelector('#save-as');
const playOnRecord = document.querySelector('#play-on-record');
const save = document.querySelector('#save');
const reset = document.querySelector('#reset');
const status = document.querySelector('#status');
const folderError = document.querySelector('#folder-error');
const fields = [folder,format,saveAs,playOnRecord,save,reset];

function report(text, isError=false) {
  status.textContent = text;
  status.dataset.error = String(isError);
}

function render(settings) {
  folder.value = settings.folder;
  format.value = settings.format;
  saveAs.checked = settings.saveAs;
  playOnRecord.checked = settings.playOnRecord;
  folderError.hidden = true;
  folder.removeAttribute('aria-invalid');
}

async function persist(settings, text) {
  await chrome.storage.local.set({settings});
  render(settings);
  report(text);
}

try {
  const result = await chrome.storage.local.get('settings');
  render(normalizeSettings(result.settings));
  fields.forEach(field=>field.disabled=false);
} catch {
  report(t('loadSettingsFailed'),true);
}

folder.addEventListener('input',()=> {
  folderError.hidden=true;
  folder.removeAttribute('aria-invalid');
  report('');
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const safe = checkedFolder(folder.value);
  if (safe === null) {
    folderError.hidden = false;
    folder.setAttribute('aria-invalid','true');
    folder.focus();
    return;
  }
  save.disabled=true;
  try {
    await persist(normalizeSettings({folder:safe, format:format.value,saveAs:saveAs.checked,playOnRecord:playOnRecord.checked}), t('settingsSaved'));
  } catch {
    report(t('settingsSaveFailed'),true);
  } finally {
    save.disabled=false;
  }
});

reset.addEventListener('click', async () => {
  reset.disabled=true;
  try {await persist(DEFAULT_SETTINGS,t('settingsReset'));}
  catch {report(t('settingsResetFailed'),true);}
  finally {reset.disabled=false;}
});

const record = document.querySelector('#record');
const fullRecord=document.querySelector('#full-record');
const recordLabel = document.querySelector('#record-label');
const recordIndicator = document.querySelector('#record-indicator');
const recordState = document.querySelector('#record-state');
const elapsed = document.querySelector('#elapsed');
const recordHelp = document.querySelector('#record-help');
let commandPending = false;
let refreshVersion = 0;
let previous = {state:'blocked'};

function drawRecorder(info) {
  if (!info?.state) return;
  const {state, startedAt, detail, error} = info;
  previous = info;
  if (record.dataset.state !== state) record.dataset.state = state;
  if (recordIndicator.dataset.state !== state) recordIndicator.dataset.state = state;
  const states = {blocked:t('stateBlocked'), idle:t('stateIdle'), starting:t('stateStarting'), recording:t('stateRecording'), saving:t('stateSaving')};
  const labels = {starting:t('stateStarting'), recording:t('stop'), saving:t('stateSaving')};
  setText(recordState, states[state] || t('checking'));
  setText(recordLabel, labels[state] || t('record'));
  record.disabled = commandPending || !['idle','recording'].includes(state);
  fullRecord.disabled=commandPending || state!=='idle' || !info.fullAllowed;
  recordHelp.dataset.error = String(Boolean(error));
  setText(recordHelp, detail || t('recordHelp'));
  const seconds = state === 'recording' && startedAt ? Math.max(0, Math.floor((Date.now()-startedAt)/1000)) : 0;
  setText(elapsed, String(Math.floor(seconds/60)).padStart(2,'0') + ':' + String(seconds%60).padStart(2,'0'));
}

function setText(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

async function activeTabId() {
  return (await chrome.tabs.query({active:true,currentWindow:true}))[0]?.id;
}

async function refreshRecorder() {
  if (document.hidden || commandPending) return;
  const revision = ++refreshVersion;
  try {
    const tabId = await activeTabId();
    if (!Number.isInteger(tabId)) {
      if (revision === refreshVersion) drawRecorder({state:'blocked', detail:t('noActiveTab')});
      return;
    }
    const info = await chrome.runtime.sendMessage({target:'worker',type:'panel-state',tabId});
    if (revision === refreshVersion && !commandPending) drawRecorder(info);
  } catch {
    if (revision === refreshVersion && !commandPending) drawRecorder({state:'blocked',detail:t('stateError'),error:true});
  }
}

async function issueRecording(type) {
  if (commandPending) return;
  commandPending = true;
  ++refreshVersion;
  record.disabled=true;
  fullRecord.disabled=true;
  const fallback = previous;
  try {
    const tabId = await activeTabId();
    if (Number.isInteger(tabId)) {
      const info = await chrome.runtime.sendMessage({target:'worker',type,tabId});
      commandPending = false;
      drawRecorder(info);
    }
  } catch {
    drawRecorder({...fallback,detail:t('actionFailed'),error:true});
  } finally {
    commandPending = false;
    drawRecorder(previous);
    void refreshRecorder();
  }
}
record.addEventListener('click',()=>void issueRecording('panel-toggle'));
fullRecord.addEventListener('click',()=>void issueRecording('panel-full'));

chrome.tabs.onActivated.addListener(()=>void refreshRecorder());
document.addEventListener('visibilitychange',()=>void refreshRecorder());
setInterval(()=>void refreshRecorder(),850);
void refreshRecorder();

const sections=[document.querySelector('#settings-tab'),document.querySelector('#history-tab')];
const panes=[document.querySelector('#settings-pane'),document.querySelector('#history-pane')];
function selectSection(index,focus=false) {
  sections.forEach((b,i)=>{
    b.setAttribute('aria-selected',String(i===index));
    b.tabIndex=i===index ? 0 : -1;
    panes[i].hidden=i!==index;
  });
  if (focus) sections[index].focus();
  if (index===1) void refreshHistory();
}
sections.forEach((b,i)=>{
  b.addEventListener('click',()=>selectSection(i));
  b.addEventListener('keydown',event=>{
    const n=({ArrowLeft:1-i,ArrowRight:1-i,Home:0,End:1})[event.key];
    if (!Number.isInteger(n)) return;
    event.preventDefault();
    selectSection(n,true);
  });
});

const historyStatus=document.querySelector('#history-status');
const historyList=document.querySelector('#history-list');
let historyRevision=0;
async function refreshHistory() {
  if (panes[1].hidden) return;
  const version=++historyRevision;
  try {
    const {history}=await chrome.storage.local.get('history');
    const rows=(Array.isArray(history) ? history : []).filter(validHistoryItem).slice(0,50);
    const files=await Promise.all(rows.map(row=>
      chrome.downloads.search({id:row.id}).then(a=>a[0]||null,()=>null)));
    if (version!==historyRevision || panes[1].hidden) return;
    historyStatus.textContent=rows.length ? '' : t('historyEmpty');
    const dates=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium',timeStyle:'short'});
    historyList.replaceChildren(...rows.map((row,i)=>{
      const file=files[i];
      const item=document.createElement('li');
      item.className='card history-item';
      const title=document.createElement('strong');
      title.textContent=row.title;
      const meta=document.createElement('p');
      meta.className='helper';
      meta.textContent=dates.format(row.savedAt)+' · '+row.format.toUpperCase();
      const original=document.createElement('a');
      original.href=row.sourceUrl;
      original.target='_blank';
      original.rel='noopener noreferrer';
      original.textContent=row.sourceUrl;
      original.setAttribute('aria-label',t('sourceUrl')+': '+row.sourceUrl);
      item.append(title,meta,original);
      if (file?.state==='complete' && file.exists) {
        const show=document.createElement('button');
        show.type='button';
        show.className='secondary';
        show.textContent=t('showFile');
        show.addEventListener('click',()=>chrome.downloads.show(row.id));
        item.append(show);
      } else {
        const state=document.createElement('p');
        state.className='helper';
        state.textContent=t(file?.state==='in_progress'?'downloadProgress':file?.state==='interrupted'?'downloadInterrupted':'fileMissing');
        item.append(state);
      }
      return item;
    }));
  } catch {
    if (version===historyRevision) historyStatus.textContent=t('historyError');
  }
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if (area==='local' && changes.history) void refreshHistory();
});
chrome.downloads.onChanged.addListener(delta=>{
  if (delta.state || delta.exists) void refreshHistory();
});
chrome.downloads.onErased.addListener(()=>void refreshHistory());

const langSelect=document.querySelector('#ui-language');
const langStatus=document.querySelector('#language-status');
let chosenLanguage=await languageReady;
langSelect.value=chosenLanguage;
langSelect.disabled=false;
localizePanel();
drawRecorder({...previous,detail:undefined});
void refreshRecorder();

function reflectLanguage(value) {
  chosenLanguage=setLanguage(value);
  langSelect.value=chosenLanguage;
  localizePanel();
  report('');
  drawRecorder({...previous,detail:undefined});
  void refreshRecorder();
  void refreshHistory();
}

langSelect.addEventListener('change',async()=>{
  const choice=normalizeLanguage(langSelect.value);
  langSelect.disabled=true;
  try {
    await chrome.storage.local.set({uiLanguage:choice});
    reflectLanguage(choice);
    langStatus.textContent=t('languageSaved');
    langStatus.dataset.error='false';
  } catch {
    langSelect.value=chosenLanguage;
    langStatus.textContent=t('languageError');
    langStatus.dataset.error='true';
  } finally {
    langStatus.hidden=false;
    langSelect.disabled=false;
  }
});
chrome.storage.onChanged.addListener((changes,area)=>{
  if (area==='local' && changes.uiLanguage) reflectLanguage(changes.uiLanguage.newValue);
});

const ads = document.querySelector('#block-ads');
const adsError = document.querySelector('#ads-error');
const origins = chrome.runtime.getManifest().optional_host_permissions;
async function refreshAds() {
  ads.checked = (await registeredAds()).length === adScripts.length && await chrome.permissions.contains({origins});
}
ads.addEventListener('change', async () => {
  ads.disabled = true;
  adsError.hidden = true;
  try {
    if (ads.checked) {
      if (!await chrome.permissions.request({origins})) {
        adsError.hidden = false;
        return;
      }
      await configureAds(true, origins);
    } else {
      await configureAds(false, origins);
      await chrome.permissions.remove({origins});
    }
  } catch {
    adsError.hidden = false;
  } finally {
    await refreshAds();
    ads.disabled = false;
  }
});
chrome.permissions.onRemoved.addListener(refreshAds);
chrome.permissions.onAdded.addListener(refreshAds);
await refreshAds();
ads.disabled = false;
