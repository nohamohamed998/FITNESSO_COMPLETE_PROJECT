import test from 'node:test';import assert from 'node:assert/strict';
import {conditionGuide,CONDITIONS,AR} from '../services/conditionGuide.js';
const meals=[
 {_id:'1',name:'Chicken Bowl',ingredients:['chicken','broccoli'],allergens:[],nutrition:{calories:400,protein:35,carbs:20,fat:8,fiber:6,sodium:300,saturatedFat:2}},
 {_id:'2',name:'Pasta Cream',ingredients:['pasta','cream'],allergens:['gluten','milk'],nutrition:{calories:700,protein:15,carbs:90,fat:30,saturatedFat:15,sodium:900}},
 {_id:'3',name:'Rice Plate',ingredients:['rice'],allergens:[],nutrition:{calories:500,protein:10,carbs:80,fat:5}},
 {_id:'4',name:'Peanut Shake',ingredients:['peanut'],allergens:['peanut'],nutrition:{calories:300,protein:20,carbs:20,fat:10}}];
test('every defined condition has meals-rule, warnings and tips',()=>{for(const [k,c] of Object.entries(CONDITIONS)){assert.ok(c.label&&c.tips.length&&c.avoid.length&&c.limit.length&&typeof c.fits==='function',k)}});
test('all four project conditions are covered',()=>assert.deepEqual(Object.keys(CONDITIONS).sort(),['diabetes','food_allergies','high_cholesterol','hypertension']));
test('diabetes excludes high carb meals',()=>{const g=conditionGuide({healthConditions:['diabetes']},meals);const ids=g.conditions[0].meals.map(m=>m._id);assert.ok(ids.includes('1'));assert.ok(!ids.includes('2')&&!ids.includes('3'))});
test('profile allergies hide meals for every condition',()=>{const g=conditionGuide({healthConditions:['diabetes'],allergies:['peanut']},meals);for(const c of g.conditions)assert.ok(!c.meals.some(m=>m._id==='4'))});
test('missing nutrition values are skipped without error',()=>{const g=conditionGuide({healthConditions:['hypertension','high_cholesterol']},[{_id:'x',name:'Plain salad',nutrition:{calories:100}}]);assert.equal(g.conditions[0].meals.length,1)});
test('no conditions gives empty list and unknown keys ignored',()=>{assert.equal(conditionGuide({},meals).conditions.length,0);assert.equal(conditionGuide({healthConditions:['zzz']},meals).conditions.length,0)});
test('empty result gives a friendly note',()=>{const g=conditionGuide({healthConditions:['diabetes']},[meals[2]]);assert.ok(g.conditions[0].note)});
test('every condition has Arabic text with matching list sizes',()=>{for(const [k,c] of Object.entries(CONDITIONS)){const a=AR[k];assert.ok(a&&a.label,k);assert.equal(a.tips.length,c.tips.length,k);assert.equal(a.limit.length,c.limit.length,k);assert.equal(a.avoid.length,c.avoid.length,k)}});
test('Arabic allergy name hides matching meals',()=>{const g=conditionGuide({healthConditions:['food_allergies'],allergies:['لبن']},[{_id:'a',name:'Shake',ingredients:['لبن'],nutrition:{calories:200}},{_id:'b',name:'Salad',nutrition:{calories:150}}]);assert.deepEqual(g.conditions[0].meals.map(m=>m._id),['b'])});

test('diabetes pick without added-sugar data states its basis and carries neutral advice',()=>{
 const g=conditionGuide({healthConditions:['diabetes']},[{_id:'a',name:'Bowl',ingredients:['chicken'],allergens:[],nutrition:{calories:400,carbs:30}}]);
 const m=g.conditions[0].meals[0];assert.match(m.basis,/Carbs 30 g/);assert.match(m.caution,/added sugar/);assert.ok(m.cautionAr);
});
test('diabetes does not pick a meal with no carb data at all',()=>{
 const g=conditionGuide({healthConditions:['diabetes']},[{_id:'a',name:'Mystery',nutrition:{calories:400}}]);
 assert.equal(g.conditions[0].meals.length,0);assert.ok(g.conditions[0].note);
});
test('hypertension pick without sodium data says it was chosen by ingredients and advises less salt',()=>{
 const g=conditionGuide({healthConditions:['hypertension']},[{_id:'a',name:'Salad',nutrition:{calories:100}}]);
 const m=g.conditions[0].meals[0];assert.match(m.basis,/ingredients only/);assert.match(m.caution,/salt/);
});
test('allergen caution stays visible for meals without allergen labels when the user has an allergy',()=>{
 const g=conditionGuide({healthConditions:['food_allergies'],allergies:['peanut']},[{_id:'a',name:'Salad',ingredients:['lettuce'],nutrition:{calories:100}}]);
 assert.match(g.conditions[0].meals[0].caution,/Confirm allergens with the restaurant/);
});
