// Hours and stars. No page code in here, so test.html can check it.
export const MAX_NIGHT = 14 * 60;
export const MAX_NAP = 360;
const STAR_CAP = 9;
const BONUS_FROM = 7 * 60;
const BONUS_STARS = 3;
export const GOAL_WINDOW = 30; // minutes either side of the bedtime goal
export const ON_TIME_STARS = 2;
export const WEEK_GOAL = 10; // nights of 7 hours between you, Monday to Sunday
export const WEEK_STARS = 10;
const REST_NIGHTS = 2; // missed nights in any 7 that a streak survives
export const PLACES = 12;
export const SOUVENIRS = 10;

const minutes = (time) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

// A wake time earlier than the bedtime means the next day.
export const nightSpan = ({ bed, wake }) =>
  bed && wake ? (minutes(wake) - minutes(bed) + 1440) % 1440 : 0;
// `awake` is time spent up in the middle of the night.
export const nightMinutes = (entry) => Math.max(0, nightSpan(entry) - (entry.awake || 0));

export const dayMinutes = (entry) => nightMinutes(entry) + (entry.nap || 0);

// `target` is the bedtime goal as it was when the night was first logged, so changing it never moves old stars.
export const onTime = ({ bed, target }) => {
  if (!bed || !target) return false;
  const gap = (minutes(bed) - minutes(target) + 1440) % 1440;
  return Math.min(gap, 1440 - gap) <= GOAL_WINDOW;
};

export const starsFor = (entry) =>
  Math.min(STAR_CAP, Math.floor(dayMinutes(entry) / 60)) + (onTime(entry) ? ON_TIME_STARS : 0);

export function totalStars(entries) {
  const goodSleepers = {};
  const goodNightsIn = {};
  let total = 0;
  for (const entry of entries) {
    total += starsFor(entry);
    if (dayMinutes(entry) >= BONUS_FROM) {
      goodSleepers[entry.date] = (goodSleepers[entry.date] || 0) + 1;
      if (goodSleepers[entry.date] === 2) total += BONUS_STARS;
      const week = weekStart(entry.date);
      goodNightsIn[week] = (goodNightsIn[week] || 0) + 1;
      if (goodNightsIn[week] === WEEK_GOAL) total += WEEK_STARS;
    }
  }
  return total;
}

export const goodNights = (entries, week) =>
  entries.filter((e) => weekStart(e.date) === week && dayMinutes(e) >= BONUS_FROM).length;

// Consecutive logged nights. Two rest nights in any seven don't break it, and today isn't missed until it's over.
export function streak(entries, user, today) {
  const nights = new Set(entries.filter((e) => e.user === user && e.bed).map((e) => e.date));
  const end = nights.has(today) ? today : addDays(today, -1);
  let count = 0;
  let best = 0;
  let recent = [];
  for (let date = [...nights].sort()[0]; date && date <= end; date = addDays(date, 1)) {
    const logged = nights.has(date);
    recent = [...recent, logged].slice(-7);
    if (logged) best = Math.max(best, ++count);
    else if (recent.filter((night) => !night).length > REST_NIGHTS) {
      count = 0;
      recent = [];
    }
  }
  const week = Array.from({ length: 7 }, (_, i) => nights.has(addDays(end, -i))).filter(Boolean).length;
  return { count, week, best };
}

// Bedtimes grouped by the hour. Counting from noon keeps 1 am after 11 pm.
const BEDTIMES = [[600, 'before 10 pm'], [660, 'between 10 and 11 pm'], [720, 'between 11 pm and midnight'], [1440, 'after midnight']];
const average = (list) => (list.length ? list.reduce((sum, n) => sum + n, 0) / list.length : null);

