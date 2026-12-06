from main import Payload, recommend, analyze

def test_excludes_allergen():
    p=Payload(profile={'allergies':['milk'],'calorieTarget':2100},meals=[{'_id':'m1','allergens':['milk'],'nutrition':{'calories':200,'protein':20,'carbs':20,'fat':5}}, {'_id':'m2','allergens':['none'],'nutrition':{'calories':300,'protein':25,'carbs':30,'fat':10}}])
    r=recommend(p)
    assert [x['mealId'] for x in r['recommendations']]==['m2']

def test_unknown_allergens_excluded():
    p=Payload(profile={'allergies':['egg'],'calorieTarget':2000},meals=[{'_id':'m1','nutrition':{'calories':200,'protein':20,'carbs':20,'fat':5}}])
    assert not recommend(p)['recommendations']

def test_high_sugar_suggests_adjustment():
    p=Payload(profile={'healthConditions':['diabetes']},items=[{'ingredientId':'a','grams':150}],ingredients=[{'_id':'a','name':'Honey','available':True,'addedSugarPer100g':60,'caloriesPer100g':300,'proteinPer100g':0,'carbsPer100g':75,'fatPer100g':0,'pricePerGram':0.5}])
    r=analyze(p)
    assert r['suggestions'][0]['grams']<150
    assert r['totals']['price']==75

def test_missing_nutrients_not_zero():
    p=Payload(items=[{'ingredientId':'a','grams':100}],ingredients=[{'_id':'a','name':'Rice','available':True,'caloriesPer100g':130,'proteinPer100g':2,'carbsPer100g':28,'fatPer100g':0.3,'pricePerGram':0.1}])
    assert analyze(p)['totals']['sodium'] is None

def test_multiple_conditions_alerts():
    p=Payload(profile={'healthConditions':['diabetes','hypertension']},items=[{'ingredientId':'a','grams':200}],ingredients=[{'_id':'a','name':'Sauce','available':True,'caloriesPer100g':150,'proteinPer100g':1,'carbsPer100g':25,'fatPer100g':4,'addedSugarPer100g':20,'sodiumPer100g':1000,'pricePerGram':.1}])
    assert len(analyze(p)['suggestions'])==1
    assert 'sodium' in analyze(p)['suggestions'][0]['reason']


def test_banana_diabetes_carbs_and_portion():
    p=Payload(profile={'healthConditions':['diabetes'],'carbsTarget':180},items=[{'ingredientId':'banana','grams':200}],ingredients=[{'_id':'banana','name':'Banana','carbsPer100g':22.8,'caloriesPer100g':89,'proteinPer100g':1.1,'fatPer100g':0.3,'pricePerGram':0.12}])
    r=analyze(p)
    assert r['totals']['carbs']==45.6
    assert r['suggestions'][0]['grams']==150
    assert r['carbContributors'][0]['name']=='Banana'

def test_salmon_no_diabetes_portion_reduction():
    p=Payload(profile={'healthConditions':['diabetes']},items=[{'ingredientId':'salmon','grams':100}],ingredients=[{'_id':'salmon','name':'Salmon','carbsPer100g':0,'caloriesPer100g':206,'proteinPer100g':22,'fatPer100g':12,'pricePerGram':0.65}])
    assert analyze(p)['suggestions']==[]

def test_multi_condition_suggests_one_change():
    p=Payload(profile={'healthConditions':['diabetes','hypertension','high_cholesterol']},items=[{'ingredientId':'a','grams':200}],ingredients=[{'_id':'a','name':'Sauce','caloriesPer100g':150,'proteinPer100g':1,'carbsPer100g':30,'fatPer100g':6,'sodiumPer100g':850,'saturatedFatPer100g':3,'pricePerGram':.2}])
    r=analyze(p)
    assert len(r['suggestions'])==1
    assert 'carbohydrate' in r['suggestions'][0]['reason']
    assert 'sodium' in r['suggestions'][0]['reason']
    assert 'saturated fat' in r['suggestions'][0]['reason']


