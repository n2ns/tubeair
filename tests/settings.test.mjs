import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedFolder,DEFAULT_SETTINGS,normalizeSettings} from '../extension/settings.mjs';
import {fileName} from '../extension/shared.mjs';

test('accepts a plain or nested Downloads-relative folder, and blank uses Downloads directly',()=>{
  assert.equal(checkedFolder('  剪辑\\短视频/ '),'剪辑/短视频');
  assert.equal(checkedFolder(''),'');
  assert.equal(checkedFolder('YouTube Audio'),'YouTube Audio');
  assert.deepEqual(normalizeSettings({folder:'',format:'wav',saveAs:true}),{folder:'',format:'wav',saveAs:true,playOnRecord:false});
});

test('rejects absolute paths, traversal, reserved names and spoofed slashes',()=>{
  for(const p of ['/tmp/out','~/foo','../out','foo/../out','C:\\Users\\out','\\\\other\\shared','a//b','a/CON.txt','a/.. ','a/.','..／x','a/xx.','a/\u202Et']) {
    assert.equal(checkedFolder(p),null,p);
  }
  assert.deepEqual(normalizeSettings({folder:'../../x',format:'mp3',saveAs:'true'}),DEFAULT_SETTINGS);
});

test('download file names stay in the chosen relative directory',()=>{
  const d = new Date('2026-12-20T00:00:00Z');
  assert.equal(fileName('clip',d,'wav','短片/音轨'),'短片/音轨/2026-12-20T00-00-00 clip.wav');
  assert.equal(fileName('clip',d,'wav',''),'2026-12-20T00-00-00 clip.wav');
  assert.equal(fileName('clip',d,'wav','../out'),'YouTube Audio/2026-12-20T00-00-00 clip.wav');
});
