"""Deterministic hybrid content-based nutrition recommender; no model training or paid APIs."""
from fastapi import FastAPI
from pydantic import BaseModel
from typing import Any
from math import sqrt

app = FastAPI(title='FITNESSO AI - Smart Nutrition Advisor')
DISCLAIMER='FITNESSO AI provides general nutritional suggestions based on your profile and does not replace professional medical advice.'
KNOWN=['calories','protein','carbs','fat','fiber','sodium','addedSugar','saturatedFat']
ALLERGEN_SYNONYMS={'milk':['milk','dairy','cheese','yogurt','whey','butter','cream','لبن','حليب','جبن','جبنة','زبادي','زبدة','قشطة','قشدة'], 'gluten':['wheat','gluten','barley','rye','قمح','جلوتين','شعير','عيش','مكرونة','دقيق'], 'egg':['egg','بيض'], 'peanut':['peanut','فول سوداني','سوداني'], 'soy':['soy'], 'fish':['fish','salmon','tuna','سمك','سلمون','تونة'], 'shellfish':['shrimp','prawn','shellfish','جمبري','جمبرى'], 'sesame':['sesame'], 'tree nuts':['almond','cashew','walnut','pistachio']}
class Payload(BaseModel):
    profile: dict[str,Any] = {}
    remaining: dict[str,Any] = {}
    meals: list[dict[str,Any]] = []
    items: list[dict[str,Any]] = []
    ingredients: list[dict[str,Any]] = []

def num(x):
    try:
        v=float(x)
        return v if v>=0 and v!=float('inf') else None
    except (TypeError,ValueError):return None

def normalized(x):return str(x or '').strip().casefold()

def restrictions(profile):
    conditions=set(profile.get('healthConditions') or [])
    blocked={normalized(a) for a in (profile.get('allergies') or []) if normalized(a)}
    if 'celiac' in conditions:blocked.add('gluten')
    return blocked

def allergen_safety(obj,profile):
    blocked=restrictions(profile)
    tags=obj.get('allergens')
    if not blocked:return True,[]
    if not isinstance(tags,list) or not tags:return False,['Please confirm this item’s allergens with the restaurant before ordering.']
    label={normalized(a) for a in tags}
    ingredients=' '.join(normalized(x) for x in (obj.get('ingredients') or []) if isinstance(x,str))
    for allergen in blocked:
        synonyms=ALLERGEN_SYNONYMS.get(allergen) or next((v for v in ALLERGEN_SYNONYMS.values() if allergen in v),[allergen])
        if any(word in l for l in label for word in synonyms) or any(word in ingredients for word in synonyms):return False,[f'Contains or may contain: {allergen}.']
    return True,[]

def cosine(a,b):
    dot=sum(x*y for x,y in zip(a,b)); da=sqrt(sum(x*x for x in a)); db=sqrt(sum(x*x for x in b))
    return dot/(da*db) if da and db else 0

