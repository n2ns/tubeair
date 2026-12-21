(() => {
  if (globalThis.__tabAudioStopAds) return;

  const adPlayer = '#movie_player.ad-showing, #movie_player.ad-interrupting, .html5-video-player.ad-showing, .html5-video-player.ad-interrupting';
  const style = document.createElement('style');
  style.textContent = `
    ytd-ad-slot-renderer, ytd-display-ad-renderer, ytd-promoted-video-renderer,
    ytd-promoted-sparkles-web-renderer, ytd-in-feed-ad-layout-renderer,
    ytd-banner-promo-renderer, ytd-action-companion-ad-renderer,
    ytd-rich-item-renderer:has(ytd-ad-slot-renderer), ytm-promoted-video-renderer,
    ytm-ad-slot-renderer, #masthead-ad, #player-ads, .ytp-ad-overlay-container {
      display: none !important;
    }
    :is(${adPlayer}) video {
      filter: brightness(0) !important;
    }`;
  const skip = 'button.ytp-skip-ad-button, button.ytp-ad-skip-button, button.ytp-ad-skip-button-modern, .ytp-ad-skip-button-slot button';
  const sessions = new Map();
  const events = new AbortController();
  const listen = {capture:true, signal:events.signal};
  let retry, recovery, resumeTimer;

  function cancelResume() {
    clearTimeout(resumeTimer);
    recovery = null;
  }
  function userInput(event) {
    if (!event.isTrusted) return;
    cancelResume();
    for (const session of sessions.values()) session.interacted = true;
  }
  for (const type of ['pointerdown','keydown','touchstart','pagehide','visibilitychange']) {
    window.addEventListener(type, userInput, listen);
  }

  // Only repair a pause near the transition, on the same playing watch page.
  function onPause({target:video}) {
    const pending = recovery;
    if (!pending || pending.video !== video) return;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      if (pending !== recovery) return;
      recovery = null;
      if (performance.now() > pending.until || location.href !== pending.url ||
          document.visibilityState !== 'visible' || !pending.player.contains(video) ||
          pending.player.matches(adPlayer) || globalThis.__tabAudioFullRun ||
          !video.paused || video.ended || video.seeking || video.error || video.readyState < 2 ||
          document.querySelector('[role="dialog"][aria-modal="true"]:not([hidden])')) return;
      video.play().catch(() => {});
    }, 300);
  }
  document.addEventListener('pause', onPause, listen);

  function resetRate(session) {
    if (session.rate !== undefined && session.video.playbackRate === 8) {
      session.video.playbackRate = session.rate;
    }
    session.rate = undefined;
  }
  function finish(player, session, allowResume) {
    sessions.delete(player);
    resetRate(session);
    const video = session.video;
    if (session.unmute) video.muted = false;
    if (allowResume && session.played && !session.interacted && player.id === 'movie_player' &&
        location.pathname === '/watch' && player.contains(video)) {
      recovery = {player, video, url:session.url, until:performance.now()+3200};
      resumeTimer = setTimeout(cancelResume, 3300);
      if (video.paused) onPause({target:video});
    }
  }
  function mediaChanged({target}) {
    for (const session of sessions.values()) {
      if (session.video !== target) continue;
      resetRate(session);
      session.attempt = null;
    }
  }
  for (const type of ['emptied','ended','loadstart']) document.addEventListener(type, mediaChanged, listen);

  // YouTube can reset mute while swapping two consecutive ads.
  document.addEventListener('volumechange', ({target}) => {
    if (target.muted) return;
    for (const [player, session] of sessions) {
      if (session.video === target && player.matches(adPlayer)) {
        session.unmute = true;
        target.muted = true;
      }
    }
  }, listen);

  function handle(player, session) {
    const {video} = session;
    if (!video.muted) {
      session.unmute = true;
      video.muted = true;
    }
    if (video.paused || video.ended || video.seeking || video.readyState < 2) return;
    session.played = true;
    const now = performance.now();
    for (const button of player.querySelectorAll(skip)) {
      if (button.matches(':disabled, [aria-disabled="true"]') || !button.getClientRects().length ||
          getComputedStyle(button).visibility !== 'visible' || !button.checkVisibility({checkOpacity:true})) continue;
      if (!session.attempt) {
        session.attempt = {time:now, src:video.currentSrc, duration:video.duration, position:video.currentTime};
        // Some controls handle release before click. Stop if the player has switched.
        const rect = button.getBoundingClientRect();
        const point = {bubbles:true, cancelable:true, clientX:rect.x+rect.width/2, clientY:rect.y+rect.height/2};
        for (const type of ['mousedown','mouseup','click']) {
          if (!player.matches(adPlayer) || !player.contains(button) || !session.attempt) break;
          button.dispatchEvent(new MouseEvent(type, {...point, buttons:type === 'mousedown' ? 1 : 0}));
        }
      } else {
        // A click can be ignored. Only accelerate the same, still advancing short ad.
        const a = session.attempt;
        if (now-a.time >= 900 && !session.interacted && !a.accelerated && a.src &&
            video.currentSrc === a.src && video.duration === a.duration && a.duration <= 120 &&
            video.currentTime > a.position && video.playbackRate > 0 && video.playbackRate < 8) {
          a.accelerated = true;
          session.rate = video.playbackRate;
          video.playbackRate = 8;
        }
      }
      break;
    }
  }
  function update() {
    if (!style.isConnected && document.documentElement) document.documentElement.append(style);
    for (const [player, session] of sessions) {
      if (!player.isConnected || !player.matches(adPlayer) || !player.contains(session.video)) {
        finish(player, session, player.isConnected && !player.matches(adPlayer));
      }
    }
    for (const player of document.querySelectorAll(adPlayer)) {
      const video = player.querySelector('video.html5-main-video') || player.querySelector('video');
      if (!video) continue;
      let session = sessions.get(player);
      if (!session || video !== session.video) {
        if (session) finish(player, session, false);
        cancelResume();
        session = {video, url:location.href};
        sessions.set(player, session);
      }
      handle(player, session);
    }
    if (sessions.size && !retry) {
      retry = setTimeout(() => {
        retry = undefined;
        update();
      }, 250);
    }
  }
  const observer = new MutationObserver(records => {
    if (records.some(r => r.type === 'childList' || r.target.matches('#movie_player, .html5-video-player'))) update();
  });
  observer.observe(document, {subtree:true, childList:true, attributes:true, attributeFilter:['class']});
  globalThis.__tabAudioStopAds = () => {
    observer.disconnect();
    events.abort();
    clearTimeout(retry);
    cancelResume();
    for (const [player, session] of sessions) finish(player, session, false);
    style.remove();
    delete globalThis.__tabAudioStopAds;
  };
  update();
})();