def test_indicator_green_when_relevant_data_complete():
    p=Payload(profile={'healthConditions':['diabetes']},items=[{'ingredientId':'a','grams':100}],ingredients=[{'_id':'a','name':'Vegetables','carbsPer100g':5,'addedSugarPer100g':0,'caloriesPer100g':30,'proteinPer100g':1,'fatPer100g':0,'pricePerGram':0.1}])
    assert analyze(p)['indicator']['level']=='match'

def test_indicator_red_for_large_carb_portion():
    p=Payload(profile={'healthConditions':['diabetes']},items=[{'ingredientId':'a','grams':300}],ingredients=[{'_id':'a','name':'Rice','carbsPer100g':30,'addedSugarPer100g':0,'caloriesPer100g':130,'proteinPer100g':2,'fatPer100g':1,'pricePerGram':0.1}])
    assert analyze(p)['indicator']['level']=='caution'

def test_missing_sugar_data_not_shown_and_not_amber():
    p=Payload(profile={'healthConditions':['diabetes']},items=[{'ingredientId':'a','grams':100}],ingredients=[{'_id':'a','name':'Salmon','carbsPer100g':0,'caloriesPer100g':206,'proteinPer100g':22,'fatPer100g':12,'pricePerGram':0.6}])
    r=analyze(p)
    assert r['indicator']['level']=='neutral'   # never a "match" badge when the sugar check was not possible
    assert 'added sugar' in r['indicator']['reason'].lower()
    assert 'uncertainties' not in r['indicator']
    assert 'missing' not in str(r).lower()

def test_indicator_red_for_documented_allergen():
    p=Payload(profile={'allergies':['fish']},items=[{'ingredientId':'a','grams':100}],ingredients=[{'_id':'a','name':'Salmon','allergens':['fish'],'caloriesPer100g':206,'proteinPer100g':22,'carbsPer100g':0,'fatPer100g':12,'pricePerGram':0.6}])
    assert analyze(p)['indicator']['level']=='caution'

def test_indicator_unknown_when_allergen_data_missing():
    p=Payload(profile={'allergies':['fish']},items=[{'ingredientId':'a','grams':100}],ingredients=[{'_id':'a','name':'Salmon','caloriesPer100g':206,'proteinPer100g':22,'carbsPer100g':0,'fatPer100g':12,'pricePerGram':0.6}])
    r=analyze(p)
    assert r['indicator']['level']=='caution'
    assert 'missing' not in str(r).lower()


def mk(conds,items,ings,**prof):
    return analyze(Payload(profile={'healthConditions':conds,**prof},items=items,ingredients=ings))

RICE={'_id':'r','name':'Brown rice (cooked)','carbsPer100g':25.6,'caloriesPer100g':123,'proteinPer100g':2.7,'fatPer100g':1,'pricePerGram':.1}
CH={'_id':'c','name':'Chicken breast','carbsPer100g':0,'caloriesPer100g':165,'proteinPer100g':31,'fatPer100g':3.6,'pricePerGram':.4}

def test_user_case_gives_real_suggestion_and_tips_no_missing_text():
    r=mk(['diabetes'],[{'ingredientId':'r','grams':250},{'ingredientId':'c','grams':100}],[RICE,CH])
    assert r['suggestions'] and r['suggestions'][0]['grams']<250
    assert r['tips']
    assert 'missing' not in str(r).lower() and 'incomplete' not in str(r).lower()

def test_every_condition_returns_tips_without_crash():
    for c in ['diabetes','hypertension','high_cholesterol','food_allergies','kidney_disease','gout','anemia','thyroid','fatty_liver','ibs','pregnancy','heart_disease','celiac']:
        r=mk([c],[{'ingredientId':'r','grams':100}],[RICE])
        assert r['tips'] and r['disclaimer'], c
        assert 'missing' not in str(r).lower(), c

