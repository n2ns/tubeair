import {checkedFolder, DEFAULT_SETTINGS} from './settings.mjs';
import {WAV_EXPORT_MAX_BYTES} from './formats.mjs';
export const MAX_DURATION_MS = 20 * 60 * 1000;
export const MAX_BYTES = 40 * 1024 * 1024;

export function isYouTubeVideo(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    if (!['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(u.hostname)) return false;
    return (u.pathname === '/watch' && /^[A-Za-z0-9_-]{11}$/.test(u.searchParams.get('v') ?? '')) ||
      /^\/(?:shorts|live)\/[A-Za-z0-9_-]{11}\/?$/.test(u.pathname);
  } catch { return false; }
}

export function videoKey(raw) {
  if (!isYouTubeVideo(raw)) return null;
  const u = new URL(raw);
  return u.pathname === '/watch' ? u.searchParams.get('v') : u.pathname.split('/')[2];
}

export function shouldStopOnUpdate(session, tabId, change) {
  if (!session || session.tabId !== tabId) return false;
  return change.status === 'loading' || (typeof change.url === 'string' && videoKey(change.url) !== session.key);
}

export function fileName(title, date = new Date(), format = 'm4a', folder = DEFAULT_SETTINGS.folder) {
  const clean = Array.from(String(title || 'YouTube')
    .normalize('NFKC').replace(/[<>:"/\\|?*\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069]/g, ' ')
    .replace(/\s*-\s*YouTube\s*$/i, '').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, ''))
    .slice(0, 65).join('') || 'YouTube';
  const ts = date.toISOString().slice(0, 19).replaceAll(':', '-');
  const base = checkedFolder(folder) ?? DEFAULT_SETTINGS.folder;
  return (base ? base + '/' : '') + ts + ' ' + clean + '.' + (format === 'wav' ? 'wav' : 'm4a');
}

export function isOwnBlob(url, id) {
  if (typeof url !== 'string' || !url.startsWith('blob:chrome-extension://' + id + '/')) return false;
  return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(url.slice(('blob:chrome-extension://' + id + '/').length));
}

export function validDownload(msg, extensionId) {
  return isOwnBlob(msg?.url, extensionId) && Number.isFinite(msg.size) &&
    msg.size > 0 && ['m4a', 'wav'].includes(msg.format) &&
    msg.size <= (msg.format === 'wav' ? WAV_EXPORT_MAX_BYTES : MAX_BYTES) && typeof msg.title === 'string';
}
