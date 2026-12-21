const AAC = 'audio/mp4;codecs=mp4a.40.2';
const OPUS = 'audio/webm;codecs=opus';
export const WAV_SAMPLE_RATE = 48_000;
export const WAV_LIMIT_MS = 5 * 60 * 1000;
export const WAV_EXPORT_MAX_BYTES = 60 * 1024 * 1024;

export function encoderProfiles(isSupported, format = 'auto') {
  const candidates = [
    {mimeType: AAC, ext: 'm4a', blobType: 'audio/x-m4a'},
    {mimeType: OPUS, ext: 'wav', blobType: 'audio/webm', limitMs: WAV_LIMIT_MS}
  ];
  return candidates.filter(profile => (format === 'auto' || profile.ext === format) && isSupported(profile.mimeType));
}

export function pcmWaveBytes(buffers, sampleRate = WAV_SAMPLE_RATE) {
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000 ||
      !Array.isArray(buffers) || ![1, 2].includes(buffers.length)) {
    throw new TypeError('WAV 参数无效。');
  }
  const frames = buffers[0]?.length ?? 0;
  if (!frames || buffers.some(channel => !(channel instanceof Float32Array) || channel.length !== frames)) {
    throw new TypeError('WAV 音轨为空或声道长度不一致。');
  }
  const channels = buffers.length, bytesPerFrame = channels * 2;
  const dataBytes = frames * bytesPerFrame;
  if (dataBytes + 44 > WAV_EXPORT_MAX_BYTES) throw new RangeError('WAV 超出文件大小限制。');
  const bytes = new Uint8Array(dataBytes + 44);
  const view = new DataView(bytes.buffer);
  for (const [offset, text] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']]) {
    for (let i=0;i<text.length;i++) bytes[offset+i] = text.charCodeAt(i);
  }
  view.setUint32(4,36+dataBytes,true);
  view.setUint32(16,16,true);
  view.setUint16(20,1,true);
  view.setUint16(22,channels,true);
  view.setUint32(24,sampleRate,true);
  view.setUint32(28,sampleRate*bytesPerFrame,true);
  view.setUint16(32,bytesPerFrame,true);
  view.setUint16(34,16,true);
  view.setUint32(40,dataBytes,true);
  for (let i=0,p=44;i<frames;i++) for (const ch of buffers) {
    const f = ch[i];
    const x = Number.isFinite(f) ? Math.max(-1,Math.min(1,f)) : 0;
    view.setInt16(p, Math.round(x * (x < 0 ? 32768 : 32767)), true);
    p += 2;
  }
  return bytes;
}

export async function wavFromRecording(webm) {
  const decoder = new OfflineAudioContext(2, 1, WAV_SAMPLE_RATE);
  const decoded = await decoder.decodeAudioData(await webm.arrayBuffer());
  const buffers = Array.from({length:Math.min(2,decoded.numberOfChannels)},(_,ch)=>decoded.getChannelData(ch));
  return new Blob([pcmWaveBytes(buffers, decoded.sampleRate)], {type:'audio/wav'});
}
