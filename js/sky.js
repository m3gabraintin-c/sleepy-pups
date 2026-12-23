// The sky outside the bedroom window. No page code in here, so test.html can check it.
const DAY = 86400000;
const MONTH = 29.530588853; // days from one new moon to the next
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

// 0 is a new moon, 0.5 a full one, and it's back to new at 1.
export const moonPhase = (when) => {
  const months = (when - NEW_MOON) / DAY / MONTH;
  return months - Math.floor(months);
};
export const fullMoon = (when) => Math.abs(moonPhase(when) - 0.5) * MONTH <= 1;

const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
export const phaseName = (when) => PHASES[Math.round(moonPhase(when) * 8) % 8];

// The lit part of a moon of radius r at 0,0: half its edge, then back along a squashed circle.
export function moonPath(phase, r) {
  const waxing = phase < 0.5;
  const bulge = Math.cos(phase * 2 * Math.PI); // 1 when new, 0 at a half moon, -1 when full
  const back = (bulge > 0) === waxing ? 0 : 1;
  return `M0 ${-r}A${r} ${r} 0 0 ${waxing ? 1 : 0} 0 ${r}A${(Math.abs(bulge) * r).toFixed(2)} ${r} 0 0 ${back} 0 ${-r}Z`;
}

export const timeOfDay = (hour) => (hour < 5 || hour >= 20 ? 'night' : hour < 8 ? 'dawn' : hour < 17 ? 'day' : 'sunset');
export const isDark = (hour) => hour >= 20 || hour < 6;
