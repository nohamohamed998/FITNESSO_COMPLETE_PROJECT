import test from 'node:test';
import assert from 'node:assert/strict';
import { stripMissingData } from '../services/aiSanitize.js';

test('removes missing-data sentences but keeps real advice and allergy cautions', () => {
  const input = {
    recommendations: [{ mealId: 'm1', reason: 'Consider a smaller carbohydrate portion.', warnings: ['Added-sugar information is unavailable; review sauces and sweeteners.', 'Sodium data is missing; a lower-sodium claim cannot be verified.', 'Saturated-fat information is missing.', 'Consider reducing added sugars.'] }],
    indicator: { level: 'caution', reason: 'Review this meal. Sodium data is missing.', uncertainties: ['Added-sugar'] },
    warnings: ['Tomato: confirm its allergens with the restaurant before ordering.'],
  };
  const out = stripMissingData(input);
  assert.deepEqual(out.recommendations[0].warnings, ['Consider reducing added sugars.']);
  assert.equal(out.recommendations[0].mealId, 'm1');
  assert.equal(out.indicator.reason, 'Review this meal.');
  assert.deepEqual(out.indicator.uncertainties, []);
  assert.equal(out.indicator.level, 'caution');
  assert.deepEqual(out.warnings, ['Tomato: confirm its allergens with the restaurant before ordering.']);
});

test('neutral advice and allergen cautions survive the filter',()=>{
  const out=stripMissingData({warnings:['Check sauces and sweeteners for added sugar.','Go easy on added salt and salty sauces.','Confirm allergens with the restaurant before ordering.'],indicator:{level:'neutral',label:'No conflicts in what we checked'}});
  assert.equal(out.warnings.length,3);assert.equal(out.indicator.label,'No conflicts in what we checked');
});
