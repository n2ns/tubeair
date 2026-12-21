// Injected into the selected tab's isolated world; operates only this player.
export async function controlFullPlayback(command, url, runId) {
  const slot = '__tabAudioFullRun';
  const old = globalThis[slot];
  if (command === 'cancel') {
    if (old?.runId === runId) old.cleanup();
    return true;
  }
  if (location.href !== url || document.visibilityState !== 'visible') return {status:'playerUnavailable'};
  const player = document.querySelector('#movie_player');
  const video = player?.querySelector('video');
  const expected=new URL(url);
  function sameVideo() {
    const actual=new URL(location.href);
    return actual.origin===expected.origin && actual.pathname===expected.pathname &&
      actual.searchParams.get('v')===expected.searchParams.get('v') && !actual.searchParams.has('list');
  }
  const ad = () => player?.matches('.ad-showing, .ad-interrupting');
  if (!video || !Number.isFinite(video.duration) || !video.duration) return {status:'playerUnavailable'};
  if (ad()) return {status:'adPlaying'};
  if (video.loop) return {status:'disableLoop'};
  if (command === 'prepare') {
    old?.cleanup();
    video.pause();
    if (video.currentTime > .02 || video.ended) video.currentTime = 0;
    if (video.seeking) {
      await new Promise(resolve => {
        const finish = () => {
          clearTimeout(timer);
          video.removeEventListener('seeked',finish);
          resolve();
        };
        const timer = setTimeout(finish,3500);
        video.addEventListener('seeked',finish,{once:true});
      });
    }
    if (video.seeking || video.currentTime > .08 || ad() || location.href !== url) return {status:'playerUnavailable'};
    const prepared = {runId,video,cleanup() {
      clearTimeout(prepared.timeout);
      if (globalThis[slot] === prepared) delete globalThis[slot];
    }};
    prepared.timeout=setTimeout(()=>prepared.cleanup(),18000);
    globalThis[slot]=prepared;
    return {status:'ready',duration:video.duration/playbackRate()};
  }
  function playbackRate() { return Number.isFinite(video.playbackRate) && video.playbackRate>0 ? video.playbackRate : 1; }
  if (command !== 'run' || old?.runId !== runId || old.video !== video || video.seeking ||
      video.currentTime > .08 || !video.paused) return {status:'playerUnavailable'};
  old.cleanup();
  let heardStart = false;
  const expectedDuration=video.duration;
  const markStart = () => { if (!ad()) heardStart=true; };
  const ended = () => {
    if (!heardStart || !video.ended || ad() || !sameVideo() || Math.abs(video.duration-expectedDuration)>.35 ||
        !Number.isFinite(video.duration) || Math.abs(video.duration-video.currentTime)>.35) return;
    active.cleanup();
    void chrome.runtime.sendMessage({target:'worker',type:'player-ended',runId}).catch(()=>{});
  };
  const active = {runId,cleanup() {
    clearTimeout(active.timeout);
    video.removeEventListener('playing',markStart);
    video.removeEventListener('ended',ended);
    if (globalThis[slot] === active) delete globalThis[slot];
  }};
  active.timeout=setTimeout(()=>active.cleanup(),21*60*1000);
  globalThis[slot]=active;
  video.addEventListener('playing',markStart);
  video.addEventListener('ended',ended);
  const ok = await new Promise(resolve => {
    const timer=setTimeout(()=>resolve(false),4000);
    Promise.resolve().then(()=>video.play()).then(()=>{
      clearTimeout(timer);
      resolve(!video.paused && !ad());
    },()=>{clearTimeout(timer); resolve(false);});
  });
  if (!ok) {
    video.pause();
    active.cleanup();
  }
  return {status:ok?'ready':'playFailed'};
}
