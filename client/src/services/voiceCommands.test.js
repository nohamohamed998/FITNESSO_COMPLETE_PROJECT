import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceCommand, parseVoiceCommands, normalizeVoiceText } from './voiceCommands.js';

const catalog = [
  { _id: 'chicken-id', name: 'Chicken breast (cooked)', gramsPerPiece: 100 },
  { _id: 'rice-id', name: 'Brown rice (cooked)', gramsPerPiece: 100 },
  { _id: 'tomato-id', name: 'Tomato', gramsPerPiece: 120 },
  { _id: 'banana-id', name: 'Banana', gramsPerPiece: 120 },
];

test('normalizes Arabic numerals and common Egyptian Arabic number words', () => {
  assert.equal(normalizeVoiceText('ضيف ٢٠٠ جرام فراخ'), 'ضيف 200 جرام فراخ');
  assert.equal(normalizeVoiceText('ضيف ميتين جرام فراخ'), 'ضيف 200 جرام فراخ');
});

test('parses an Arabic ingredient command against the real catalog', () => {
  const result = parseVoiceCommand('ضيف ٢٠٠ جرام فراخ', catalog);
  assert.equal(result.type, 'ingredient');
  assert.equal(result.action, 'add');
  assert.equal(result.ingredientId, 'chicken-id');
  assert.equal(result.grams, 200);
});

test('parses an English ingredient command', () => {
  const result = parseVoiceCommand('Add 100 grams of rice', catalog);
  assert.equal(result.ingredientId, 'rice-id');
  assert.equal(result.grams, 100);
});

test('parses remove and change commands', () => {
  assert.equal(parseVoiceCommand('شيل الطماطم من الوجبة', catalog).action, 'remove');
  const change = parseVoiceCommand('Change chicken quantity to 150 grams', catalog);
  assert.equal(change.action, 'change');
  assert.equal(change.grams, 150);
});

test('converts piece counts using the ingredient database grams-per-piece value', () => {
  const result = parseVoiceCommand('ضيف 2 حبة موز', catalog);
  assert.equal(result.ingredientId, 'banana-id');
  assert.equal(result.grams, 240);
});

test('asks for clarification when the quantity unit is missing', () => {
  assert.equal(parseVoiceCommand('Add 200 chicken', catalog).type, 'clarify');
});

test('recognizes navigation and daily calorie intents', () => {
  assert.equal(parseVoiceCommand('Show my cart', catalog).type, 'cart');
  assert.equal(parseVoiceCommand('وريني السعرات اللي أكلتها النهارده', catalog).type, 'daily-calories');
  assert.equal(parseVoiceCommand('Open my fitness profile', catalog).type, 'profile');
});

test('recognizes an Arabic health-aware meal recommendation request', () => {
  assert.equal(parseVoiceCommand('رشحلي وجبة مناسبة لمرضى الضغط', catalog).type, 'recommendations');
});

test('matches a named menu meal from the database for a cart action', () => {
  const meals = [{ _id: 'meal-1', name: 'Grilled Chicken Protein Bowl' }];
  const add = parseVoiceCommand('Add Grilled Chicken Protein Bowl to my cart', catalog, meals);
  assert.equal(add.type, 'menu-meal');
  assert.equal(add.action, 'add');
  assert.equal(add.mealId, 'meal-1');
  const remove = parseVoiceCommand('Remove Grilled Chicken Protein Bowl from my cart', catalog, meals);
  assert.equal(remove.type, 'menu-meal');
  assert.equal(remove.action, 'remove');
});

test('recognizes save meal in Egyptian Arabic and English', () => {
  for (const text of ['احفظ الوجبة', 'اعملها save', 'سيف الوجبة', 'save my meal', 'Save it']) {
    assert.equal(parseVoiceCommand(text, catalog).type, 'save-meal', text);
  }
});

