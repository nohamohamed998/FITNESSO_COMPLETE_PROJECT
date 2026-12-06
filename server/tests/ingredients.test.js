import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIngredient } from '../services/ingredients.js';

test('valid ingredient with defaults', () => {
  const r = parseIngredient({ name: '  Oats ', caloriesPer100g: '389', proteinPer100g: 17 });
  assert.equal(r.ok, true);
  assert.equal(r.data.name, 'Oats');
  assert.equal(r.data.caloriesPer100g, 389);
  assert.equal(r.data.carbsPer100g, 0);
  assert.equal(r.data.gramsPerPiece, 100);
  assert.equal(r.data.pricePerGram, 0);
});

test('optional nutrition left empty stays null, never 0', () => {
  const r = parseIngredient({ name: 'Rice', caloriesPer100g: 130, sugarPer100g: null, sodiumPer100g: '', fiberPer100g: 0.4 });
  assert.equal(r.data.sugarPer100g, null);
  assert.equal(r.data.sodiumPer100g, null);
  assert.equal(r.data.fiberPer100g, 0.4);
  assert.equal(r.data.addedSugarPer100g, null);
});

test('bad input returns a message, never throws', () => {
  for (const body of [undefined, null, 'x', [], {}, { name: 'A', caloriesPer100g: 1 }, { name: 'Rice' }, { name: 'Rice', caloriesPer100g: -1 }, { name: 'Rice', caloriesPer100g: 'abc' },
    { name: 'Rice', caloriesPer100g: 10, proteinPer100g: -3 }, { name: 'Rice', caloriesPer100g: 10, gramsPerPiece: 0 }, { name: { $gt: '' }, caloriesPer100g: 1 },
    { name: 'Rice', caloriesPer100g: 10, image: 'javascript:alert(1)' }, { name: 'Rice', caloriesPer100g: 10, allergens: 'nuts' }, { name: 'Rice', caloriesPer100g: Infinity }]) {
    let r; assert.doesNotThrow(() => { r = parseIngredient(body); }, JSON.stringify(body));
    assert.equal(r.ok, false, JSON.stringify(body));
    assert.ok(r.message);
  }
});

test('partial edit only needs the changed fields', () => {
  const r = parseIngredient({ available: false }, { partial: true });
  assert.equal(r.ok, true);
});

test('image allows http(s), local path or empty', () => {
  for (const image of ['', 'https://x.com/a.png', '/ingredient-fallback.svg']) assert.equal(parseIngredient({ name: 'Egg', caloriesPer100g: 140, image }).ok, true);
});
