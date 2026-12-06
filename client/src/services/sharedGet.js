import api from './api.js';

// Several components asking for the same GET at the same moment (for example one cart check per meal card)
// share one network request. Results are reused for a short time and dropped when the data changes.
const cache = new Map();
export function sharedGet(url, ttlMs = 2000) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.time < ttlMs) return hit.promise;
  const promise = api.get(url);
  cache.set(url, { time: Date.now(), promise });
  promise.catch(() => { if (cache.get(url)?.promise === promise) cache.delete(url); });
  return promise;
}
export function forgetShared(...urls) { urls.forEach(url => cache.delete(url)); }
export function clearShared() { cache.clear(); }

if (typeof window !== 'undefined') {
  window.addEventListener('fitnesso-cart-changed', () => forgetShared('/cart'));
  window.addEventListener('fitnesso-data-changed', () => forgetShared('/cart', '/favorites'));
}
