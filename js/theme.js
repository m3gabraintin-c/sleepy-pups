// Light or dark, and the other choices that belong to this phone alone (never shared or backed up).
import { isDark } from './sky.js';

const KEY = 'sleepy-pups-phone';
const FIRST = { theme: 'auto', timer: 45 };
export function prefs() {
  try {
    return { ...FIRST, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return FIRST;
  }
}
export const savePrefs = (changes) => localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...changes }));

// Auto goes dark in the evening, and whenever this phone's pup is tucked in.
export function applyTheme(tuckedIn) {
  const { theme } = prefs();
  const dark = theme === 'dark' || (theme === 'auto' && (tuckedIn || isDark(new Date().getHours())));
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--sky').trim();
  return dark;
}

export const evening = (hour = new Date().getHours()) => hour >= 20 || hour < 4;
