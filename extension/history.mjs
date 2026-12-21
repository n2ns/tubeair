import {isYouTubeVideo,videoKey} from './shared.mjs';

export const HISTORY_LIMIT=50;
export function originalVideoUrl(raw) {
  if (!isYouTubeVideo(raw)) return null;
  const u=new URL(raw);
  const key=videoKey(raw);
  // Keep the original video and site, not tracking parameters, playlist IDs or the start offset.
  return u.origin + (u.pathname==='/watch' ? '/watch?v='+key : u.pathname);
}

export function validHistoryItem(row) {
  return Number.isSafeInteger(row?.id) && row.id>=0 && typeof row.sourceUrl==='string' && originalVideoUrl(row.sourceUrl)===row.sourceUrl &&
    typeof row.title==='string' && row.title.length<=250 && ['wav','m4a'].includes(row.format) && Number.isFinite(row.savedAt);
}

export function appendHistory(raw, row) {
  const rows=Array.isArray(raw) ? raw.filter(validHistoryItem) : [];
  if (!validHistoryItem(row)) return rows.slice(0,HISTORY_LIMIT);
  return [row,...rows.filter(old=>old.id!==row.id)].slice(0,HISTORY_LIMIT);
}
