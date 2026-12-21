export const MENU_ID = 'youtube-audio-open-settings';
export const FORMATS = Object.freeze(['auto', 'm4a', 'wav']);
export const DEFAULT_SETTINGS = Object.freeze({folder: 'YouTube Audio', format: 'auto', saveAs: false, playOnRecord: false});
const reservedName = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i;

export function checkedFolder(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().normalize('NFKC').replaceAll('\\', '/');
  if (normalized === '') return '';
  if (/^[\/~]/.test(normalized) || normalized.length > 120 || /[<>:"|?*\x00-\x1F\x7F\u202A-\u202E\u2066-\u2069]/.test(normalized)) return null;
  const parts = normalized.replace(/\/$/, '').split('/');
  if (parts.length > 5 || parts.some(p=>!p.length || p.length>48 || /^\s|[.\s]$/.test(p) || p==='.' || p==='..' || reservedName.test(p))) return null;
  return parts.join('/');
}

export function normalizeSettings(raw) {
  return {
    folder: checkedFolder(raw?.folder) ?? DEFAULT_SETTINGS.folder,
    format: FORMATS.includes(raw?.format) ? raw.format : DEFAULT_SETTINGS.format,
    saveAs: raw?.saveAs === true,
    playOnRecord: raw?.playOnRecord === true
  };
}
