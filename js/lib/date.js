// Local-date helpers. Everything is stored as 'YYYY-MM-DD' in *local* time,
// so a 22:00 workout never lands on tomorrow's sheet.

export function todayISO(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'Mon 4 Sep' — compact, used in history rows. */
export function formatShort(iso) {
  const d = parseISO(iso);
  if (!d) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** 'Monday 4 September 2025' — used for section headers and detail. */
export function formatLong(iso) {
  const d = parseISO(iso);
  if (!d) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** 'today' / 'yesterday' / '5 days ago' / '3 weeks ago'. */
export function relative(iso) {
  const days = daysAgo(iso);
  if (days == null) return '';
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}

export function daysAgo(iso, from = new Date()) {
  const d = parseISO(iso);
  if (!d) return null;
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((b - a) / 86400000);
}

export function parseISO(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** [{ date, entries }] newest date first, entries in insertion order. */
export function groupByDate(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (!groups.has(entry.date)) groups.set(entry.date, []);
    groups.get(entry.date).push(entry);
  }
  return [...groups.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, items]) => ({ date, entries: items }));
}
