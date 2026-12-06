import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateDailyBudget} from '../services/nutrition.js';
const profile={calorieTarget:2000,proteinTarget:120,carbsTarget:250,fatTarget:70};
test('pending orders are shown separately and do not silently consume calories',()=>{
 const v=calculateDailyBudget(profile,{calories:612,protein:30,carbs:50,fat:20},{calories:23000});
 assert.equal(v.remaining.calories,1388);
 assert.equal(v.availableAfterPlanned.calories,0);
 assert.equal(v.targets.calories,2000);
});
test('consumed calories reduce actual remaining calories',()=>{
 const v=calculateDailyBudget(profile,{calories:1900},{calories:0});
 assert.equal(v.remaining.calories,100);
});
test('overage is distinct from displayed nonnegative remaining',()=>{
 const v=calculateDailyBudget(profile,{calories:2400},{calories:200});
 assert.equal(v.remaining.calories,0);
 assert.equal(v.overage.consumedCalories,400);
 assert.equal(v.overage.calories,600);
});
test('invalid nutrition values never produce NaN or negative totals',()=>{
 const v=calculateDailyBudget(profile,{calories:NaN,protein:-4},{calories:Infinity});
 assert.equal(v.remaining.calories,2000);
 assert.equal(v.remaining.protein,120);
 assert.equal(v.availableAfterPlanned.calories,2000);
});
