/** Shared guard for every controlled numeric input. Empty values remain empty
 * while editing; pasted/typed negatives and non-finite values are clamped to 0. */
export function safeNonNegativeValue(value) {
  const text = String(value ?? '');
  if (text === '') return '';
  // Preserve in-progress decimals, including 0.5 and a trailing decimal point.
  if (/^0*\d+(?:\.\d*)?$/.test(text)) {
    const [whole, fractional] = text.split('.');
    const normalized = whole.replace(/^0+(?=\d)/, '');
    return fractional === undefined ? normalized : `${normalized}.${fractional}`;
  }
  // An intermediate decimal point is allowed while typing, but cannot be submitted.
  if (text === '.') return text;
  // Reject negative values and other non-numeric characters.
  return '0';
}

export function validNonNegativeNumber(value, { required = true } = {}) {
  if (value === '' || value === null || value === undefined) return !required;
  if (typeof value === 'string' && !/^(?:\d+)(?:\.\d+)?$/.test(value)) return false;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0;
}

export function submitNonNegativeNumber(value, { required = true } = {}) {
  if (!validNonNegativeNumber(value, { required })) throw new Error('Please enter a valid non-negative number.');
  return value === '' || value === null || value === undefined ? null : Number(value);
}

export function preventNegativeNumberKeys(event) {
  if (['-', '−', 'e', 'E', '+'].includes(event.key)) event.preventDefault();
}

export function handleNonNegativeChange(event, onChange) {
  const value = safeNonNegativeValue(event.target.value);
  if (value === event.target.value) return onChange(event);
  const target = Object.create(event.target);
  Object.defineProperty(target, 'value', { value, enumerable: true });
  onChange({ ...event, target, currentTarget: event.currentTarget });
}