test('recognizes English and Egyptian Arabic commands to log a saved meal', () => {
  const savedMeals = [
    { _id: 'saved-1', name: 'My healthy bowl' },
    { _id: 'saved-2', name: 'Chicken power plate' },
  ];
  const english = parseVoiceCommand('Log My healthy bowl for today', [], [], savedMeals);
  assert.equal(english.type, 'log-saved-meal');
  assert.equal(english.mealId, 'saved-1');
  const arabic = parseVoiceCommand('سجل الوجبة اللي حفظتها النهارده', [], [], [savedMeals[0]]);
  assert.equal(arabic.type, 'log-saved-meal');
  assert.equal(arabic.mealId, 'saved-1');
  const mixed = parseVoiceCommand('سجل My healthy bowl', [], [], savedMeals);
  assert.equal(mixed.type, 'log-saved-meal');
  assert.equal(mixed.mealId, 'saved-1');
});

test('asks which saved meal to log when multiple meals exist and none is named', () => {
  const result = parseVoiceCommand('Log my saved meal for today', [], [], [
    { _id: 'saved-1', name: 'My healthy bowl' },
    { _id: 'saved-2', name: 'Chicken power plate' },
  ]);
  assert.equal(result.type, 'clarify');
  assert.equal(result.candidates.length, 2);
});

test('uses the only saved meal when the user says to log my saved meal', () => {
  const result = parseVoiceCommand('Log my saved meal for today', [], [], [
    { _id: 'saved-only', name: 'My healthy bowl' },
  ]);
  assert.equal(result.type, 'log-saved-meal');
  assert.equal(result.mealId, 'saved-only');
});


test('understands multiple profile changes in one Arabic recording', () => {
  const result = parseVoiceCommands('غير النوع لأنثى. خلي الوزن 70 كيلو. الطول 165. النشاط متوسط. وعدد الوجبات أربعة.');
  assert.equal(result.type, 'profile-update');
  assert.deepEqual(result.changes, { sex: 'female', weight: 70, height: 165, mealsPerDay: 4, activity: 'moderately' });
});

test('understands English profile changes and spoken number words', () => {
  const result = parseVoiceCommands('Set meals per day to four');
  assert.equal(result.type, 'profile-update');
  assert.equal(result.changes.mealsPerDay, 4);
});

test('uses the corrected value after a spoken correction', () => {
  const result = parseVoiceCommands('خلي وزني 80 لا قصدي 75');
  assert.equal(result.type, 'profile-update');
  assert.equal(result.changes.weight, 75);
});

test('recognizes reset and requires confirmation in the assistant workflow', () => {
  assert.equal(parseVoiceCommands('Reset').type, 'reset-today');
  assert.equal(parseVoiceCommands('اعمل ريستارت').type, 'reset-today');
  assert.equal(parseVoiceCommands('أيوه').type, 'confirm');
  assert.equal(parseVoiceCommands('لا').type, 'cancel');
});

test('bundles profile changes and reset from one recording', () => {
  const result = parseVoiceCommands('أنا عندي سكر. خلي نشاطي قليل وعدد الوجبات خمسة. واعمل reset للسعرات.');
  assert.equal(result.type, 'batch');
  assert.equal(result.actions[0].type, 'profile-update');
  assert.equal(result.actions[0].changes.activity, 'light');
  assert.deepEqual(result.actions[0].changes.healthConditionOperation, { action: 'add', values: ['diabetes'] });
  assert.equal(result.actions[0].changes.mealsPerDay, 5);
  assert.equal(result.actions[1].type, 'reset-today');
});

test('supports removing and clearing health conditions', () => {
  const remove = parseVoiceCommands('شيل السكر');
  assert.equal(remove.type, 'profile-update');
  assert.deepEqual(remove.changes.healthConditionOperation, { action: 'remove', values: ['diabetes'] });
  const clear = parseVoiceCommands('معنديش أمراض');
  assert.deepEqual(clear.changes.healthConditions, []);
});

test('supports relative meal-count changes', () => {
  const increase = parseVoiceCommands('زود عدد الوجبات واحدة');
  assert.equal(increase.type, 'profile-update');
  assert.equal(increase.changes.mealsPerDayDelta, 1);
  const decrease = parseVoiceCommands('قلل عدد الوجبات واحدة');
  assert.equal(decrease.changes.mealsPerDayDelta, -1);
});


