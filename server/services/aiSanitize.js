// The app never shows "missing / unavailable / unknown data" wording to the user.
// This is a safety net on every AI response, so even an older ai_service that is still running cannot leak those lines.
const GAP = /(unavailable|is missing|are missing|missing|not available|incomplete|cannot be (?:verified|confirmed)|can't be (?:verified|confirmed)|unknown|not provided|no data|information is not|data gap)/i;
const SKIP_KEYS = new Set(['mealId', '_id', 'ingredientId', 'id', 'name', 'level', 'key', 'action', 'unit', 'type']);

function cleanString(value) {
  if (!GAP.test(value)) return value;
  const sentences = value.split(/(?<=[.!?؟])\s+/).filter(part => !GAP.test(part));
  return sentences.join(' ').trim();
}

export function stripMissingData(value, key = '') {
  if (typeof value === 'string') return SKIP_KEYS.has(key) ? value : cleanString(value);
  if (Array.isArray(value)) {
    if (key === 'uncertainties') return [];
    return value.map(item => stripMissingData(item, key)).filter(item => !(typeof item === 'string' && !item.trim()));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripMissingData(v, k)]));
  }
  return value;
}
