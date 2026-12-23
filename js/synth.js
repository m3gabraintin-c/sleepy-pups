// Works out the sleep sounds on the phone, so there's nothing to download and they play with no signal.
// Runs as a worker (see sounds.js), because each one takes long enough to freeze the screen.
// Each is one long loop: its end is blended into its start, so the join can't be heard.
const RATE = 22050;
const BLEND = 3;

function noise(seconds, shape) {
  const [length, blend] = [seconds * RATE, BLEND * RATE];
  const raw = new Float32Array(length + blend);
  for (let i = 0; i < raw.length; i++) raw[i] = shape(Math.random() * 2 - 1, i / RATE, seconds);
  for (let i = 0; i < blend; i++) {
    const t = i / blend;
    raw[i] = raw[i] * Math.sqrt(t) + raw[length + i] * Math.sqrt(1 - t);
  }
  return raw.subarray(0, length);
}
const lowPass = (amount) => { let y = 0; return (x) => (y += amount * (x - y)); };

const MAKERS = {
  rain() {
    const [body, rumble, patter] = [lowPass(0.45), lowPass(0.02), lowPass(0.3)];
    let drop = 0;
    return noise(60, (x) => {
      const soft = body(x);
      if (Math.random() < 0.0009) drop = 0.5 + Math.random() * 0.5;
      drop *= 0.985;
      return (x - soft) * 0.12 + soft * 0.3 + rumble(x) * 1.6 + drop * patter(x) * 0.3;
    });
  },
  waves() {
    const [deep, wash] = [lowPass(0.03), lowPass(0.25)];
    return noise(60, (x, t) => {
      const swell = (0.5 - 0.5 * Math.cos((t / 10) * 2 * Math.PI)) ** 2; // a wave every ten seconds
      return deep(x) * (1.3 + swell * 1.6) + wash(x) * swell * 0.4;
    });
  },
  hum() {
    const [a, b] = [lowPass(0.02), lowPass(0.06)];
    return noise(60, (x) => b(a(x)) * 9);
  },
  lullaby() {
    // A made-up music box tune in 3/4, on five notes that always sound sweet together.
    const seconds = 48;
    const out = new Float32Array(seconds * RATE);
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const tune = [2, 4, 3, 2, 1, -1, 0, 2, 3, 2, -1, -1, 4, 5, 4, 3, 2, -1, 1, 2, 1, 0, -1, -1,
      2, 4, 3, 2, 1, -1, 0, 1, 2, 3, -1, -1, 4, 3, 2, 1, 2, -1, 1, 0, 0, -1, -1, -1];
    const pluck = (at, frequency, loud, long) => {
      const from = Math.round(at * RATE);
      for (let i = 0; i < long * RATE; i++) {
        const t = i / RATE;
        const ring = Math.sin(2 * Math.PI * frequency * t) + 0.35 * Math.sin(2 * Math.PI * frequency * 3.01 * t) * Math.exp(-t * 6);
        out[(from + i) % out.length] += ring * loud * Math.exp(-t * 1.9) * Math.min(1, t * 200); // wraps round, so the last note rings into the first
      }
    };
    tune.forEach((note, i) => { if (note >= 0) pluck(i, scale[note], 0.2, 3.5); });
    [0, 3, 1, 2, 0, 3, 1, 0].forEach((bass, i) => pluck(i * 6, scale[bass] / 4, 0.3, 5));
    return out;
  },
};
function wav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i] * 0.6 * 32767, true);
  return new Blob([view], { type: 'audio/wav' });
}


// The loop, and an ending that fades to nothing. (iPhones don't let a page change the volume, so the fade has to be in the sound.)
const ENDING = 20;
export function make(id) {
  const samples = MAKERS[id]();
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const level = samples.map((s) => s / peak);
  const ending = level.slice(0, ENDING * RATE).map((s, i) => s * (1 - i / (ENDING * RATE)) ** 2);
  return { id, loop: wav(level), ending: wav(ending) };
}
globalThis.document ?? addEventListener('message', ({ data }) => postMessage(make(data)));
