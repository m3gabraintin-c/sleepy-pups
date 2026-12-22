// A nightly calendar event, half an hour before the bedtime goal. The calendar does the reminding,
// so it works with the app closed and needs no server.
import { parseDate } from './sleep.js';

const WIND_DOWN = 30;
const TITLE = 'Wind down with the pups';
const pad = (n) => String(n).padStart(2, '0');
// Local time with no zone, so it stays at bedtime wherever the phone is.
const stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

function span(today, target) {
  const [h, m] = target.split(':').map(Number);
  const start = parseDate(today);
  start.setHours(h, m - WIND_DOWN);
  return [stamp(start), stamp(new Date(start.getTime() + 15 * 60000))];
}

export function calendarFile(today, target) {
  const [start] = span(today, target);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//sleepy-pups//EN', 'BEGIN:VEVENT',
    'UID:bedtime@sleepy-pups', `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${start}`, 'DURATION:PT15M', 'RRULE:FREQ=DAILY', `SUMMARY:${TITLE}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${TITLE}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

export const googleLink = (today, target) => `https://calendar.google.com/calendar/render?${new URLSearchParams({
  action: 'TEMPLATE', text: TITLE, dates: span(today, target).join('/'), recur: 'RRULE:FREQ=DAILY',
})}`;

export function download(name, text, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