test('recognizes natural gender, goal, activity and preference changes', () => {
  assert.equal(parseVoiceCommands('change my gender to female').changes.sex, 'female');
  assert.equal(parseVoiceCommands('I want to lose weight').changes.goal, 'lose');
  assert.equal(parseVoiceCommands('I do not exercise').changes.activity, 'sedentary');
  assert.deepEqual(parseVoiceCommands('I prefer vegetarian meals').changes.preferences, ['Vegetarian']);
});

test('recognizes adding an allergen to the health profile', () => {
  const result = parseVoiceCommands('I am allergic to peanuts');
  assert.equal(result.type, 'profile-update');
  assert.deepEqual(result.changes.allergiesOperation, { action: 'add', values: ['peanut'] });
});


test('reset without a target means reset today, but a different target is not misread', () => {
  assert.equal(parseVoiceCommands('Reset').type, 'reset-today');
  assert.equal(parseVoiceCommands('Reset today’s meals').type, 'reset-today');
  assert.notEqual(parseVoiceCommands('Reset my weight').type, 'reset-today');
});

test('understands Egyptian spoken numbers, fractions and Persian digits', () => {
  assert.equal(normalizeVoiceText('ضيف ميتين وخمسين جرام فراخ'), 'ضيف 250 جرام فراخ');
  assert.equal(normalizeVoiceText('خمسة وعشرين'), '25');
  assert.equal(normalizeVoiceText('مية وتلاته وخمسين'), '153');
  assert.equal(normalizeVoiceText('نص كيلو'), '0.5 كيلو');
  assert.equal(normalizeVoiceText('كيلو ونص'), '1.5 كيلو');
  assert.equal(normalizeVoiceText('ضيف ۲۰۰ جرام'), 'ضيف 200 جرام');
  assert.equal(normalizeVoiceText('٢٫٥ كيلو'), '2.5 كيلو');
});

test('accepts many phrasings for adding and removing ingredients', () => {
  for (const phrase of ['عايزة فراخ ٢٠٠ جرام', 'فراخ ميتين جرام', 'هات ٢٠٠ جرام فراخ', 'i want 200g chicken', 'ضيفلي ٢٠٠ جرام فراخ']) {
    const r = parseVoiceCommands(phrase, catalog);
    assert.equal(r.type, 'ingredient', phrase);
    assert.equal(r.action, 'add', phrase);
    assert.equal(r.grams, 200, phrase);
  }
  assert.equal(parseVoiceCommands('هات نص كيلو رز', catalog).grams, 500);
  for (const phrase of ['مش عايز طماطم', 'طلع الطماطم', 'شيل الطماطم']) assert.equal(parseVoiceCommands(phrase, catalog).action, 'remove', phrase);
});

test('navigates to every main page with flexible wording', () => {
  const cases = { 'وديني للطلبات': '/orders', 'افتحلي المنيو': '/menu', 'روح للداشبورد': '/dashboard', 'ابني وجبة': '/custom-meal', 'الصفحة الرئيسية': '/', 'سجل دخول': '/login', 'take me to my orders': '/orders', 'اعرض التغذية': '/nutrition' };
  for (const [phrase, path] of Object.entries(cases)) {
    const r = parseVoiceCommands(phrase, catalog);
    assert.equal(r.type, 'navigate', phrase);
    assert.equal(r.path, path, phrase);
  }
});

test('understands calorie, macro, save and recommendation questions in free wording', () => {
  assert.equal(parseVoiceCommands('اكلت كام سعرة النهارده', catalog).type, 'daily-calories');
  assert.equal(parseVoiceCommands('فاضلي كام كالوري', catalog).type, 'daily-calories');
  assert.equal(parseVoiceCommands('الوجبة دي فيها كام بروتين', catalog).type, 'meal-summary');
  assert.equal(parseVoiceCommands('سيفها', catalog).type, 'save-meal');
  assert.equal(parseVoiceCommands('رشحلي اكل صحي', catalog).type, 'recommendations');
  assert.equal(parseVoiceCommands('مساعدة', catalog).type, 'clarify');
});

