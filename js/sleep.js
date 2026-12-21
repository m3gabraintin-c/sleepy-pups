// Hours and stars. No page code in here, so test.html can check it.
export const MAX_NIGHT = 14 * 60;
export const MAX_NAP = 180;
const STAR_CAP = 9;
const BONUS_FROM = 7 * 60;
const BONUS_STARS = 3;

const minutes = (time) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

// A wake time earlier than the bedtime means the next day.
export const nightMinutes = ({ bed, wake }) =>
  bed && wake ? (minutes(wake) - minutes(bed) + 1440) % 1440 : 0;

export const dayMinutes = (entry) => nightMinutes(entry) + (entry.nap || 0);

export const starsFor = (entry) => Math.min(STAR_CAP, Math.floor(dayMinutes(entry) / 60));

export function totalStars(entries) {
  const goodSleepers = {};
  let total = 0;
  for (const entry of entries) {
    total += starsFor(entry);
    if (dayMinutes(entry) >= BONUS_FROM) {
      goodSleepers[entry.date] = (goodSleepers[entry.date] || 0) + 1;
      if (goodSleepers[entry.date] === 2) total += BONUS_STARS;
    }
  }
  return total;
}

// Returns what's wrong in plain words, or '' if the entry is fine.
export function problemWith(entry, today) {
  if (!entry.date) return 'Pick a date first.';
  if (entry.date > today) return "That date hasn't happened yet.";
  if (Boolean(entry.bed) !== Boolean(entry.wake)) return 'Add both a bedtime and a wake time.';
  if (!entry.bed && !entry.nap) return 'Add your sleep times or a nap.';
  if (entry.bed && entry.bed === entry.wake) return 'Those times are the same. Check your times.';
  if (nightMinutes(entry) > MAX_NIGHT) return "That's over 14 hours. Check your times (am or pm?).";
  if (entry.nap < 0 || entry.nap > MAX_NAP) return 'Naps can be up to 3 hours.';
  if (entry.note.length > 200) return 'Notes can be up to 200 characters.';
  return '';
}

export const formatMinutes = (total) => {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
};

// Local dates as YYYY-MM-DD. toISOString would give the UTC day instead.
export const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const parseDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (iso, n) => {
  const d = parseDate(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};
