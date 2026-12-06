const DAY_MS = 24 * 60 * 60 * 1000;

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function resolveLocalDay({ localDate, timezoneOffsetMinutes, now = new Date() } = {}) {
  const key = typeof localDate === 'string' && localDate.trim() ? localDate.trim() : localDateKey(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    throw Object.assign(new Error('Please use a valid local date (YYYY-MM-DD).'), { status: 400 });
  }

  const [year, month, day] = key.split('-').map(Number);
  const dateCheck = new Date(Date.UTC(year, month - 1, day));
  if (dateCheck.getUTCFullYear() !== year || dateCheck.getUTCMonth() !== month - 1 || dateCheck.getUTCDate() !== day) {
    throw Object.assign(new Error('Please use a valid local date (YYYY-MM-DD).'), { status: 400 });
  }

  const offset = timezoneOffsetMinutes === undefined || timezoneOffsetMinutes === null || timezoneOffsetMinutes === ''
    ? now.getTimezoneOffset()
    : Number(timezoneOffsetMinutes);
  if (!Number.isInteger(offset) || offset < -840 || offset > 840) {
    throw Object.assign(new Error('Invalid timezone offset.'), { status: 400 });
  }

  // getTimezoneOffset is UTC - local time. Convert local midnight to UTC.
  const start = new Date(Date.UTC(year, month - 1, day) + offset * 60 * 1000);
  return { localDateKey: key, timezoneOffsetMinutes: offset, start, end: new Date(start.getTime() + DAY_MS) };
}

export function nutritionLogsForLocalDay(userId, day) {
  return {
    user: userId,
    $or: [
      { localDateKey: day.localDateKey },
      { localDateKey: { $exists: false }, date: { $gte: day.start, $lt: day.end } },
    ],
  };
}
