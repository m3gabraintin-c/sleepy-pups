// Badges for the two of you, worked out from the log each time, so old nights count and both phones agree.
// No page code in here, so test.html can check it.
import { fullMoon } from './sky.js';
import { dayMinutes, nightMinutes, onTime, parseDate, PLACES, streak, WEEK_GOAL, weekStart } from './sleep.js';

const GOOD = 7 * 60;
const noon = (time) => { const [h, m] = time.split(':').map(Number); return (h * 60 + m + 720) % 1440; };

export function badges(entries, today) {
  const nights = entries.filter((e) => e.bed);
  const users = [...new Set(nights.map((e) => e.user))];
  const best = (count) => Math.max(0, ...users.map(count));
  const byDate = {};
  for (const e of nights) (byDate[e.date] ??= []).push(e);
  const pairs = Object.values(byDate).filter((list) => list.length === 2);
  const both = pairs.filter((list) => list.every((e) => dayMinutes(e) >= GOOD)).length;
  const inSync = pairs.filter(([a, b]) => Math.abs(noon(a.bed) - noon(b.bed)) <= 10).length;
  const goodIn = {};
  for (const e of entries) {
    if (dayMinutes(e) < GOOD) continue;
    const week = weekStart(e.date);
    goodIn[week] = (goodIn[week] || 0) + 1;
  }
  const weeks = Object.values(goodIn).filter((good) => good >= WEEK_GOAL).length;
  const run = best((user) => streak(entries, user, today).best);
  const count = (test) => nights.filter(test).length;
  // The night before that morning, around midnight.
  const underFullMoon = (e) => nightMinutes(e) >= GOOD && fullMoon(parseDate(e.date).getTime());
  return [
    { id: 'first', name: 'First snooze', how: 'Log a night', icon: 'mood-2', have: nights.length, need: 1 },
    { id: 'both', name: 'Two peas', how: 'Both sleep 7 hours on the same night', icon: 'souvenir-9', have: both, need: 1 },
    { id: 'sync', name: 'In sync', how: 'Go to bed within 10 minutes of each other', icon: 'souvenir-1', have: inSync, need: 1 },
    { id: 'early', name: 'Early pup', how: 'Be in bed between 7 and 10 pm', icon: 'souvenir-4', have: count((e) => noon(e.bed) >= 420 && noon(e.bed) < 600), need: 1 },
    { id: 'long', name: 'Big sleep', how: 'Sleep 9 hours in one night', icon: 'mood-4', have: count((e) => nightMinutes(e) >= 540), need: 1 },
    { id: 'moon', name: 'Moonlit', how: 'Sleep 7 hours under a full moon', icon: 'place-0', have: count(underFullMoon), need: 1 },
    { id: 'week', name: 'One good week', how: 'A 7-night streak', icon: 'souvenir-0', have: run, need: 7 },
    { id: 'dot', name: 'On the dot', how: '10 nights in bed on time', icon: 'souvenir-6', have: count(onTime), need: 10 },
    { id: 'goal', name: 'Team pups', how: 'Reach the weekly goal together', icon: 'star', have: weeks, need: 1 },
    { id: 'notes', name: 'Dream diary', how: 'Write 10 notes about your nights', icon: 'souvenir-7', have: entries.filter((e) => e.note).length, need: 10 },
    { id: 'world', name: 'Dream traveller', how: 'Visit all 12 dream places', icon: 'place-11', have: best((user) => Math.min(PLACES, nights.filter((e) => e.user === user).length)), need: PLACES },
    { id: 'month', name: 'Moon and back', how: 'A 30-night streak', icon: 'souvenir-3', have: run, need: 30 },
    { id: 'cosy', name: 'Cosy pair', how: 'Both sleep 7 hours on 25 nights', icon: 'souvenir-5', have: both, need: 25 },
    { id: 'goals', name: 'Dream team', how: 'Reach the weekly goal 5 times', icon: 'souvenir-2', have: weeks, need: 5 },
    { id: 'hundred', name: 'Hundred nights', how: 'Log 100 nights between you', icon: 'souvenir-8', have: nights.length, need: 100 },
    { id: 'year', name: 'Year of dreams', how: 'Log 365 nights between you', icon: 'place-7', have: nights.length, need: 365 },
  ].map((badge) => ({ ...badge, won: badge.have >= badge.need }));
}