def meal_quality(nut,profile,remaining):
    notes=[]; cautions=[]
    conditions=set(profile.get('healthConditions') or [])
    target=num(remaining.get('calories')) or num(profile.get('calorieTarget')) or 2000
    calorie=num(nut.get('calories')); protein=num(nut.get('protein')); carbs=num(nut.get('carbs')); fat=num(nut.get('fat'))
    if None in (calorie,protein,carbs,fat):return None,[],[]
    # Normalize in daily requirement units rather than comparing raw calories to grams.
    reference=[max(target/3,1),max((num(profile.get('proteinTarget')) or 90)/3,1),max((num(profile.get('carbsTarget')) or 225)/3,1),max((num(profile.get('fatTarget')) or 65)/3,1)]
    features=[calorie/reference[0],protein/reference[1],carbs/reference[2],fat/reference[3]]
    preference=[1,1.2 if profile.get('goal')=='gain' else 1,1,0.8 if profile.get('goal')=='lose' else 1]
    score=round(100*max(0,min(1,cosine(features,preference))),1)
    if calorie>target:score-=30;cautions.append('This portion exceeds your remaining calorie target.')
    if 'diabetes' in conditions:
        sugar=num(nut.get('addedSugar'))
        if sugar is not None and sugar>10:score-=15;cautions.append('Consider reducing added sugars.')
        elif sugar is None:cautions.append('Check sauces and sweeteners for added sugar.')
        if carbs>carbohydrate_guideline(profile,remaining):score-=12;notes.append('Consider a smaller carbohydrate portion and more vegetables or fiber.')
    if conditions & {'hypertension','heart_disease','kidney_disease'}:
        sodium=num(nut.get('sodium'))
        if sodium is not None and sodium>600:score-=18;cautions.append('Consider a lower-sodium option or less added salt.')
        elif sodium is None:cautions.append('Go easy on added salt and salty sauces.')
    if conditions & {'high_cholesterol','heart_disease','fatty_liver'}:
        saturated=num(nut.get('saturatedFat'))
        if saturated is not None and saturated>5:score-=12;notes.append('A leaner protein or unsaturated-fat option may help.')
        elif saturated is None:cautions.append('Choose grilled over fried when you can.')
    if profile.get('goal')=='lose':
        if calorie>target/2:score-=8;notes.append('Consider a portion that leaves room for other meals.')
    fiber=num(nut.get('fiber'))
    if fiber is not None and fiber>=5:score+=4;notes.append('This meal provides fiber.')
    if protein>20:notes.append('Provides protein to support your nutritional goals.')
    if not notes:notes=['Ranked using your reported calorie and macronutrient needs.']
    return round(max(0,min(100,score)),1),notes,cautions

@app.get('/health')
def health():return {'status':'ok'}

@app.post('/recommend')
def recommend(p:Payload):
    results=[];unknown=0
    for meal in p.meals:
        safe,warnings=allergen_safety(meal,p.profile)
        if not safe:unknown+=1;continue
        score,notes,cautions=meal_quality(meal.get('nutrition') or {},p.profile,p.remaining)
        if score is None:continue
        results.append({'mealId':str(meal.get('_id','')),'score':score,'reason':' '.join(notes[:2]),'warnings':cautions})
    results.sort(key=lambda m:-m['score'])
    return {'recommendations':results[:12],'excludedForAllergyOrUnknown':unknown,'disclaimer':DISCLAIMER,'allergyNotice':'Allergen labels may not list every ingredient. Cross-contact cannot be ruled out.'}

def carbohydrate_guideline(profile, remaining):
    """General meal-level portion guide, not a patient-specific medical prescription."""
    available = num(remaining.get('carbs'))
    if available is None:
        available = num(profile.get('carbsTarget'))
    # Default practical meal-planning reference; not an individual glucose prediction.
    return min(45.0, max(15.0, available / 3)) if available is not None else 45.0


CONDITION_LABELS={'diabetes':'Diabetes','hypertension':'High blood pressure','high_cholesterol':'High cholesterol','heart_disease':'Heart health','kidney_disease':'Kidney health','gout':'Gout','celiac':'Celiac / gluten','food_allergies':'Food allergies','ibs':'IBS / sensitive digestion','anemia':'Anemia','thyroid':'Thyroid','fatty_liver':'Fatty liver','pregnancy':'Pregnancy'}
KEYWORDS={
 'purine':['liver','sardine','anchovy','mackerel','organ','beer','red meat','lamb','mussel','shrimp'],
 'potassium':['banana','potato','tomato','spinach','orange','avocado','bean','lentil','dried'],
 'fodmap':['onion','garlic','bean','lentil','chickpea','apple','milk','cabbage','mushroom'],
 'gluten':['wheat','bread','pasta','barley','rye','couscous','semolina','flour','bulgur'],
 'iron':['beef','liver','lentil','spinach','chickpea','bean','egg','sardine','molasses'],
 'vitc':['lemon','orange','tomato','pepper','strawberry','guava','kiwi','broccoli'],
 'goitrogen':['soy','tofu'],
 'pregnancy_avoid':['raw','liver','undercooked','sushi'],
}
def has_kw(name,key):
    n=normalized(name);return any(w in n for w in KEYWORDS[key])

