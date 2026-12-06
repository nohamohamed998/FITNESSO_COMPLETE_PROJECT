import test from 'node:test';
import assert from 'node:assert/strict';
import { priceCartCustomItems, sameCustomMeal } from '../services/cartCustom.js';
import { parseIngredient } from '../services/ingredients.js';

const ingredients = [
  { _id: 'chicken', name: 'Chicken', pricePerGram: 0.4, caloriesPer100g: 165, proteinPer100g: 31, carbsPer100g: 0, fatPer100g: 3.6, available: true },
  { _id: 'rice', name: 'Rice', pricePerGram: 0.1, caloriesPer100g: 123, proteinPer100g: 2.7, carbsPer100g: 28, fatPer100g: 0.3, available: true },
  { _id: 'old', name: 'Old', pricePerGram: 0.2, caloriesPer100g: 100, available: false },
];
const meal = (name, items) => ({ _id: 'c1', name, items: items.map(([ingredient, grams]) => ({ ingredient, grams })) });

test('custom meal in the bag is priced from current ingredient data', () => {
  const [m] = priceCartCustomItems([meal('My bowl', [['chicken', 150], ['rice', 200]])], ingredients);
  assert.equal(m.unavailable, false);
  assert.equal(m.total, 80);
  assert.equal(m.lines.length, 2);
  assert.equal(m.nutrition.calories, 493.5);
  assert.equal(m.name, 'My bowl');
});

test('a meal with an archived or missing ingredient is flagged, never priced', () => {
  assert.equal(priceCartCustomItems([meal('A', [['chicken', 100], ['old', 50]])], ingredients)[0].unavailable, true);
  assert.equal(priceCartCustomItems([meal('B', [['ghost', 50]])], ingredients)[0].unavailable, true);
  assert.equal(priceCartCustomItems([meal('C', [])], ingredients)[0].unavailable, true);
  assert.deepEqual(priceCartCustomItems(undefined, ingredients), []);
});

test('the same meal added twice is recognised (no duplicate lines in the bag)', () => {
  const a = { name: 'My Bowl', items: [{ ingredient: 'chicken', grams: 150 }, { ingredient: 'rice', grams: 200 }] };
  assert.equal(sameCustomMeal(a, { name: ' my bowl ', items: [{ ingredient: 'rice', grams: 200 }, { ingredient: 'chicken', grams: 150 }] }), true);
  assert.equal(sameCustomMeal(a, { name: 'My Bowl', items: [{ ingredient: 'chicken', grams: 160 }, { ingredient: 'rice', grams: 200 }] }), false);
});

test('ingredient voice names (aliases) are accepted and cleaned', () => {
  const r = parseIngredient({ name: 'Meat', caloriesPer100g: 250, aliases: [' لحمة ', 'meat'] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.aliases, ['لحمة', 'meat']);
});
