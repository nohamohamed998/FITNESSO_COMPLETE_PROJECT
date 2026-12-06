import test from 'node:test';
import assert from 'node:assert/strict';
import { findNegativeNumericInput } from '../middleware/numericValidation.js';

test('accepts zero and positive numeric values at any nesting depth', () => {
  assert.equal(findNegativeNumericInput({ weight: 0, profile: { height: '170', nutrition: { carbs: 42.5 } } }), null);
});

test('rejects negative values in nested ingredient quantities and prices', () => {
  assert.deepEqual(findNegativeNumericInput({ items: [{ grams: -1 }, { pricePerGram: 0.2 }] }), { field: 'body.items[0].grams' });
});

test('rejects NaN and Infinity strings in numeric fields', () => {
  assert.deepEqual(findNegativeNumericInput({ calories: 'NaN' }), { field: 'body.calories' });
  assert.deepEqual(findNegativeNumericInput({ weight: 'Infinity' }), { field: 'body.weight' });
});

test('does not mistake non-numeric text fields for numerical inputs', () => {
  assert.equal(findNegativeNumericInput({ name: '-special meal', phone: '+20-100-000-0000' }), null);
});
