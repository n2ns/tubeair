import {t} from './i18n.mjs';
import {normalizeSettings} from './settings.mjs';
import {encoderProfiles, wavFromRecording} from './formats.mjs';
import {MAX_BYTES, MAX_DURATION_MS} from './shared.mjs';

let current = null;


function snapshot() {
  if (!current) return null;
  const {tabId, key, phase, startedAt, runId} = current;
  return {tabId, key, phase, startedAt, runId};
}

async function clearMedia(s) {
  clearTimeout(s.limit);
  s.stream?.getTracks().forEach(track => track.stop());
  if (s.context && s.context.state !== 'closed') {
    await s.context.close().catch(() => {});
  }
}

function notify(s, ok, error) {
  return chrome.runtime.sendMessage({target: 'worker', type: 'finished',
    tabId: s.tabId, runId:s.runId, discarded:Boolean(s.discarded), ok, error, format:s.profile?.ext}).catch(() => {});
}

function stop(s) {
  s.stopRequested = true;
  if (s.recorder?.state === 'recording') {
    s.phase = 'saving';
    s.recorder.stop();
  }
}

async function finish(s) {
  if (s.finished) return;
  s.finished = true;
  s.phase = 'saving';
  await clearMedia(s);
  let ok = false;
  let error = s.error;
  let url;
  try {
    if (s.discarded) return;
    if (error) throw new Error(error);
    const captured = new Blob(s.chunks, {type:s.profile.blobType});
    s.chunks.length = 0;
    if (!captured.size || captured.size > MAX_BYTES) throw new Error('没有可用的标签页音频。');
    let blob;
    try { blob = s.profile.ext === 'wav' ? await wavFromRecording(captured) : captured; }
    catch { throw new Error('这段音频没能转成 WAV，未保存空文件。'); }
    url = URL.createObjectURL(blob);
    const result = await chrome.runtime.sendMessage({target: 'worker', type: 'save',
      url, size: blob.size, title: s.title, sourceUrl:s.sourceUrl, format:s.profile.ext, settings:s.settings});
    if (!result?.ok) throw new Error(result?.error || 'Chrome 未保存录音。');
    ok = true;
  } catch (e) {
    error = e.message;
  } finally {
    if (url) setTimeout(() => URL.revokeObjectURL(url), 120_000);
    if (current === s) current = null;
    await notify(s, ok, error);
  }
}

async function start(message) {
  if (current) return {ok: false, error: '已有录音正在进行。'};
  if (!Number.isInteger(message.tabId) || typeof message.key !== 'string' ||
      typeof message.token !== 'string' || typeof message.title !== 'string') {
    return {ok: false, error: '录音请求不完整。'};
  }

  const s = current = {tabId: message.tabId, key: message.key, title: message.title,
    runId:message.runId, sourceUrl:message.sourceUrl, settings:normalizeSettings(message.settings), phase: 'starting', chunks: [], total: 0, finished: false};
  try {
    let profiles = encoderProfiles(type=>MediaRecorder.isTypeSupported(type), s.settings.format);
    if (s.runId && profiles.length) {
      profiles=profiles.filter(profile=>message.fullDuration*1000+4500 <= (profile.limitMs || MAX_DURATION_MS));
      if (!profiles.length) throw new Error(t('wholeTooLong'));
    }
    if (!profiles.length) throw new Error(t('audioNotSupported'));
    s.stream = await navigator.mediaDevices.getUserMedia({
      audio: {mandatory: {chromeMediaSource: 'tab', chromeMediaSourceId: message.token}},
      video: false
    });
    if (s.stopRequested) throw new Error('视频页面已切换，没有开始录音。');
    const track = s.stream.getAudioTracks()[0];
    if (!track || track.readyState !== 'live') throw new Error('标签页没有可录的音频轨。');

    // Chrome captures tab audio instead of playing it directly; loop it back
    // to its normal output privately. Do not query any microphone or other tab.
    s.context = new AudioContext();
    s.context.createMediaStreamSource(s.stream).connect(s.context.destination);
    let timer;
    try {
      await Promise.race([s.context.resume(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Chrome 未恢复标签页播放声，请再试。')), 4000);
      })]);
    } finally { clearTimeout(timer); }
    if (s.stopRequested) throw new Error('视频页面已切换，没有开始录音。');

    let lastError;
    for (const profile of profiles) {
      try {
        const recorder = new MediaRecorder(s.stream, {mimeType: profile.mimeType, audioBitsPerSecond: 192_000});
        recorder.addEventListener('dataavailable', event => {
          if (!event.data?.size) return;
          if (s.total + event.data.size > MAX_BYTES) { stop(s); return; }
          s.total += event.data.size;
          s.chunks.push(event.data);
        });
        recorder.addEventListener('error', () => {
          s.error = 'Chrome 录音发生错误，未保存。';
          if (recorder.state === 'recording') stop(s);
          else void finish(s);
        });
        recorder.addEventListener('stop', () => void finish(s), {once: true});
        recorder.start(1000);
        s.recorder = recorder;
        s.profile = profile;
        break;
      } catch (error) { lastError = error; }
    }
    if (!s.recorder) throw lastError || new Error('没有可用的录音格式。');
    track.addEventListener('ended', () => stop(s), {once: true});
    s.phase = 'recording';
    s.startedAt = Date.now();
    s.limit = setTimeout(() => stop(s), s.profile.limitMs || MAX_DURATION_MS);
    return {ok: true, startedAt:s.startedAt};
  } catch (e) {
    await clearMedia(s);
    if (current === s) current = null;
    return {ok: false, error: String(e.message || e)};
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.target !== 'offscreen') return false;

  if (message.type === 'state') {
    respond({session: snapshot()});
    return false;
  }
  if (message.type === 'start') {
    start(message).then(respond);
    return true;
  }
  if (message.type === 'discard') {
    if (current?.runId && current.runId===message.runId && current.tabId===message.tabId) {
      current.discarded=true;
      stop(current);
    }
    respond({ok:true});
    return false;
  }

  if (message.type === 'stop') {
    if (current?.tabId === message.tabId) stop(current);
    respond({ok: true});
  }
  return false;
});
