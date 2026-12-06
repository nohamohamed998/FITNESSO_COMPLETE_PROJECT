import test from 'node:test';
import assert from 'node:assert/strict';
import { safeNonNegativeValue } from './nonNegativeInput.js';

test('preserves zero and valid positive input', () => { assert.equal(safeNonNegativeValue('0'), '0'); assert.equal(safeNonNegativeValue('12.5'), '12.5'); });
test('clamps pasted or typed negative and non-finite values to zero', () => { assert.equal(safeNonNegativeValue('-10'), '0'); assert.equal(safeNonNegativeValue('NaN'), '0'); assert.equal(safeNonNegativeValue('Infinity'), '0'); });
test('allows an empty field while the user is editing', () => { assert.equal(safeNonNegativeValue(''), ''); });

test('removes redundant leading zeroes without losing decimals', () => {
 assert.equal(safeNonNegativeValue('089'), '89');
 assert.equal(safeNonNegativeValue('045'), '45');
 assert.equal(safeNonNegativeValue('0150'), '150');
 assert.equal(safeNonNegativeValue('0.5'), '0.5');
 assert.equal(safeNonNegativeValue('12.75'), '12.75');
 assert.equal(safeNonNegativeValue('000.50'), '0.50');
 assert.equal(safeNonNegativeValue('0.'), '0.');
});
