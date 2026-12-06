import { normalizeVoiceText } from './voiceCommands.js';

const normalize = value => normalizeVoiceText(String(value || '')).replace(/(?<!\d)\.|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
const courtesy = /^(?:(?:hey|hi|please) |(?:can|could|would|will|may) (?:i|you) |(?:i d like|i would like|i want|i ll have|i ll take|let me)(?: to)? )+/;
const request = /^(?:add|order|buy|get me|give me|put|have|take|remove|delete|how much (?:is|does)|how many calories (?:are in|does|in)|what s in|what (?:is|are) in|what are the ingredients (?:in|of)|show me|show|view|open|see|filter(?: by)?|find|search(?: for)?|details(?: for| of| about)?|ingredients(?: in| of)?|nutrition(?: for| of)?)\b/;
const genericOrder = /^(?:my |the |this )?(?:order|cart|bag|checkout|basket|it|this|now|please)$/;

export function readEnglishMenuRequest(rawText) {
  if (!/[a-z]/i.test(rawText) || /\p{Script=Arabic}/u.test(rawText)) return null;
  const text = normalize(rawText);
  if (/\b(?:do not|don t|don’t|not yet|don t want)\b/.test(text)) return null;
  const words = text.replace(courtesy, '');
  const verb = words.match(request)?.[0];
  let query = (verb ? words.slice(verb.length) : words).trim()
    .replace(/^(?:(?:me|please) )+/, '')
    .replace(/(?: (?:in|into|to|from) (?:(?:my|the) )?(?:cart|bag|basket)| please| on the menu)+$/, '')
    .replace(/^(?:the|a|an) /, '')
    .replace(/ (?:cost|have|contain)$/, '');
  if (/\b(?:without|except|with no|no extra)\b/.test(query)) return null;
  let action = 'details';
  if (['order', 'buy'].includes(verb)) action = 'order';
  else if (['add', 'get me', 'give me', 'put', 'have', 'take'].includes(verb) || (!verb && words !== text && /^(?:i want|i d like|i would like|i ll)/.test(text))) action = 'add';
  else if (['remove', 'delete'].includes(verb)) action = 'remove';
  else if (/^(?:what |ingredients)/.test(verb || '')) action = 'ingredients';
  else if (/^(?:nutrition|how many)/.test(verb || '')) action = 'nutrition';
  else if (verb?.startsWith('how much')) action = 'price';
  else if (verb?.startsWith('search') || verb === 'find') action = 'search';
  let quantity = 1;
  if (['order', 'add'].includes(action) && /^\d/.test(query)) {
    const amount = query.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
    if (!amount) return null;
    quantity = /(?:^|\s)[−-]\s*\d/.test(rawText) ? -1 : Number(amount[1]);
    query = amount[2];
  }
  if (!verb && !query) return null;
  if (genericOrder.test(query) || (action === 'order' && !query)) return null;
  if (action === 'add' && /^to (?:my |the )?(?:cart|bag|basket)$/.test(query)) query = '';
  return { action, query, quantity };
}

const singular = token => token.length > 3 ? token.replace(/ies$/, 'y').replace(/s$/, '') : token;
const tokens = value => value.split(' ').filter(word => !['and', 'with', 'of', 'the', 'a', 'an'].includes(word)).map(singular);
const variants = meal => [meal.name, ...(meal.aliases || [])].map(normalize).filter(Boolean);

export function resolveEnglishMenuRequest(requested, catalog, currentMealId) {
  if (!requested) return null;
  const { action, query, quantity } = requested;
  const meals = catalog.filter(meal => meal._id && meal.available !== false);
  const categories = [...new Set(meals.map(meal => meal.categoryName).filter(Boolean))];
  const category = categories.find(name => normalize(name) === query);
  if (['details', 'search'].includes(action) && (category || ['all', 'all categories', 'all meals', 'full menu'].includes(query))) {
    return { type: 'menu-filter', category: category || 'All' };
  }
  if (action === 'search' && query) return { type: 'menu-filter', query };
  const exact = meals.filter(meal => variants(meal).includes(query));
  const words = tokens(query).filter(Boolean);
  const matches = exact.length ? exact : !query && currentMealId
    ? meals.filter(meal => String(meal._id) === String(currentMealId))
    : words.length >= 2 ? meals.filter(meal => variants(meal).some(name => words.every(word => tokens(name).includes(word)))) : [];
  if (matches.length > 1) return {
    type: 'clarify', candidates: matches.map(meal => meal.name),
    message: 'Several menu items match. Say the full name of the one you want.',
  };
  if (!matches.length) return null;
  const mealId = String(matches[0]._id);
  if (['order', 'add'].includes(action) && (!Number.isInteger(quantity) || quantity < 1 || quantity > 20)) {
    return { type: 'clarify', message: 'Choose a quantity from 1 to 20.' };
  }
  if (action === 'order') return { type: 'menu-order', mealId, quantity, requiresConfirmation: true };
  if (action === 'add' || action === 'remove') return { type: 'menu-meal', action, mealId, quantity };
  return { type: 'menu-info', action, mealId };
}