def test_anemia_suggests_iron_and_gout_flags_purines():
    assert any('iron' in t.lower() for t in mk(['anemia'],[{'ingredientId':'r','grams':100}],[RICE])['tips'])
    sard={'_id':'s','name':'Sardines','caloriesPer100g':200,'proteinPer100g':25,'carbsPer100g':0,'fatPer100g':11,'pricePerGram':.3}
    assert mk(['gout'],[{'ingredientId':'s','grams':100}],[sard])['suggestions']

def test_no_profile_conditions_still_gives_general_tip():
    r=mk([],[{'ingredientId':'r','grams':100}],[RICE])
    assert r['tips'] and r['indicator']['level']=='match'


def test_arabic_tips_parallel_to_english():
    r=mk(['diabetes'],[{'ingredientId':'r','grams':250}],[RICE])
    assert len(r['tipsAr'])==len(r['tips']) and all(r['tipsAr'])
    assert any('جم' in x for x in r['tipsAr'])

def test_every_tip_has_arabic_for_all_conditions():
    for c in ['diabetes','hypertension','high_cholesterol','anemia','thyroid','ibs','gout','kidney_disease','pregnancy','fatty_liver']:
        r=mk([c],[{'ingredientId':'r','grams':300}],[RICE])
        assert all(r['tipsAr']),c

def test_arabic_allergy_name_matches():
    ing={'_id':'k','name':'Yogurt','allergens':['milk'],'caloriesPer100g':60,'proteinPer100g':4,'carbsPer100g':5,'fatPer100g':3,'pricePerGram':.1}
    r=mk([],[{'ingredientId':'k','grams':100}],[ing],allergies=['لبن'])
    assert r['indicator']['level']=='caution'


def test_recommend_has_no_missing_or_unavailable_wording():
    from main import recommend, Payload
    meals=[{'_id':'a','name':'Bowl','nutrition':{'calories':400,'protein':30,'carbs':40,'fat':10},'allergens':[]},
           {'_id':'b','name':'Salad','nutrition':{'calories':300,'protein':20,'carbs':30,'fat':8}}]
    r=recommend(Payload(profile={'healthConditions':['diabetes','hypertension','high_cholesterol'],'allergies':['milk'],'calorieTarget':2000},remaining={'calories':900},meals=meals))
    text=str(r).lower()
    for bad in ('missing','unavailable','incomplete','cannot be verified'):
        assert bad not in text, bad


def test_diabetes_meal_without_sugar_data_gets_neutral_advice_not_a_clean_card():
    meals=[{'_id':'a','name':'Bowl','nutrition':{'calories':400,'protein':30,'carbs':30,'fat':10},'allergens':[]}]
    r=recommend(Payload(profile={'healthConditions':['diabetes'],'calorieTarget':2000},remaining={'calories':900},meals=meals))
    card=r['recommendations'][0]
    assert 'Check sauces and sweeteners for added sugar.' in card['warnings']
    text=str(r).lower()
    assert 'suitable' not in text and 'safe for' not in text and 'missing' not in text

def test_sugar_known_diabetes_card_has_no_extra_advice():
    meals=[{'_id':'a','name':'Bowl','nutrition':{'calories':400,'protein':30,'carbs':30,'fat':10,'addedSugar':2},'allergens':[]}]
    r=recommend(Payload(profile={'healthConditions':['diabetes'],'calorieTarget':2000},remaining={'calories':900},meals=meals))
    assert 'Check sauces and sweeteners for added sugar.' not in r['recommendations'][0]['warnings']

def test_allergen_caution_stays_visible_for_unlabelled_ingredient():
    p=Payload(profile={'allergies':['fish'],'healthConditions':['diabetes']},items=[{'ingredientId':'a','grams':100}],ingredients=[{'_id':'a','name':'Salmon','caloriesPer100g':206,'proteinPer100g':22,'carbsPer100g':0,'fatPer100g':12,'pricePerGram':0.6}])
    r=analyze(p)
    assert r['indicator']['level']=='caution'
    assert any('confirm' in w.lower() and 'allergen' in w.lower() for w in r['warnings'])
