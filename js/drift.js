// Help falling asleep: a sound that fades out by itself, and slow breathing with your pup.
import { el } from './dom.js';
import { play, playing, prepareAll, setTimer, SOUNDS, stop, whenStopped } from './sounds.js';
import { $, profile, state } from './state.js';
import { evening, prefs, savePrefs } from './theme.js';

const TIMERS = [[20, '20 min'], [45, '45 min'], [0, 'All night']];
const [IN, OUT, ROUNDS] = [4, 6, 12]; // seconds, and two minutes in all

function draw() {
  const { timer } = prefs();
  $('sounds').replaceChildren(...SOUNDS.map(([id, name]) => el('button', {
    type: 'button', 'aria-pressed': String(playing() === id),
    onclick: async () => {
      $('drift-status').textContent = '';
      if (playing() === id) stop();
      else {
        const started = play(id, prefs().timer);
        draw(); // show it as picked at once
        try {
          await started;
        } catch (error) {
          if (error.name === 'AbortError') return; // another sound was picked first
          stop();
          $('drift-status').textContent = "That sound wouldn't play. Try it again.";
        }
      }
      draw();
      [...$('sounds').children].find((b) => b.textContent === name).focus({ preventScroll: true });
    },
  }, name)));
  $('timers').replaceChildren(...TIMERS.map(([minutes, name]) => el('button', {
    type: 'button', 'aria-pressed': String(timer === minutes),
    onclick: () => {
      savePrefs({ timer: minutes });
      if (playing()) setTimer(minutes);
      draw();
      [...$('timers').children].find((b) => b.textContent === name).focus({ preventScroll: true });
    },
  }, name)));
}

// Soft notes for eyes that are already shut: one rises for the breath in, one falls for the breath out.
let tones;
function tone(inwards, seconds) {
  tones ??= new AudioContext();
  tones.resume();
  const [at, note, level] = [tones.currentTime, tones.createOscillator(), tones.createGain()];
  note.frequency.setValueAtTime(inwards ? 174 : 220, at);
  note.frequency.linearRampToValueAtTime(inwards ? 220 : 174, at + seconds);
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(0.09, at + seconds * 0.4);
  level.gain.linearRampToValueAtTime(0, at + seconds * 0.95);
  note.connect(level).connect(tones.destination);
  note.start(at);
  note.stop(at + seconds);
}
const drawTones = () => $('breath-tones').setAttribute('aria-pressed', String(Boolean(prefs().tones)));

let breathing; // { timer, stage, lock } while someone is breathing along
export function stopBreathing(finished = false) {
  if (!breathing) return;
  const { timer, stage, lock, frame } = breathing;
  cancelAnimationFrame(frame);
  $('ring').hidden = true;
  breathing = null;
  clearInterval(timer);
  stage?.breathe(null);
  lock?.then((held) => held.release()).catch(() => {});
  $('breath').hidden = true;
  $('hello').hidden = $('pups').hidden;
  if (finished) $('hello').textContent = 'Lovely. Let your eyes close.';
  drawDrift();
}
function startBreathing() {
  const from = performance.now();
  const seconds = () => (performance.now() - from) / 1000;
  // Eased, so the pup swells and settles instead of ticking up and down.
  const level = () => {
    const t = seconds() % (IN + OUT);
    return (1 - Math.cos(Math.PI * (t < IN ? t / IN : 1 + (t - IN) / OUT))) / 2;
  };
  let part = -1;
  const tell = () => {
    const [round, t] = [Math.floor(seconds() / (IN + OUT)), seconds() % (IN + OUT)];
    if (round >= ROUNDS) return stopBreathing(true);
    const inwards = t < IN;
    if (part === round * 2 + !inwards) return;
    part = round * 2 + !inwards;
    $('breath-words').textContent = inwards ? 'Breathe in' : 'Breathe out';
    $('breath-left').textContent = `${ROUNDS - round} to go`;
    navigator.vibrate?.(inwards ? 40 : [20, 80, 20]);
    if (prefs().tones) tone(inwards, inwards ? IN : OUT);
  };
  const stage = state.stage(state.me);
  stage?.breathe(level);
  // Two minutes is longer than many phones stay lit.
  breathing = { stage, timer: setInterval(tell, 100), lock: navigator.wakeLock?.request('screen') };
  breathing.lock?.catch(() => {});
  // A ring round the pup, big enough to follow through nearly closed eyes.
  $('ring').hidden = false;
  $('ring').classList.toggle('right', state.data.profiles[1].id === state.me);
  const grow = () => {
    if (!breathing) return;
    $('ring').style.transform = `scale(${0.72 + level() * 0.5})`;
    breathing.frame = requestAnimationFrame(grow);
  };
  grow();
  tell();
  drawTones();
  $('breath').hidden = false;
  $('hello').hidden = true;
  $('breathe').textContent = 'Stop breathing along';
  $('breath-stop').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export const drawDrift = () => {
  if (!breathing) $('breathe').textContent = `Breathe with ${profile(state.me).name}`;
};

export function setupDrift() {
  whenStopped(draw);
  // Made while nobody's waiting, but only when bedtime's near.
  if (evening()) (window.requestIdleCallback ?? setTimeout)(prepareAll);
  $('breathe').addEventListener('click', () => {
    if (breathing) stopBreathing();
    else startBreathing();
  });
  $('breath-tones').addEventListener('click', () => { savePrefs({ tones: !prefs().tones }); drawTones(); });
  $('breath-stop').addEventListener('click', () => { stopBreathing(); $('breathe').focus({ preventScroll: true }); });
  draw();
}