test('short yes/no answers in Egyptian wording, but real commands are not mistaken for answers', () => {
  for (const phrase of ['ايوة', 'ماشي نفذ', 'تمام', 'yes']) assert.equal(parseVoiceCommands(phrase, catalog).type, 'confirm', phrase);
  for (const phrase of ['لا', 'بلاش', 'الغي', 'cancel']) assert.equal(parseVoiceCommands(phrase, catalog).type, 'cancel', phrase);
  assert.equal(parseVoiceCommands('ضيف ٢٠٠ جرام فراخ للسلة', catalog).type, 'ingredient');
});

test('unknown sentences get an Arabic hint when spoken in Arabic', () => {
  const r = parseVoiceCommands('سلام', catalog);
  assert.equal(r.type, 'unknown');
  assert.match(r.message, /[\u0600-\u06FF]/);
});

test('ordering phrases in Arabic and English start a confirmable order, never an instant one', () => {
  for (const phrase of ['اطلب', 'عايز اطلب', 'اعمل اوردر', 'ثبت الطلب', 'خلص الاوردر', 'place my order', 'i want to order', 'order now']) {
    const r = parseVoiceCommands(phrase, catalog);
    assert.equal(r.type, 'place-order', phrase);
    assert.equal(r.requiresConfirmation, true, phrase);
    assert.equal(r.paymentMethod, 'Cash on Delivery', phrase);
  }
  assert.equal(parseVoiceCommands('اطلب بالفيزا', catalog).paymentMethod, 'Simulated Online Payment');
  assert.equal(parseVoiceCommands('pay online and place my order', catalog).paymentMethod, 'Simulated Online Payment');
});

test('viewing orders is navigation, not ordering', () => {
  for (const phrase of ['طلباتي', 'وديني للطلبات', 'اوردراتي', 'my orders']) assert.equal(parseVoiceCommands(phrase, catalog).type, 'navigate', phrase);
});

test('mixed Arabic and English speech works', () => {
  assert.equal(parseVoiceCommands('ضيف 200 جرام chicken', catalog).ingredientId, 'chicken-id');
  assert.equal(parseVoiceCommands('open الكارت', catalog).type, 'cart');
  assert.equal(parseVoiceCommands('وديني checkout', catalog).path, '/checkout');
  assert.equal(parseVoiceCommands('ماي اوردرز', catalog).path, '/orders');
});

const shopMeals = [
  { _id: 'm1', name: 'Salmon & Brown Rice Bowl' },
  { _id: 'm2', name: 'Grilled Chicken Protein Bowl' },
  { _id: 'm3', name: 'Chicken Caesar Wrap' },
];

test('ordering a named menu meal resolves the real menu item and quantity', () => {
  const arabic = parseVoiceCommands('اطلب 2 Green Goddess Chicken Bowl', catalog, [
    { _id: 'g1', name: 'Green Goddess Chicken Bowl', available: true },
    { _id: 's1', name: 'Atlantic Salmon Nourish Bowl', available: true },
  ]);
  assert.equal(arabic.type, 'menu-order');
  assert.equal(arabic.mealId, 'g1');
  assert.equal(arabic.quantity, 2);
  assert.equal(arabic.requiresConfirmation, true);

  const english = parseVoiceCommands('Order Atlantic Salmon Nourish Bowl', catalog, [
    { _id: 'g1', name: 'Green Goddess Chicken Bowl', available: true },
    { _id: 's1', name: 'Atlantic Salmon Nourish Bowl', available: true },
  ]);
  assert.equal(english.type, 'menu-order');
  assert.equal(english.mealId, 's1');
  assert.equal(english.quantity, 1);
});

test('named menu ordering does not select unavailable meals and keeps generic cart ordering', () => {
  const unavailable = parseVoiceCommands('اطلب Green Goddess Chicken Bowl', catalog, [
    { _id: 'g1', name: 'Green Goddess Chicken Bowl', available: false },
  ]);
  assert.equal(unavailable.type, 'place-order');
  assert.equal(parseVoiceCommands('place my order', catalog, shopMeals).type, 'place-order');
});

test('adding a menu meal to the bag runs without a confirmation step', () => {
  for (const phrase of ['Add to my bag salmon brown rice', 'add salmon brown rice bowl to my cart', 'ضيف salmon brown rice للسلة', 'i want salmon brown rice in my bag']) {
    const r = parseVoiceCommands(phrase, catalog, shopMeals);
    assert.equal(r.type, 'menu-meal', phrase);
    assert.equal(r.action, 'add', phrase);
    assert.equal(r.mealId, 'm1', phrase);
    assert.equal(r.requiresConfirmation, false, phrase);
  }
});

