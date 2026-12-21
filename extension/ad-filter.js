// MAIN world, before YouTube consumes its player response. Never touch stream URLs.
(() => {
  const stop = Symbol.for('tabAudio.stopAdFilter');
  if (window[stop]) return;
  let enabled = true;
  function filter(data) {
    if (!enabled || !data?.videoDetails?.videoId) return data;
    for (const key of ['adPlacements','playerAds','adSlots']) {
      if (Array.isArray(data[key])) delete data[key];
    }
    return data;
  }

  const key = 'ytInitialPlayerResponse';
  const descriptor = Object.getOwnPropertyDescriptor(window, key);
  let initial = descriptor?.value;
  const get = () => initial;
  if (!descriptor || (descriptor.configurable && descriptor.writable)) {
    Object.defineProperty(window, key, {
      configurable:true, enumerable:true, get,
      set(value) { initial = filter(value); }
    });
  }

  // get_watch streams JSON chunks, sometimes wrapping a playerResponse.
  // Check only known player shapes. Never walk unrelated page data.
  function clean(data) {
    if (data?.videoDetails) return filter(data);
    if (data?.playerResponse?.videoDetails) filter(data.playerResponse);
    if (Array.isArray(data) && data[0]?.playerResponse?.videoDetails) filter(data[0].playerResponse);
    return data;
  }
  const parse = JSON.parse;
  function parsePlayer(text, reviver) {
    const data = parse.apply(this, arguments);
    return enabled && !reviver ? clean(data) : data;
  }
  JSON.parse = parsePlayer;

  const proto = Response.prototype;
  const json = proto.json;
  function readPlayer() {
    const result = json.apply(this, arguments);
    if (!enabled || !this.url.startsWith(location.origin + '/youtubei/v1/')) return result;
    const path = new URL(this.url).pathname;
    return path === '/youtubei/v1/player' || path === '/youtubei/v1/get_watch'
      ? result.then(clean) : result;
  }
  proto.json = readPlayer;

  window[stop] = () => {
    enabled = false;
    if (Object.getOwnPropertyDescriptor(window,key)?.get === get) {
      if (!descriptor && initial === undefined) delete window[key];
      else Object.defineProperty(window,key,{configurable:true, enumerable:true, writable:true, value:initial});
    }
    if (JSON.parse === parsePlayer) JSON.parse = parse;
    if (proto.json === readPlayer) proto.json = json;
    delete window[stop];
  };
})();