export function recap(entries, user, today) {
  const nights = entries.filter((e) => e.user === user && e.bed && e.date <= today);
  const between = (from, to) => nights.filter((e) => e.date >= addDays(today, from) && e.date <= addDays(today, to));
  const week = between(-6, 0);
  const slept = average(week.map(dayMinutes));
  const before = average(between(-13, -7).map(dayMinutes));

  // Which bedtime goes with the best moods, once there's enough to compare.
  const groups = BEDTIMES.map(([, label]) => ({ label, moods: [] }));
  for (const entry of nights.filter((e) => e.mood)) {
    const sinceNoon = (minutes(entry.bed) + 720) % 1440;
    groups[BEDTIMES.findIndex(([until]) => sinceNoon < until)].moods.push(entry.mood);
  }
  const ranked = groups.filter((g) => g.moods.length >= 5)
    .map((g) => ({ label: g.label, mood: average(g.moods), moods: g.moods })).sort((a, b) => b.mood - a.mood);
  const enough = ranked.length > 1;

  return {
    nights: week.length,
    average: slept === null ? null : Math.round(slept),
    change: slept === null || before === null ? null : Math.round(slept - before),
    onTime: week.filter(onTime).length,
    goals: week.filter((e) => e.target).length,
    best: enough && standsOut(ranked[0].moods, ranked.at(-1).moods, 0.4) ? ranked[0].label : null,
    enough,
  };
}

// Each logged night brings one postcard home. Ordered by when it was first logged,
// so filling in an old date adds a card at the end instead of reshuffling the book.
export const nightsInOrder = (entries, user) => entries.filter((e) => e.user === user && e.bed)
  .sort((a, b) => (a.first || 0) - (b.first || 0) || a.date.localeCompare(b.date));

// 120 different cards before any repeats.
export const cardAt = (index, offset) => {
  const i = index % (PLACES * SOUVENIRS);
  const place = (i + offset) % PLACES;
  return { place, souvenir: (Math.floor(i / PLACES) + place * 3) % SOUVENIRS };
};

// What a day held, to see what goes with better sleep. ids are saved in entries, so keep them.
export const TAGS = [
  ['coffee', 'Late coffee'], ['screens', 'Screens in bed'], ['dinner', 'Late dinner'], ['stress', 'Stressful day'],
  ['exercise', 'Exercise'], ['reading', 'Read a book'], ['bath', 'Bath or shower'], ['away', 'Slept away'],
];
const sinceNoon = (time) => (minutes(time) + 720) % 1440;
const fromNoon = (n) => {
  const m = (Math.round(n) + 720) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

// Every night of the last `days`, oldest first, and what they have in common.
export function patterns(entries, user, today, days) {
  const from = addDays(today, 1 - days);
  const byDate = Object.fromEntries(entries.filter((e) => e.user === user && e.bed).map((e) => [e.date, e]));
  const nights = Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i);
    const entry = byDate[date];
    return { date, entry, start: entry ? sinceNoon(entry.bed) : null, end: entry ? sinceNoon(entry.bed) + nightSpan(entry) : null };
  });
  const slept = nights.filter((n) => n.entry);
  const bed = average(slept.map((n) => n.start));
  const weekend = (n) => [0, 6].includes(parseDate(n.date).getDay()); // Saturday and Sunday mornings
  const long = (list) => average(list.map((n) => nightMinutes(n.entry)));
  const [off, on] = [slept.filter(weekend), slept.filter((n) => !weekend(n))];
  return {
    nights,
    count: slept.length,
    slept: long(slept),
    bed: bed === null ? null : fromNoon(bed),
    wake: bed === null ? null : fromNoon(average(slept.map((n) => n.end))),
    sway: slept.length < 3 ? null : Math.round(average(slept.map((n) => Math.abs(n.start - bed)))),
    lieIn: off.length < 4 || on.length < 4 ? null : Math.round(long(off) - long(on)),
  };
}

// Is the gap between two sets of nights bigger than their usual ups and downs would make by luck?
// Three and a half standard errors is strict on purpose: with eight things to compare, a looser rule nearly always "finds" one.
function standsOut(a, b, least) {
  const spread = (list) => {
    const middle = average(list);
    return list.reduce((sum, n) => sum + (n - middle) ** 2, 0) / (list.length - 1) / list.length;
  };
  const gap = Math.abs(average(a) - average(b));
  return gap >= least && gap > 3.5 * Math.sqrt(spread(a) + spread(b));
}