def ingredient_review(ing,grams,conditions,profile,total_carbs,carb_guide):
    """Returns (portion reasons, notes). Missing data is skipped silently, never reported."""
    factor=grams/100;name=ing.get('name','Ingredient');reasons=[];notes=[]
    carbs=num(ing.get('carbsPer100g'));carbs=None if carbs is None else carbs*factor
    added=num(ing.get('addedSugarPer100g'));sodium=num(ing.get('sodiumPer100g'));sat=num(ing.get('saturatedFatPer100g'));prot=num(ing.get('proteinPer100g'))
    if 'diabetes' in conditions:
        if carbs is not None and (carbs>30 or (total_carbs>carb_guide and carbs>=max(15,.30*total_carbs))):reasons.append(f'{carbs:.1f} g carbohydrate in this portion')
        if added is not None and added*factor>5:reasons.append('added sugar')
    elif 'fatty_liver' in conditions and added is not None and added*factor>5:reasons.append('added sugar')
    if conditions & {'hypertension','heart_disease','kidney_disease'} and sodium is not None and sodium*factor>400:reasons.append('high reported sodium')
    if conditions & {'high_cholesterol','heart_disease','fatty_liver'} and sat is not None and sat*factor>4:reasons.append('high reported saturated fat')
    if (profile.get('goal')=='lose') and grams>250:reasons.append('large portion for your weight-management goal')
    if 'kidney_disease' in conditions:
        if prot is not None and prot*factor>30:reasons.append('large protein amount for kidney-friendly eating')
        if has_kw(name,'potassium'):notes.append(f'{name} is usually high in potassium or phosphorus; many people with kidney conditions limit it. Ask your doctor or dietitian for your own limits.')
    if 'gout' in conditions and has_kw(name,'purine'):reasons.append('usually high in purines, which can matter with gout')
    if 'ibs' in conditions and has_kw(name,'fodmap'):reasons.append('a common trigger food for sensitive digestion')
    if 'pregnancy' in conditions and has_kw(name,'pregnancy_avoid'):notes.append(f'{name}: raw, undercooked or liver-based foods are usually avoided in pregnancy. Choose well-cooked options.')
    if 'thyroid' in conditions and has_kw(name,'goitrogen'):notes.append(f'{name}: soy products can matter for thyroid care. Keep your portions steady and ask your doctor.')
    if conditions & {'celiac'} and has_kw(name,'gluten'):notes.append(f'{name} may contain gluten. Choose a gluten-free alternative such as rice or potatoes, and check the label.')
    return reasons,notes


