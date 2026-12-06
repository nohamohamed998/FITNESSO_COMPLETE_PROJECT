// Per-condition guidance: meals that fit, foods to limit/avoid, and short tips.
// General nutrition guidance only. It never diagnoses and does not replace a doctor or dietitian.
// Missing nutrition values are skipped silently and never shown to the user.
export const DISCLAIMER='General nutrition guidance only. It does not replace advice from your doctor or dietitian.';
const n=x=>{const v=Number(x);return Number.isFinite(v)&&v>=0?v:null};
const text=m=>[m.name,...(m.ingredients||[]),...(m.allergens||[])].join(' ').toLowerCase();
const hasAny=(m,words)=>{const t=text(m);return words.some(w=>t.includes(w))};
const nut=m=>m.nutrition||{};
export const AR={"diabetes": {"label": "السكر", "limit": ["الرز الأبيض والعيش والمكرونة والكميات الكبيرة من النشويات", "العصائر والمشروبات المحلاة والحلويات والعسل", "الصلصات اللي فيها سكر مضاف"], "avoid": ["المشروبات المحلاة والحلويات كجزء من الوجبة"], "tips": ["خلي الكارب حوالي 45 جم أو أقل في الوجبة كحد مرجعي عام.", "كلي الكارب مع بروتين وخضار وألياف.", "بدّلي جزء من الرز أو المكرونة بسلطة أو خضار."]}, "hypertension": {"label": "الضغط", "limit": ["الصلصات المالحة وصوص الصويا والمخلل", "الجبن واللحوم المصنعة", "ملح السفرة الزيادة"], "avoid": ["اللحوم المصنعة والمدخنة زي السجق والبسطرمة والبيكون"], "tips": ["استخدمي ليمون وثوم وأعشاب وتوابل بدل الملح.", "اختاري خضار وفاكهة وفول وبروتين مشوي.", "حاولي تفضلي تحت حوالي 600 ملجم صوديوم في الوجبة."]}, "high_cholesterol": {"label": "الكوليسترول", "limit": ["اللحمة الدهنية والزبدة والقشطة", "المقليات", "الجبن كامل الدسم"], "avoid": ["الدهون المتحولة والأكل المقلي بالغمر"], "tips": ["اختاري سمك أو فراخ مشوية وفول وعدس.", "استخدمي زيت الزيتون بكمية صغيرة بدل الزبدة.", "زودي شوفان وخضار وفاكهة للألياف."]}, "food_allergies": {"label": "حساسية الأكل", "limit": ["الأكل اللي مكوناته أو صلصاته مش واضحة"], "avoid": ["أي أكل فيه مسببات الحساسية اللي اتسجلت في بروفايلك"], "tips": ["اكتبي كل مسبب حساسية في بروفايلك عشان الوجبات غير الآمنة تتخفي.", "اتأكدي دايماً من المكونات مع المطعم. ممكن يحصل تلامس بين الأكلات."]}};
export const CONDITIONS={
 diabetes:{label:'Diabetes',
  limit:['White rice, white bread, pasta and large starch portions','Sweet drinks, juices, desserts and honey','Sauces with added sugar'],
  avoid:['Sugary drinks and sweets as part of a meal'],
  tips:['Keep carbs around 45 g or less per meal as a general guide.','Pair carbs with protein, vegetables and fiber.','Swap part of the rice or pasta for salad or vegetables.'],
  fits:m=>{const c=n(nut(m).carbs),a=n(nut(m).addedSugar);return c!==null&&c<=45&&(a===null||a<=10)},
  score:m=>(n(nut(m).fiber)||0)*2+(n(nut(m).protein)||0)-(n(nut(m).carbs)||0)*.5},
 hypertension:{label:'High blood pressure',
  limit:['Salty sauces, soy sauce and pickles','Cheese and processed meats','Added table salt'],
  avoid:['Cured or processed meats such as sausage, bacon and luncheon meat'],
  tips:['Use lemon, garlic, herbs and spices instead of salt.','Choose fresh vegetables, fruit, beans and grilled protein.','Aim for meals under about 600 mg sodium.'],
  fits:m=>{const s=n(nut(m).sodium);return (s===null||s<=600)&&!hasAny(m,['bacon','sausage','pickle','cured','salami','soy sauce'])},
  score:m=>(n(nut(m).fiber)||0)*2+(n(nut(m).protein)||0)*.5-(n(nut(m).sodium)||0)/100},
 high_cholesterol:{label:'High cholesterol',
  limit:['Fatty red meat, butter and cream','Fried food','Full-fat cheese'],
  avoid:['Trans fats and deep-fried food'],
  tips:['Choose grilled fish or chicken, beans and lentils.','Use olive oil in small amounts instead of butter.','Add oats, vegetables and fruit for fiber.'],
  fits:m=>{const s=n(nut(m).saturatedFat);return (s===null||s<=5)&&!hasAny(m,['bacon','fried','butter','cream','sausage'])},
  score:m=>(n(nut(m).fiber)||0)*2+(n(nut(m).protein)||0)*.5-(n(nut(m).saturatedFat)||0)*3},
 food_allergies:{label:'Food allergies',
  limit:['Foods with unclear ingredients or sauces'],
  avoid:['Any food that contains your listed allergens (add them in your profile)'],
  tips:['List each allergen in your profile so unsafe meals are hidden.','Always confirm ingredients with the restaurant. Cross-contact is possible.'],
  fits:()=>true,score:m=>n(nut(m).protein)||0},
};
const CAUTION_AR={sugar:'راجعي الصلصات والمحليات لأن فيها سكر مضاف.',salt:'خففي الملح والصلصات المالحة.',fat:'اختاري المشوي بدل المقلي لو تقدري.',allergen:'اتأكدي من المكونات والحساسية مع المطعم قبل الطلب.'};
// What a pick was really checked against, so a card never looks suitable without a basis.
function pickInfo(key,m,needsAllergenCheck){
 const x=nut(m);let basis='',caution='',ar='';
 if(key==='diabetes'){const c=n(x.carbs);basis=c!==null?`Carbs ${Math.round(c)} g, within a general 45 g meal reference.`:'';if(n(x.addedSugar)===null){caution='Check sauces and sweeteners for added sugar.';ar=CAUTION_AR.sugar}}
 else if(key==='hypertension'){const s=n(x.sodium);basis=s!==null?`Sodium ${Math.round(s)} mg, under about 600 mg.`:'Chosen by its ingredients only. No salty items found.';if(s===null){caution='Go easy on added salt and salty sauces.';ar=CAUTION_AR.salt}}
 else if(key==='high_cholesterol'){const s=n(x.saturatedFat);basis=s!==null?`Saturated fat ${s.toFixed(1)} g, under about 5 g.`:'Chosen by its ingredients only. No fried or fatty items found.';if(s===null){caution='Choose grilled over fried when you can.';ar=CAUTION_AR.fat}}
 if(needsAllergenCheck&&!(m.allergens&&m.allergens.length)){caution=(caution?caution+' ':'')+'Confirm allergens with the restaurant before ordering.';ar=(ar?ar+' ':'')+CAUTION_AR.allergen}
 return {basis,caution,cautionAr:ar};
}
export function conditionGuide(profile,meals,{perCondition=3}={}){
 const blocked=new Set([...(profile?.allergies||[]),...(profile?.avoid||[])].map(x=>String(x).trim().toLowerCase()).filter(Boolean));
 const baseSafe=(meals||[]).filter(m=>m&&m.available!==false&&![...blocked].some(b=>hasAny(m,[b])));
 const restricted=blocked.size>0||(profile?.healthConditions||[]).some(k=>k==='food_allergies');
 const keys=(profile?.healthConditions||[]).filter(k=>CONDITIONS[k]);
 return {disclaimer:DISCLAIMER,conditions:keys.map(key=>{const c=CONDITIONS[key];
  const picks=baseSafe.filter(c.fits).sort((a,b)=>c.score(b)-c.score(a)).slice(0,perCondition);
  const ar=AR[key];
  return {key,label:c.label,labelAr:ar.label,tipsAr:ar.tips,limitAr:ar.limit,avoidAr:ar.avoid,tips:c.tips,limit:c.limit,avoid:c.avoid,
   meals:picks.map(m=>({_id:m._id,name:m.name,image:m.image,price:m.price,calories:n(nut(m).calories),...pickInfo(key,m,restricted)})),
   note:picks.length?'':'No menu meal fits this clearly right now. Try Build a Meal and follow the tips above.',noteAr:picks.length?'':'مفيش وجبة في المنيو مناسبة بوضوح دلوقتي. جربي Build a Meal واتبعي النصايح.'}})};
}