// Nights with and without each thing, once there are seven of both. Only nights where the question was answered count.
// At most the two clearest differences, in hours slept or in how rested the morning felt.
export const ENOUGH = 7;
export function whatHelps(entries, user) {
  const nights = entries.filter((e) => e.user === user && e.bed && e.tags);
  return TAGS.flatMap(([id, name]) => {
    const [yes, no] = [nights.filter((e) => e.tags.includes(id)), nights.filter((e) => !e.tags.includes(id))];
    if (yes.length < ENOUGH || no.length < ENOUGH) return [];
    const [long, short] = [yes.map(nightMinutes), no.map(nightMinutes)];
    const [felt, usual] = [yes, no].map((list) => list.flatMap((e) => e.mood || []));
    const change = standsOut(long, short, 20) ? Math.round(average(long) - average(short)) : 0;
    const rested = felt.length >= ENOUGH && usual.length >= ENOUGH && standsOut(felt, usual, 0.5) ? Math.sign(average(felt) - average(usual)) : 0;
    return change || rested ? [{ id, name, change, rested, yes: yes.length, no: no.length }] : [];
  }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 2);
}

// Good morning was tapped at `now`, for a Goodnight at `start`. Works out what to save, and never writes over a night
// that's already there: getting up in the small hours joins the two halves, and sleep in the daytime is a nap.
const TOO_SHORT = 30;
const SAME_NIGHT = 5 * 60; // up for longer than this and it's a separate sleep
export const morningAfter = (start) => (start.getHours() < 12 ? isoDate(start) : addDays(isoDate(start), 1));
export function wakeUp({ user, start, now, entries, target = null }) {
  const time = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const length = Math.round((now - start) / 60000);
  if (length < TOO_SHORT) return { kind: 'short', length: Math.max(0, length) };
  const on = (date) => entries.find((e) => e.user === user && e.date === date);
  const blank = (date) => ({ user, date, bed: null, wake: null, awake: 0, nap: 0, mood: null, note: '', tags: null, target: null });
  const today = isoDate(now);
  const nap = () => {
    const old = on(today) ?? blank(today);
    const minutes = Math.min(MAX_NAP - old.nap, Math.round(length / 15) * 15);
    return { kind: 'nap', minutes, entry: { ...old, nap: old.nap + minutes } };
  };
  const daytime = start.getHours() >= 9 && start.getHours() < 20;
  if (daytime && (length <= 180 || on(today)?.bed)) return nap();
  const date = daytime ? today : morningAfter(start);
  const old = on(date);
  if (!old?.bed) return { kind: 'night', entry: { ...(old ?? blank(date)), bed: time(start), wake: time(now), awake: 0, target } };
  const woke = parseDate(date);
  woke.setHours(...old.wake.split(':').map(Number));
  // The first half of the night can end before midnight, on the evening before the morning it's filed under.
  if (minutes(old.wake) > minutes(old.bed)  && minutes(old.bed) >= 720) woke.setDate(woke.getDate() - 1);
  const up = Math.round((start - woke) / 60000);
  const longest = (now - woke) / 60000 + nightSpan(old);
  if (up >= -1 && up <= SAME_NIGHT && longest <= MAX_NIGHT) {
    return { kind: 'joined', up: Math.max(0, up), entry: { ...old, wake: time(now), awake: (old.awake || 0) + Math.max(0, up) } };
  }
  return up > 0 ? nap() : { kind: 'kept' };
}

// Returns what's wrong in plain words, or '' if the entry is fine.
export function problemWith(entry, today) {
  if (!entry.date) return 'Pick a date first.';
  if (entry.date > today) return "That date hasn't happened yet.";
  if (Boolean(entry.bed) !== Boolean(entry.wake)) return 'Add both a bedtime and a wake time.';
  if (!entry.bed && !entry.nap) return 'Add your sleep times or a nap.';
  if (entry.bed && entry.bed === entry.wake) return 'Those times are the same. Check your times.';
  if (nightSpan(entry) > MAX_NIGHT) return "That's over 14 hours. Check your times (am or pm?).";
  if (entry.nap < 0 || entry.nap > MAX_NAP) return 'Naps can be up to 6 hours.';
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

export const weekStart = (iso) => addDays(iso, -((parseDate(iso).getDay() + 6) % 7));