TIPS_AR={
 'Total carbs are about':'الكارب في الوجبة حوالي {0} جم وده أعلى من الحد المرجعي {1} جم للوجبة. قللي الرز أو المكرونة أو العيش وزودي خضار زي الخيار والسلطة والبروكلي.',
 'Add fiber (vegetables, beans or whole grains) and a protein':'زودي ألياف (خضار أو فول أو حبوب كاملة) ومصدر بروتين عشان الوجبة تتهضم أبطأ.',
 'Sodium looks high':'الصوديوم عالي. بلاش ملح زيادة وصلصات مالحة، واستخدمي ليمون وثوم وأعشاب للطعم.',
 'Keep salt low':'خليكي قليلة الملح. استخدمي ليمون وأعشاب وتوابل بدل الملح.',
 'Saturated fat looks high':'الدهون المشبعة عالية. بدّلي اللحمة الدهنية أو الزبدة بفراخ مشوية أو سمك، واستخدمي زيت الزيتون بكمية صغيرة.',
 'Add oats, beans, lentils':'زودي شوفان أو فول أو عدس أو خضار لأن الألياف بتساعد الكوليسترول.',
 'Cut sweet sauces':'قللي الصلصات الحلوة والإضافات السكرية، واختاري فاكهة كاملة أو خضار.',
 'This meal is a big share':'الوجبة دي بتاخد جزء كبير من سعراتك اليومية. قللي أتقل مكون وزودي خضار عشان تشبعي.',
 'Add a lean protein':'زودي بروتين خفيف (صدور فراخ أو بيض أو زبادي) عشان تشبعي.',
 'For building muscle':'لبناء العضلات زودي مصدر بروتين زي فراخ أو بيض أو تونة أو عدس.',
 'Add an iron-rich food':'زودي أكل غني بالحديد زي اللحمة أو العدس أو السبانخ أو البيض.',
 'Add a vitamin C source':'زودي مصدر فيتامين سي (ليمون أو طماطم أو فلفل) جنب الحديد عشان يتمتص أحسن، وبلاش شاي أو قهوة مع الوجبة.',
 'Eat consistently':'كلي بانتظام وفيه بروتين وخضار. لو بتاخدي دوا الغدة اسألي الدكتور عن ميعاده مع الأكل.',
 'Eat slowly':'كلي ببطء وبكميات معتدلة. لو أكلة بتضايقك شيليها وشوفي الفرق.',
 'Drink plenty of water':'اشربي مية كتير واختاري بروتين قليل البيورين زي البيض أو الزبادي أو الفراخ بكمية معتدلة.',
 'Ask your doctor or dietitian about your protein':'اسألي دكتورك أو أخصائي التغذية عن حدود البروتين والبوتاسيوم والسوائل ليكي وظبطي الكميات عليها.',
 'Make sure everything is well cooked':'تأكدي إن كل حاجة مطبوخة كويس ومغسولة، واسألي دكتورك عن احتياجك من الحديد والفولات والكالسيوم.',
 'Choose lactose-free':'اختاري لبن أو زبادي من غير لاكتوز أو بدائل نباتية لو اللبن بيتعبك.',
 'Add vegetables or a whole grain':'زودي خضار أو حبوب كاملة عشان الألياف.',
 'This meal looks balanced':'الوجبة دي متوازنة لبروفايلك. حافظي على الكميات واشربي مية.',
}
def tip_ar(t):
    import re
    for k,v in TIPS_AR.items():
        if t.startswith(k):
            nums=re.findall(r'\d+',t)
            return v.format(*nums) if '{0}' in v else v
    return ''

def meal_tips(data,conditions,profile,remaining,s,carb_guide):
    """Practical swaps and additions. General guidance only."""
    tips=[];names=[i.get('name','') for i,_ in data]
    def add(t):
        if t not in tips:tips.append(t)
    if 'diabetes' in conditions:
        if s['carbs']>carb_guide:add(f"Total carbs are about {s['carbs']:.0f} g, above a general {carb_guide:.0f} g meal reference. Reduce the rice, pasta or bread portion and add non-starchy vegetables like cucumber, salad or broccoli.")
        if s['fiber']<5:add('Add fiber (vegetables, beans or whole grains) and a protein source to slow down how fast the meal is absorbed.')
    if conditions & {'hypertension','heart_disease','kidney_disease'}:
        if s['sodium']>600:add('Sodium looks high. Skip extra salt and salty sauces, and add herbs, lemon or garlic for flavor.')
        elif s['sodium']==0:add('Keep salt low. Use lemon, herbs or spices instead of salt.')
    if conditions & {'high_cholesterol','heart_disease','fatty_liver'}:
        if s['saturatedFat']>5:add('Saturated fat looks high. Swap fatty meat or butter for grilled chicken or fish, and use olive oil in small amounts.')
        if s['fiber']<5:add('Add oats, beans, lentils or vegetables for fiber, which supports healthy cholesterol.')
    if 'fatty_liver' in conditions and s['addedSugar']>5:add('Cut sweet sauces and sugary add-ons. Choose whole fruit or vegetables instead.')
    if profile.get('goal')=='lose':
        limit=num(remaining.get('calories')) or num(profile.get('calorieTarget'))
        if limit and s['calories']>limit/2:add('This meal is a big share of your daily calories. Reduce the heaviest ingredient and add vegetables to stay full.')
        if s['protein']<15:add('Add a lean protein (chicken breast, eggs, yogurt) to keep you full.')
    if profile.get('goal')=='gain' and s['protein']<25:add('For building muscle, add a protein source such as chicken, eggs, tuna or lentils.')
    if 'anemia' in conditions:
        if not any(has_kw(n,'iron') for n in names):add('Add an iron-rich food such as beef, lentils, spinach or eggs.')
        if not any(has_kw(n,'vitc') for n in names):add('Add a vitamin C source (lemon, tomato, peppers) next to iron foods to help absorption. Avoid tea or coffee with the meal.')
    if 'thyroid' in conditions:add('Eat consistently and include protein and vegetables. If you take thyroid medicine, ask your doctor about timing around meals.')
    if 'ibs' in conditions and not any(has_kw(n,'fodmap') for n in names):add('Eat slowly in moderate portions. If a food bothers you, try removing it and see how you feel.')
    if 'gout' in conditions:add('Drink plenty of water and choose lower-purine proteins such as eggs, yogurt or chicken in moderate portions.')
    if 'kidney_disease' in conditions:add('Ask your doctor or dietitian about your protein, potassium and fluid limits, then adjust portions to match.')
    if 'pregnancy' in conditions:add('Make sure everything is well cooked and washed, and ask your doctor about your needs for iron, folate and calcium.')
    if not conditions and s['fiber']<5 and data:add('Add vegetables or a whole grain to bring more fiber into this meal.')
    if not tips and data:add('This meal looks balanced for your profile. Keep portions steady and drink water.')
    return tips[:6]

