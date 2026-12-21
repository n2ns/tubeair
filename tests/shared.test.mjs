import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isYouTubeVideo, videoKey, fileName, validDownload, shouldStopOnUpdate, MAX_BYTES} from '../extension/shared.mjs';

const watch = 'https://www.youtube.com/watch?v=m18R38V8w1k';
const clip = 'm18R38V8w1k';
const id = 'abcdefghijklmnopabcdefghijklmnop';
const uuid = '00000000-0000-4000-8000-000000000000';
const u = 'blob:chrome-extension://' + id + '/' + uuid;

test('accepts video, music, Shorts and live playback pages only', () => {
  for (const x of [watch, 'https://m.youtube.com/shorts/' + clip, 'https://youtube.com/live/' + clip,
    'https://music.youtube.com/watch?v=' + clip]) {
    assert.equal(isYouTubeVideo(x), true);
    assert.equal(videoKey(x), clip);
  }
});
test('rejects look-alikes, unsupported routes, insecure schemes and custom origins', () => {
  for (const x of [null, 'about:blank', 'http://www.youtube.com/watch?v=' + clip,
    'https://www.youtube.com.evil.invalid/watch?v=' + clip, 'https://www.youtube.com@evil.invalid/watch?v=' + clip,
    'https://www.youtube.com:8443/watch?v=' + clip, 'https://www.youtube.com/feed/subscriptions',
    'https://www.youtube.com/watch?v=bad', 'https://www.youtube.com/embed/' + clip]) {
    assert.equal(isYouTubeVideo(x), false, x);
  }
});
test('stops on reload or a different video, leaves other tabs and same-song time changes alone', () => {
  const session = {tabId: 42, key: clip};
  assert.equal(shouldStopOnUpdate(session, 42, {url: watch + '&t=10'}), false);
  assert.equal(shouldStopOnUpdate(session, 42, {status:'loading'}), true);
  assert.equal(shouldStopOnUpdate(session, 42, {url:'https://example.org/'}), true);
  assert.equal(shouldStopOnUpdate(session, 42, {url:'https://www.youtube.com/watch?v=abcdefghijk'}), true);
  assert.equal(shouldStopOnUpdate(session, 43, {status:'loading'}), false);
});
test('download stays in a single safe folder and name', () => {
  const f = fileName('../猫\\:夜? \u202e - YouTube', new Date('2026-12-20T18:00:00Z'));
  assert.equal(f, 'YouTube Audio/2026-12-20T18-00-00 猫 夜.m4a');
  assert.match(fileName('...'), / YouTube\.m4a$/);
});
test('only a positive, bounded recorder-owned object URL can initiate saving', () => {
  assert.equal(validDownload({url:u,size:10,title:'demo',format:'m4a'}, id), true);
  for (const msg of [{url:'https://example.org/audio',size:1,title:'a'},
    {url:u + '/unexpected',size:1,title:'a'}, {url:u,size:0,title:'a'},
    {url:u,size:MAX_BYTES+1,title:'a',format:'m4a'}, {url:u,size:1,title:false}]) {
    assert.equal(validDownload(msg, id), false);
  }
});
test('manifest requires no default host access or microphone, and forbids network requests', async () => {
  const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf-8'));
  assert.deepEqual(manifest.permissions.sort(), ['activeTab','contextMenus','declarativeNetRequestWithHostAccess','downloads','offscreen','scripting','sidePanel','storage','tabCapture']);
  assert.equal(manifest.minimum_chrome_version, '116');
  assert.equal(manifest.host_permissions, undefined);
  assert.deepEqual(manifest.optional_host_permissions, [
    'https://www.youtube.com/*', 'https://youtube.com/*', 'https://m.youtube.com/*', 'https://music.youtube.com/*'
  ]);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html');
  assert.equal(manifest.action.default_icon['16'], 'icons/icon-16.png');
  assert.equal(manifest.icons['128'], 'icons/icon-128.png');
  assert.equal(manifest.externally_connectable, undefined);
  assert.match(manifest.content_security_policy.extension_pages, /connect-src 'none'/);
});