test('quantity is understood for bag orders and weights are not mistaken for counts', () => {
  assert.equal(parseVoiceCommands('add 2 salmon brown rice bowls to my cart', catalog, shopMeals).quantity, 2);
  assert.equal(parseVoiceCommands('add salmon brown rice to my cart', catalog, shopMeals).quantity, 1);
  assert.equal(parseVoiceCommands('add salmon brown rice 200 grams to my cart', catalog, shopMeals).quantity, 1);
});

test('removing from the bag still asks first', () => {
  const r = parseVoiceCommands('remove salmon brown rice from my bag', catalog, shopMeals);
  assert.equal(r.type, 'menu-meal');
  assert.equal(r.requiresConfirmation, true);
});

test('unknown meal name in the bag gives suggestions instead of opening Build a Meal', () => {
  const r = parseVoiceCommands('add pizza to my bag', catalog, shopMeals);
  assert.equal(r.type, 'clarify');
  assert.match(r.message, /find a menu meal|Did you mean/);
});

test('on the Menu or Cart page a clear meal name works without saying cart, but ingredients still work', () => {
  const r = parseVoiceCommands('add salmon brown rice bowl', catalog, shopMeals, [], { page: '/menu' });
  assert.equal(r.type, 'menu-meal');
  assert.equal(parseVoiceCommands('add 200 grams chicken', catalog, shopMeals, [], { page: '/menu' }).type, 'ingredient');
});

test('two equally good meal matches ask which one', () => {
  const r = parseVoiceCommands('add chicken to my cart', catalog, shopMeals);
  assert.equal(r.type, 'clarify');
  assert.equal(r.candidates.length, 2);
});

import { parseLoadSavedMeal, hasOrderIntent, parseProfileChanges as profileV11 } from './voiceCommands.js';

test('v11: ordering the built meal and loading a saved meal are recognised', () => {
  assert.equal(hasOrderIntent('اطلب الوجبة'), true);
  assert.equal(hasOrderIntent('غير الفراخ ل 150 جرام واطلب'), true);
  assert.equal(hasOrderIntent('place my order'), true);
  assert.equal(hasOrderIntent('وريني طلباتي'), false);
  assert.equal(parseLoadSavedMeal('عدل وجبتي المحفوظة').type, 'load-saved-meal-builder');
  assert.equal(parseLoadSavedMeal('open my saved meal').type, 'load-saved-meal-builder');
  assert.equal(parseLoadSavedMeal('ضيف فراخ في وجبتي'), null);
  assert.equal(parseLoadSavedMeal('غير الفراخ ل 150 جرام في وجبتي'), null);
  assert.equal(parseVoiceCommands('عدل وجبتي', [], [], []).type, 'load-saved-meal-builder');
});

test('v11: profile values with natural filler words', () => {
  assert.equal(profileV11('وزني بقى 70').weight, 70);
  assert.equal(profileV11('خلي طولي هو 168').height, 168);
  assert.equal(profileV11('my weight is now 65').weight, 65);
  assert.equal(profileV11('عمري دلوقتي 25').age, 25);
  assert.equal(profileV11('وزني ل 80').weight, 80);
});

import { parseAddBuiltMealToBag } from './voiceCommands.js';

test('v12: add the built meal to the bag by voice (only on Build a Meal, never for one ingredient)', () => {
  assert.equal(parseAddBuiltMealToBag('ضيف وجبتي للسلة', '/custom-meal').type, 'custom-cart-add');
  assert.equal(parseAddBuiltMealToBag('add my meal to the bag', '/custom-meal').type, 'custom-cart-add');
  assert.equal(parseAddBuiltMealToBag('ضيف وجبتي للسلة', '/menu'), null);
  assert.equal(parseAddBuiltMealToBag('ضيف 200 جرام فراخ للسلة', '/custom-meal'), null);
  assert.equal(parseVoiceCommands('ضيف وجبتي للسلة', [], [], [], { page: '/custom-meal' }).type, 'custom-cart-add');
});