def meal_indicator(data, profile, remaining, conflicts, notes, unchecked=()):
    """Advisory triage. Not a diagnosis. Missing nutrition values are never shown to the user."""
    if not data:
        return {'level':'unknown','label':'Add ingredients','reason':'Choose ingredients to analyze their nutrition.'}
    if conflicts:
        return {'level':'caution','label':'Review this meal','reason':'. '.join(conflicts[:3])+'. See the suggestions below.'}
    if unchecked:
        # Never claim a match for a condition we could not check: say what was checked and give plain advice.
        return {'level':'neutral','label':'No conflicts in what we checked','reason':'No conflicts found in the values we checked (carbs and calories). '+' '.join(unchecked)+' This is general guidance, not medical advice.'}
    return {'level':'match','label':'Matches available guidelines','reason':'No conflicts were found for your profile. This is general guidance, not medical advice.'}

@app.post('/analyze')
def analyze(p: Payload):
    catalog = {str(x.get('_id')): x for x in p.ingredients if x.get('available', True)}
    data=[];warnings=[];suggestions=[]
    conditions = set(p.profile.get('healthConditions') or [])
    for item in p.items:
        ingredient = catalog.get(str(item.get('ingredientId')))
        grams = num(item.get('grams'))
        if ingredient is not None and grams is not None and 0 < grams <= 3000:
            data.append((ingredient, grams))
    carb_guide = carbohydrate_guideline(p.profile, p.remaining)
    carb_items = []
    for ingredient, grams in data:
        c=num(ingredient.get('carbsPer100g'))
        if c is not None:
            carb_items.append({'ingredientId':str(ingredient['_id']), 'name':ingredient.get('name', 'Ingredient'), 'grams':grams, 'carbs':round(c*grams/100,2)})
    carb_items.sort(key=lambda x:-x['carbs'])
    total_carbs = sum(x['carbs'] for x in carb_items)
    conflicts=[];notes=[]
    if 'diabetes' in conditions and total_carbs > carb_guide:
        w=f'This meal contains about {total_carbs:.1f} g carbohydrate, above a general {carb_guide:.0f} g meal-planning reference. Individual targets may differ.'
        warnings.append(w);conflicts.append('Carbohydrate portion exceeds a general meal-planning reference')
    for ingredient, grams in data:
        safe, reasons = allergen_safety(ingredient, p.profile)
        if not safe:
            nm=ingredient.get('name','Ingredient')
            if not any('confirm' in r.lower() for r in reasons):
                warnings.extend([f"{nm}: {r}" for r in reasons])
                conflicts.append(f"{nm}: reported allergen or intolerance conflict")
            else:
                # Safety first, but phrased as an action, not as a data gap.
                warnings.append(f"{nm}: confirm its allergens with the restaurant before ordering.")
                conflicts.append(f"{nm}: please confirm allergens with the restaurant")
            continue
        why,nts=ingredient_review(ingredient,grams,conditions,p.profile,total_carbs,carb_guide)
        warnings.extend(nts)
        if why:
            newgrams=max(25,round(grams*.75))
            if newgrams<grams:suggestions.append({'ingredientId':str(ingredient['_id']),'grams':newgrams,'reason':'Consider reducing this portion: '+', '.join(why)+'.'})
    # Totals: None when a value is unknown (kept for the API); rules use known values only.
    totals={'calories':0,'protein':0,'carbs':0,'fat':0,'price':0}
    extended={'sugar':0,'addedSugar':0,'sodium':0,'fiber':0,'saturatedFat':0}
    missing=set()
    maps={'sugar':'sugarPer100g','addedSugar':'addedSugarPer100g','sodium':'sodiumPer100g','fiber':'fiberPer100g','saturatedFat':'saturatedFatPer100g'}
    for ing,g in data:
        for key,field in [('calories','caloriesPer100g'),('protein','proteinPer100g'),('carbs','carbsPer100g'),('fat','fatPer100g')]:
            val=num(ing.get(field))
            if val is None:missing.add(key)
            else:totals[key]+=val*g/100
        price=num(ing.get('pricePerGram'))
        if price is None:missing.add('price')
        else:totals['price']+=price*g
        for key,field in maps.items():
            val=num(ing.get(field))
            if val is None:missing.add(key)
            else:extended[key]+=val*g/100
    totals.update(extended)
    known=dict(totals)
    outtotals={k:(None if k in missing else round(v,2)) for k,v in totals.items()}
    s={k:float(v) for k,v in known.items()}
    # Sodium over the reference also counts as a conflict for the indicator.
    if conditions & {'hypertension','heart_disease','kidney_disease'} and s['sodium']>600:conflicts.append('Reported sodium is above a general per-meal comparison level')
    if conditions & {'high_cholesterol','heart_disease','fatty_liver'} and s['saturatedFat']>5:conflicts.append('Reported saturated fat is above a general per-meal comparison level')
    if conditions & {'diabetes','fatty_liver'} and s['addedSugar']>10:conflicts.append('Reported added sugar is high for this portion')
    if suggestions and not conflicts:conflicts.append('Some portions look large for your profile')
    tips=meal_tips(data,conditions,p.profile,p.remaining,s,carb_guide)
    tips_ar=[tip_ar(t) for t in tips]
    unchecked=[]
    def lacks(field):return any(num(i.get(field)) is None for i,_ in data)
    if 'diabetes' in conditions and lacks('addedSugarPer100g'):unchecked.append('Check sauces and sweeteners for added sugar.')
    if conditions & {'hypertension','heart_disease','kidney_disease'} and lacks('sodiumPer100g'):unchecked.append('Go easy on added salt and salty sauces.')
    if conditions & {'high_cholesterol','heart_disease','fatty_liver'} and lacks('saturatedFatPer100g'):unchecked.append('Choose grilled over fried when you can.')
    warnings.extend(x for x in unchecked if x not in warnings)
    indicator=meal_indicator(data,p.profile,p.remaining,list(dict.fromkeys(conflicts)),notes,unchecked)
    if restrictions(p.profile):warnings.append('Cross-contact cannot be ruled out. Confirm ingredients with the restaurant before ordering.')
    active=[CONDITION_LABELS[c] for c in p.profile.get('healthConditions') or [] if c in CONDITION_LABELS]
    insight='Suggestions based on your profile'+(f" ({', '.join(active)})" if active else '')+'. Your meal stays unchanged until you apply them.'
    return {'indicator':indicator,'insight':insight,'suggestions':suggestions,'tips':tips,'tipsAr':tips_ar,'warnings':list(dict.fromkeys(warnings)),
            'carbContributors':carb_items[:5] if 'diabetes' in conditions else [],
            'carbGuide':carb_guide if 'diabetes' in conditions else None,
            'totals':outtotals,'disclaimer':DISCLAIMER}
