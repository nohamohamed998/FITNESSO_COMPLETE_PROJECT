import test from 'node:test';import assert from 'node:assert/strict';import {calculateNutrition,sumNutritionRecords,consumedOrdersAfterReset} from '../services/nutrition.js';
test('calculates adult calorie and macro targets',()=>{const x=calculateNutrition({age:28,height:175,weight:75,sex:'male',activity:'moderately',goal:'maintain'});assert.equal(x.bmi,24.5);assert.ok(x.calories>1800);assert.ok(x.protein>0&&x.carbs>0&&x.fat>0);});
test('rejects minors from automated target generation',()=>{assert.throws(()=>calculateNutrition({age:16,height:165,weight:55}),/18\+/);});

test('rejects zero, negative and non-finite values before calorie calculations',()=>{for(const input of [{age:0,height:170,weight:60},{age:25,height:0,weight:60},{age:25,height:170,weight:-1},{age:NaN,height:170,weight:60}])assert.throws(()=>calculateNutrition(input),/valid age, height and weight/);});

test('adds the exact saved-meal nutrition to the daily totals',()=>{
 const totals=sumNutritionRecords([{name:'My healthy bowl',quantity:1,nutrition:{calories:612,protein:35,carbs:58,fat:22}}]);
 assert.deepEqual(totals,{calories:612,protein:35,carbs:58,fat:22});
});
test('intentional repeat consumption adds another serving without mutating the snapshot',()=>{
 const meal={quantity:1,nutrition:{calories:612,protein:35,carbs:58,fat:22}};
 const totals=sumNutritionRecords([meal,meal]);
 assert.deepEqual(totals,{calories:1224,protein:70,carbs:116,fat:44});
});
test('ignores invalid or negative nutrition values instead of creating negative totals',()=>{
 const totals=sumNutritionRecords([{quantity:1,nutrition:{calories:-10,protein:NaN,carbs:5,fat:Infinity}}]);
 assert.deepEqual(totals,{calories:0,protein:0,carbs:5,fat:0});
});

test('daily reset excludes earlier consumed orders without deleting order records',()=>{
 const before={_id:'before',consumedAt:new Date('2026-12-02T10:00:00Z')};
 const after={_id:'after',consumedAt:new Date('2026-12-02T12:00:00Z')};
 const unconsumed={_id:'planned',consumedAt:null};
 const kept=consumedOrdersAfterReset([before,after,unconsumed],new Date('2026-12-02T11:00:00Z'));
 assert.deepEqual(kept,[after]);
 assert.ok(before.consumedAt);
 assert.equal(unconsumed.consumedAt,null);
});
