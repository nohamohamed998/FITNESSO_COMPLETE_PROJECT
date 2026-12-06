import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocalDay, nutritionLogsForLocalDay } from '../services/localDay.js';

test('resolves a local date to the correct UTC day window for UTC+2', () => {
  const day = resolveLocalDay({ localDate: '2026-12-02', timezoneOffsetMinutes: -120 });
  assert.equal(day.localDateKey, '2026-12-02');
  assert.equal(day.start.toISOString(), '2026-12-01T22:00:00.000Z');
  assert.equal(day.end.toISOString(), '2026-12-02T22:00:00.000Z');
});

test('creates a query that supports new local-date logs and legacy date-only logs', () => {
  const day = resolveLocalDay({ localDate: '2026-12-02', timezoneOffsetMinutes: -120 });
  const query = nutritionLogsForLocalDay('user-id', day);
  assert.equal(query.user, 'user-id');
  assert.equal(query.$or[0].localDateKey, '2026-12-02');
  assert.equal(query.$or[1].localDateKey.$exists, false);
  assert.equal(query.$or[1].date.$gte.toISOString(), '2026-12-01T22:00:00.000Z');
});

test('rejects invalid local dates and timezone offsets', () => {
  assert.throws(() => resolveLocalDay({ localDate: '2026-02-30', timezoneOffsetMinutes: 0 }), /valid local date/);
  assert.throws(() => resolveLocalDay({ localDate: '2026-12-02', timezoneOffsetMinutes: 900 }), /timezone offset/);
});
