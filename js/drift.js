// Help falling asleep: a sound that fades out by itself, and slow breathing with your pup.
import { el } from './dom.js';
import { play, playing, setTimer, SOUNDS, stop, whenStopped } from './sounds.js';
import { $, profile, state } from './state.js';
import { prefs, savePrefs } from './theme.js';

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
        try {
          await play(id, prefs().timer);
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

let breathing; // the interval, while someone is breathing along
export function stopBreathing() {
  if (!breathing) return;
  clearInterval(breathing);
  breathing = null;
  state.stage(state.me)?.breathe(null);
  $('breath').hidden = true;
  $('hello').hidden = $('pups').hidden;
  drawDrift();
}
function startBreathing() {
  const from = performance.now();
  const seconds = () => (performance.now() - from) / 1000;
  const inhaling = () => seconds() % (IN + OUT) < IN;
  // Eased, so the pup swells and settles instead of ticking up and down.
  const level = () => {
    const t = seconds() % (IN + OUT);
    return (1 - Math.cos(Math.PI * (t < IN ? t / IN : 1 + (t - IN) / OUT))) / 2;
  };
  state.stage(state.me)?.breathe(level);
  const tell = () => {
    if (seconds() >= ROUNDS * (IN + OUT)) return stopBreathing();
    const words = inhaling() ? 'Breathe in' : 'Breathe out';
    if ($('breath-words').textContent !== words) $('breath-words').textContent = words;
  };
  breathing = setInterval(tell, 100);
  tell();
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
  $('breathe').addEventListener('click', () => {
    if (breathing) stopBreathing();
    else startBreathing();
  });
  $('breath-stop').addEventListener('click', () => { stopBreathing(); $('breathe').focus({ preventScroll: true }); });
  draw();
}
