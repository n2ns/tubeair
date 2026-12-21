import test from 'node:test';
import assert from 'node:assert/strict';
import {encoderProfiles, pcmWaveBytes, WAV_LIMIT_MS, WAV_SAMPLE_RATE} from '../extension/formats.mjs';

test('AAC first, editable WAV fallback, never silently returns WebM', () => {
  assert.deepEqual(encoderProfiles(()=>true).map(x=>x.ext),['m4a','wav']);
  assert.deepEqual(encoderProfiles(type=>type.includes('opus')),
      [{mimeType:'audio/webm;codecs=opus',ext:'wav',blobType:'audio/webm',limitMs:WAV_LIMIT_MS}]);
  assert.deepEqual(encoderProfiles(()=>false),[]);
  assert.deepEqual(encoderProfiles(()=>true,'wav').map(x=>x.ext),['wav']);
  assert.deepEqual(encoderProfiles(type=>type.includes('opus'),'m4a'),[]);
});

test('48 kHz stereo PCM WAV writes a valid header and interleaves clipping-safe samples', () => {
  const bytes=pcmWaveBytes([Float32Array.of(-1,1,0.5),Float32Array.of(1,-1,NaN)]);
  const v=new DataView(bytes.buffer);
  assert.equal(Buffer.from(bytes.subarray(0,4)).toString(),'RIFF');
  assert.equal(Buffer.from(bytes.subarray(8,12)).toString(),'WAVE');
  assert.equal(v.getUint32(4,true),bytes.length-8);
  assert.equal(v.getUint16(20,true),1);
  assert.equal(v.getUint16(22,true),2);
  assert.equal(v.getUint32(24,true),WAV_SAMPLE_RATE);
  assert.equal(v.getUint32(28,true),192000);
  assert.equal(v.getUint16(34,true),16);
  assert.equal(v.getUint32(40,true),12);
  assert.deepEqual(Array.from({length:6},(_,i)=>v.getInt16(44+i*2,true)),[-32768,32767,32767,-32768,16384,0]);
});

test('invalid or empty source can never become a misleading WAV file', () => {
  for(const x of [[], [Float32Array.of()], [Float32Array.of(0,1),Float32Array.of(0)], [[]]]) {
    assert.throws(()=>pcmWaveBytes(x));
  }
  assert.throws(()=>pcmWaveBytes([Float32Array.of(0)],-1));
});

test('toolbar and extension icons are generated PNG files at every declared size', async () => {
  const {readFile}=await import('node:fs/promises');
  for(const n of [16,24,32,48,128]) {
    const b=await readFile(new URL('../extension/icons/icon-'+n+'.png',import.meta.url));
    assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(b.readUInt32BE(16), n);
    assert.equal(b.readUInt32BE(20), n);
  }
});
