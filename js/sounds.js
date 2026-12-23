// Plays the sleep sounds, with a timer. They're made in synth.js.
export const SOUNDS = [['rain', 'Rain'], ['waves', 'Waves'], ['hum', 'Soft hum'], ['lullaby', 'Music box']];

const waiting = {};
let worker;
const made = {}; // a promise per sound, so each is only made once
const ready = {}; // and its addresses, once it's done
function prepare(id) {
  return (made[id] ??= (async () => {
    let sound;
    try {
      worker ??= Object.assign(new Worker(new URL('synth.js', import.meta.url), { type: 'module' }), {
        onmessage: ({ data }) => waiting[data.id].done(data),
        onerror: () => Object.values(waiting).forEach(({ fail }) => fail(new Error('no worker'))),
      });
      sound = await new Promise((done, fail) => { waiting[id] = { done, fail }; worker.postMessage(id); });
    } catch { // an older phone without module workers: make it here instead
      sound = (await import('./synth.js')).make(id);
    }
    return (ready[id] = { loop: URL.createObjectURL(sound.loop), ending: URL.createObjectURL(sound.ending) });
  })());
}
// Called when someone's likely to want one, so a tap can play straight away.
export const prepareAll = () => SOUNDS.forEach(([id]) => prepare(id));

// An <audio> element rather than Web Audio, which phones tend to silence once the screen locks.
const player = new Audio();
// Nothing, played from the tap itself while a sound is still being made. Phones only let a page play later if it began in a tap.
const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
let until = null; // when the timer runs out
let now = null;
let ending = false;
let swapping = false; // changing the sound pauses the player, which isn't someone pressing pause
let onStop = () => {};
export const playing = () => now;
export const whenStopped = (tell) => { onStop = tell; };

async function start(url, loop) {
  swapping = true;
  player.loop = loop;
  player.src = url;
  try {
    await player.play();
  } finally {
    swapping = false;
  }
}
export function stop() {
  now = until = null;
  ending = false;
  player.pause();
  onStop();
}
// minutes of 0 plays until it's stopped. Must run straight from a tap.
export async function play(id, minutes) {
  now = id;
  ending = false;
  setTimer(minutes);
  if (!ready[id]) {
    start(HUSH, true).catch(() => {});
    await prepare(id);
    if (now !== id) return; // stopped, or another was picked, while it was being made
  }
  await start(ready[id].loop, true);
  if (navigator.mediaSession) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: SOUNDS.find(([key]) => key === id)[1], artist: 'Two sleepy pups', artwork: [{ src: 'icon.png' }] });
  }
}
export function setTimer(minutes) {
  until = minutes ? Date.now() + minutes * 60000 : null;
  if (ending) play(now, minutes); // more time was asked for while it was fading out
}
player.addEventListener('timeupdate', () => {
  if (!until || ending || !ready[now] || Date.now() < until) return;
  ending = true;
  start(ready[now].ending, false).catch(stop);
});
player.addEventListener('ended', () => { if (ending) stop(); });
player.addEventListener('pause', () => { if (now && !swapping && !player.ended) stop(); }); // paused from the lock screen
