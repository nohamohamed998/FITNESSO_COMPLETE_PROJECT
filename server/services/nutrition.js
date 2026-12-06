const activityFactors={sedentary:1.2,light:1.375,moderately:1.55,very:1.725,extra:1.9};
export function calculateNutrition({age,height,weight,sex='unspecified',activity='moderately',goal='maintain',calorieTarget}){if(![age,height,weight].every(v=>Number.isFinite(Number(v)))||Number(age)<=0||Number(height)<=0||Number(weight)<=0||age<18||height<100||weight<30)throw Object.assign(new Error('For adults 18+, enter valid age, height and weight. For minors, seek qualified nutrition guidance.'),{status:400});const sexOffset=sex==='male'?5:sex==='female'?-161:-78;const bmr=10*weight+6.25*height-5*age+sexOffset;const tdee=bmr*(activityFactors[activity]||1.55);const adjustment=goal==='lose'?-300:goal==='gain'?250:0;const target=calorieTarget||Math.round(Math.max(tdee+adjustment,1200));const proteinPerKg=goal==='gain'?1.8:goal==='lose'?1.6:1.4;const protein=Math.round(weight*proteinPerKg);const fat=Math.round(weight*.8);const remaining=Math.max(0,target-protein*4-fat*9);const carbs=Math.round(remaining/4);return {bmi:+(weight/((height/100)**2)).toFixed(1),bmr:Math.round(bmr),tdee:Math.round(tdee),calories:Math.round(target),protein,carbs,fat};}
export function scoreMeal(meal,profile,budget){const n=meal.nutrition||{};let score=60;const goal=profile?.goal||'healthy';if(goal==='gain')score+=Math.min(20,(n.protein||0)/2);if(goal==='lose')score+=Math.max(0,15-Math.abs((budget||600)-(n.calories||0))/35);if(goal==='maintain'||goal==='healthy')score+=10-Math.min(10,Math.abs(550-(n.calories||0))/80);if(profile?.preferences?.some(p=>meal.dietaryTags?.includes(p)))score+=10;if(budget&&n.calories>budget)score-=45;return Math.max(0,Math.min(99,Math.round(score)));}


export function sumNutritionRecords(records = []) {
 const totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
 for (const record of records) {
  const quantity = Number(record?.quantity ?? 1);
  if (!Number.isFinite(quantity) || quantity <= 0) continue;
  for (const key of Object.keys(totals)) {
   const value = Number(record?.nutrition?.[key]);
   if (Number.isFinite(value) && value >= 0) totals[key] += value * quantity;
  }
 }
 return totals;
}

export function consumedOrdersAfterReset(orders = [], resetAt = null) {
 const boundary = resetAt ? new Date(resetAt).getTime() : Number.NEGATIVE_INFINITY;
 return orders.filter(order => {
  if (!order?.consumedAt) return false;
  const consumedAt = new Date(order.consumedAt).getTime();
  return Number.isFinite(consumedAt) && consumedAt > boundary;
 });
}

// Remaining is actual unconsumed daily allowance. Unconsumed orders are
// displayed separately as planned, not silently deducted from eaten calories.
export function calculateDailyBudget(profile, consumed = {}, planned = {}) {
 const keys=['calories','protein','carbs','fat'];
 const targets={calories:profile.calorieTarget,protein:profile.proteinTarget,carbs:profile.carbsTarget,fat:profile.fatTarget};
 for(const key of keys){
  const target=Number(targets[key]);
  targets[key]=Number.isFinite(target)&&target>=0?target:0;
 }
 const safe=(value)=>{const n=Number(value);return Number.isFinite(n)&&n>=0?n:0;};
 const remaining=Object.fromEntries(keys.map(key=>[key,Math.max(0,targets[key]-safe(consumed[key]))]));
 const availableAfterPlanned=Object.fromEntries(keys.map(key=>[key,Math.max(0,remaining[key]-safe(planned[key]))]));
 const overage={calories:Math.max(0,safe(consumed.calories)+safe(planned.calories)-targets.calories),consumedCalories:Math.max(0,safe(consumed.calories)-targets.calories)};
 return {targets,remaining,availableAfterPlanned,overage};
}
