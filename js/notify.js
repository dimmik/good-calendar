// Notifications shown by the open calendar itself (no server): a summary of the day and
// reminders before events. They work only while the app runs on this device; settings and the
// log of what was already shown are kept on the device, not synced.
import { ymd, startOfDay, addDays, withTime } from './dates.js';
import { eventDatesInRange } from './rules.js';

export const LEAD_MIN = 30; // remind this many minutes before an event with a time
export const ALLDAY_AT = '07:00'; // events without a time: remind at this hour on the day

const PREFS_KEY = 'good-calendar:notify';
const SENT_KEY = 'good-calendar:notify-sent';
const KEEP_MS = 3 * 864e5;

export function loadNotifyPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
    return { summary: p.summary === true, remind: p.remind === true };
  } catch { return { summary: false, remind: false }; }
}

export function saveNotifyPrefs(p) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ summary: !!p.summary, remind: !!p.remind })); } catch { /* no storage */ }
}

/** Reminders already shown on this device: key → when (shared by all tabs of this browser). */
export function loadSent() {
  try {
    const o = JSON.parse(localStorage.getItem(SENT_KEY));
    return o && typeof o === 'object' ? o : {};
  } catch { return {}; }
}

export function markSent(key, at = Date.now()) {
  const o = loadSent();
  for (const k of Object.keys(o)) if (!(at - o[k] < KEEP_MS)) delete o[k];
  o[key] = at;
  try { localStorage.setItem(SENT_KEY, JSON.stringify(o)); } catch { /* no storage */ }
}

export const reminderKey = (ev, day) => `${ev.cal || 'me'}:${ev.id}:${ymd(day)}:${ev.time || 'day'}`;

/**
 * Reminders due at `now`: for events with a time — from LEAD_MIN before the start until the start;
 * for all-day events — from ALLDAY_AT until the end of that day. Skips keys in `sent`.
 */
export function dueReminders(events, now, sent = {}) {
  const today = startOfDay(now);
  const out = [];
  for (const ev of events) {
    for (const day of eventDatesInRange(ev, today, addDays(today, 1))) {
      let from;
      let until;
      if (ev.time) {
        until = withTime(day, ev.time);
        from = new Date(until.getTime() - LEAD_MIN * 6e4);
      } else {
        from = withTime(day, ALLDAY_AT);
        until = addDays(day, 1);
      }
      if (now < from || now >= until) continue;
      const key = reminderKey(ev, day);
      if (sent[key]) continue;
      out.push({ key, ev, day, start: ev.time ? until : null });
    }
  }
  return out.sort((a, b) => (a.start || a.day) - (b.start || b.day));
}

export const notifySupported = () => typeof Notification !== 'undefined';

/** Ask once if needed; true when notifications may be shown. */
export async function ensurePermission() {
  if (!notifySupported()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try { return (await Notification.requestPermission()) === 'granted'; } catch { return false; }
}

/** Show a system notification (through the service worker: Android allows only that). */
export async function showNote(title, opts = {}) {
  if (!notifySupported() || Notification.permission !== 'granted') return false;
  const o = { lang: 'ru', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', ...opts };
  try {
    const reg = navigator.serviceWorker && await Promise.race([
      navigator.serviceWorker.getRegistration(),
      new Promise((r) => setTimeout(() => r(null), 1500)),
    ]);
    if (reg && reg.showNotification) { await reg.showNotification(title, o); return true; }
  } catch { /* fall back below */ }
  try { new Notification(title, o); return true; } catch { return false; }
}