test('v12: any ingredient the admin adds can be ordered by voice, by its name or its voice names', () => {
  const catalog = [{ _id: 'm1', name: 'Meat', gramsPerPiece: 100 }, { _id: 'k1', name: 'Kofta', aliases: ['كفتة', 'كفته'], gramsPerPiece: 100 }, { _id: 'c1', name: 'Chicken breast' }];
  assert.equal(parseVoiceCommand('ضيف 200 جرام لحمة', catalog, []).ingredientId, 'm1');
  assert.equal(parseVoiceCommand('add 150 grams meat', catalog, []).grams, 150);
  const kofta = parseVoiceCommand('ضيف 250 جرام كفتة', catalog, []);
  assert.equal(kofta.ingredientId, 'k1');
  assert.equal(kofta.grams, 250);
  assert.equal(parseVoiceCommand('ضيف 100 جرام فراخ', catalog, []).ingredientId, 'c1');
});


test('supports the age alias السن and mixed multi-field profile updates', () => {
  const result = parseVoiceCommands('غير السن لـ 22 والطول لـ 170 والوزن لـ 75 وخلي النوع أنثى والنشاط متوسط وعدد الوجبات أربعة');
  assert.equal(result.type, 'profile-update');
  assert.deepEqual(result.changes, {
    age: 22, height: 170, weight: 75, sex: 'female', activity: 'moderately', mealsPerDay: 4,
  });
});

test('supports natural meal count phrasing before the unit', () => {
  assert.equal(parseVoiceCommands('عايزة خمس وجبات').changes.mealsPerDay, 5);
  assert.equal(parseVoiceCommands('I want four meals').changes.mealsPerDay, 4);
});

test('supports replacing a health condition using خلي المرض', () => {
  const result = parseVoiceCommands('خلي المرض ضغط');
  assert.equal(result.type, 'profile-update');
  assert.deepEqual(result.changes.healthConditions, ['hypertension']);
});

test('supports activity values spoken as natural phrases', () => {
  assert.equal(parseVoiceCommands('نشاطي عالي').changes.activity, 'very');
  assert.equal(parseVoiceCommands('Set activity to high').changes.activity, 'very');
  assert.equal(parseVoiceCommands('خلي نشاطي متوسط').changes.activity, 'moderately');
});

test('new admin-created menu names work without changing voice aliases or hardcoded titles', () => {
  const newMenu = [
    { _id: 'db-new-1', name: 'Saffron Turkey Power Plate', available: true },
    { _id: 'db-new-2', name: 'Spicy Lentil Sunrise Wrap', available: true },
    { _id: 'db-new-3', name: 'وجبة الفراخ بالليمون', available: true },
  ];
  const en = parseVoiceCommands('Order 2 Saffron Turkey Power Plate', [], newMenu);
  assert.equal(en.type, 'menu-order');
  assert.equal(en.mealId, 'db-new-1');
  assert.equal(en.quantity, 2);
  assert.equal(en.requiresConfirmation, true);
  const ar = parseVoiceCommands('اطلب وجبة الفراخ بالليمون', [], newMenu);
  assert.equal(ar.type, 'menu-order');
  assert.equal(ar.mealId, 'db-new-3');
  const partial = parseVoiceCommands('اطلب Spicy Lentil Sunrise', [], newMenu);
  assert.equal(partial.type, 'menu-order');
  assert.equal(partial.mealId, 'db-new-2');
});

test('renamed or removed meals cannot accidentally be matched from a previous menu snapshot', () => {
  const liveMenu = [
    { _id: 'db-new-1', name: 'Citrus Turkey Power Plate', available: true },
    { _id: 'db-new-3', name: 'وجبة الفراخ بالليمون', available: true },
  ];
  const fresh = parseVoiceCommands('اطلب Citrus Turkey Power Plate', [], liveMenu);
  assert.equal(fresh.type, 'menu-order');
  assert.equal(fresh.mealId, 'db-new-1');
  assert.notEqual(parseVoiceCommands('اطلب Saffron Turkey Power Plate', [], liveMenu).type, 'menu-order');
});
