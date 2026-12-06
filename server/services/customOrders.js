// Integer minor-units calculation avoids floating-point price drift. Prices are stored in EGP.
export function calculateCustomOrder(input,ingredients){
 const byId=new Map(ingredients.map(i=>[String(i._id),i]));
 const items=input.map(({ingredientId,grams})=>{
  const i=byId.get(ingredientId);if(!i||!Number.isFinite(grams)||grams<=0||grams>3000)throw Object.assign(new Error('Invalid ingredient or quantity'),{status:400});
  const pricePerGram=Number(i.pricePerGram);
  if(!Number.isFinite(pricePerGram)||pricePerGram<0)throw Object.assign(new Error('Invalid ingredient price'),{status:400});
  const cents=Math.round((grams*pricePerGram+Number.EPSILON)*100);
  const nutrition=Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,Math.round((Number(i[k+'Per100g']||0)*grams/100)*10)/10]));
  return {ingredient:i._id,name:i.name,grams,pricePerGram,subtotal:cents/100,nutrition,preparationState:i.preparationState||'as listed'};
 });
 const totalCents=items.reduce((a,i)=>a+Math.round(i.subtotal*100),0);
 const nutrition=Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,Math.round(items.reduce((sum,i)=>sum+i.nutrition[k],0)*10)/10]));
 return {items,total:totalCents/100,nutrition,weight:items.reduce((sum,i)=>sum+i.grams,0)};
}
