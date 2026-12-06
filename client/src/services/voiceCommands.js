const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const DIGIT_MAP = {
  ...Object.fromEntries([...ARABIC_DIGITS].map((digit, index) => [digit, String(index)])),
  ...Object.fromEntries([...PERSIAN_DIGITS].map((digit, index) => [digit, String(index)])),
  '٫': '.',
};
const BASE_WORD_NUMBERS = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  واحد: '1', واحدة: '1', اتنين: '2', اثنين: '2', تلاتة: '3', ثلاثة: '3', اربعة: '4', أربعة: '4',
  خمسة: '5', ستة: '6', سبعة: '7', تمانية: '8', ثمانية: '8', تسعة: '9', عشرة: '10',
  تلات: '3', ثلاث: '3', اربع: '4', أربع: '4', خمس: '5', سبع: '7', تمن: '8', تسع: '9',
  حداشر: '11', احداشر: '11', اتناشر: '12', اثناشر: '12', تلتاشر: '13', تلاتاشر: '13', اربعتاشر: '14', خمستاشر: '15',
  ستاشر: '16', سبعتاشر: '17', تمنتاشر: '18', تسعتاشر: '19',
  عشرين: '20', تلاتين: '30', ثلاثين: '30', اربعين: '40', أربعين: '40', خمسين: '50',
  ستين: '60', سبعين: '70', تمانين: '80', ثمانين: '80', تسعين: '90', مية: '100', مائه: '100',
  مئة: '100', مائة: '100', ميتين: '200', مئتين: '200', مائتين: '200',
  تلتمية: '300', تلاتمية: '300', ثلاثمائة: '300', ربعمية: '400', اربعمية: '400', خمسمية: '500', خمسمائة: '500',
  ستمية: '600', سبعمية: '700', تمنمية: '800', تسعمية: '900', الف: '1000', ألف: '1000',
};
// Speech engines often write the final "ة" as "ه" (تلاته, ميه). Accept both spellings.
const WORD_NUMBERS = { ...BASE_WORD_NUMBERS };
for (const [word, value] of Object.entries(BASE_WORD_NUMBERS)) {
  if (word.endsWith('ة')) WORD_NUMBERS[`${word.slice(0, -1)}ه`] = value;
}
WORD_NUMBERS['ميه'] = '100';
const WORD_NUMBER_REGEX = new RegExp(
  `(^|\\s)(و?)(${Object.keys(WORD_NUMBERS).sort((a, b) => b.length - a.length).join('|')})(?=\\s|$|[.,،؛؟])`, 'g');
const ALIASES = [
  [['chicken breast', 'chicken', 'فراخ', 'فراخه', 'دجاج', 'صدور فراخ', 'فرخه', 'فراخ مشويه', 'صدر فراخ'], 'chicken'],
  [['brown rice', 'rice', 'رز', 'ارز', 'أرز'], 'rice'],
  [['tomato', 'tomatoes', 'طماطم', 'طماطمية', 'بندورة', 'قوطه'], 'tomato'],
  [['banana', 'bananas', 'موز', 'موزة', 'موزات'], 'banana'],
  [['salmon', 'سلمون'], 'salmon'],
  [['lettuce', 'خس'], 'lettuce'],
  [['cucumber', 'خيار'], 'cucumber'],
  [['carrot', 'carrots', 'جزر'], 'carrot'],
  [['egg', 'eggs', 'بيض', 'بيضة', 'بيضه'], 'egg'],
  [['oats', 'oatmeal', 'شوفان'], 'oats'],
  [['yogurt', 'زبادي', 'روب'], 'yogurt'],
  [['avocado', 'افوكادو', 'أفوكادو'], 'avocado'],
  [['spinach', 'سبانخ'], 'spinach'],
  [['broccoli', 'بروكلي'], 'broccoli'],
  [['olive oil', 'زيت زيتون'], 'olive oil'],
  [['beef', 'لحم بقري', 'لحمة'], 'beef'],
  [['meat', 'لحم', 'لحمة', 'لحمه', 'اللحمة', 'اللحم', 'ميت'], 'meat'],
  [['cheese', 'جبنة', 'جبن'], 'cheese'],
  [['bread', 'عيش', 'خبز'], 'bread'],
];

function magnitude(n) {
  return n < 10 ? 1 : n < 100 ? 10 : n < 1000 ? 100 : 1000;
}

// Joins spoken compound numbers: "200 و 50" -> 250, "5 و 20" -> 25, "100 و 3 و 50" -> 153.
function combineSpokenNumbers(text) {
  let previous;
  do {
    previous = text;
    text = text.replace(/(^|\s)(\d+) و (\d+)(?=\s|$)/, (whole, lead, aText, bText) => {
      const a = Number(aText);
      const b = Number(bText);
      const joinable = (a >= 100 && a % (magnitude(b) * 10) === 0 && b < a)
        || (a >= 100 && a % 100 > 0 && a % 100 < 10 && b >= 20 && b < 100 && b % 10 === 0)
        || (a < 10 && b >= 20 && b < 100 && b % 10 === 0);
      return joinable ? `${lead}${a + b}` : whole;
    });
  } while (text !== previous);
  return text;
}

function normalizeSpokenFractions(text) {
  const unit = '(?:كيلوجرام|كيلو|kilograms?|kilos?|kg)';
  text = text.replace(new RegExp(`(^|\\s)(?:نص|نصف)\\s+(${unit})(?=\\s|$)`, 'g'), '$1 0.5 $2');
  text = text.replace(new RegExp(`(^|\\s)ربع\\s+(${unit})(?=\\s|$)`, 'g'), '$1 0.25 $2');
  text = text.replace(new RegExp(`(^|\\s)(?:تلات|ثلاث|3)\\s+ارباع\\s+(${unit})(?=\\s|$)`, 'g'), '$1 0.75 $2');
  // A bare "كيلو" with no number before it means one kilo ("ضيف كيلو فراخ").
  text = text.replace(new RegExp(`(^|\\s)(كيلوجرام|كيلو)(?=\\s|$)`, 'g'), (whole, lead, word, offset, full) => (
    /(?:^|\s)\d+(?:\.\d+)?\s*$/.test(full.slice(0, offset)) ? whole : `${lead}1 ${word}`
  ));
  text = text.replace(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${unit})\\s*و\\s*(نص|نصف|ربع)(?=\\s|$)`, 'g'),
    (whole, n, kiloWord, fraction) => `${Number(n) + (fraction === 'ربع' ? 0.25 : 0.5)} ${kiloWord}`);
  return text;
}

export function normalizeVoiceText(value = '') {
  let text = String(value).toLocaleLowerCase('en-US').replace(/[\u064B-\u065F\u0670ـ]/g, '');
  text = [...text].map(char => DIGIT_MAP[char] ?? char).join('');
  text = text.replace(/ک/g, 'ك').replace(/[یې]/g, 'ي');
  text = text.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[،؛؟]/g, ' ');
  // Some engines write decimals with a comma: "2,5" -> "2.5" (but leave 1,500 alone).
  text = text.replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2');
  text = text.replace(WORD_NUMBER_REGEX, (whole, lead, joiner, word) => `${lead}${joiner ? 'و ' : ''}${WORD_NUMBERS[word]}`);
  text = text.replace(/[^\p{L}\p{N}.\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  text = combineSpokenNumbers(text);
  text = normalizeSpokenFractions(text);
  return text.replace(/\s+/g, ' ').trim();
}

const foldCache = new Map();
function fold(value) {
  let cached = foldCache.get(value);
  if (cached === undefined) {
    cached = normalizeVoiceText(value).replace(/ة/g, 'ه');
    foldCache.set(value, cached);
  }
  return cached;
}

// Matches keywords even when the engine spells ة/ه, أ/ا or ى/ي differently.
function includesAny(text, values) {
  const folded = String(text).replace(/ة/g, 'ه');
  return values.some(value => folded.includes(fold(value)));
}

function lastNumber(pattern, text) {
  const matches = [...text.matchAll(pattern)];
  if (!matches.length) return null;
  return Number(matches[matches.length - 1][1]);
}

export function parseProfileChanges(rawText = '') {
  const text = normalizeVoiceText(rawText);
  const changes = {};

  if (/(?:غير|خلي|اختار|set|change)\s*(?:النوع|الجنس|gender|sex)?\s*(?:ل|الى|to)?\s*(?:انثى|انثي|لانثى|لانثي|بنت|female|woman)/.test(text)
      || /\b(?:female|woman)\b/.test(text) && /(?:النوع|الجنس|gender|sex)/.test(text)) changes.sex = 'female';
  if (/(?:غير|خلي|اختار|set|change)\s*(?:النوع|الجنس|gender|sex)?\s*(?:ل|الى|to)?\s*(?:ذكر|لذكر|ولد|male|man)/.test(text)
      || /\b(?:male|man)\b/.test(text) && /(?:النوع|الجنس|gender|sex)/.test(text)) changes.sex = 'male';

  const weight = lastNumber(/(?:وزني|الوزن|weight)\s*(?:(?:to|is|now|يبقى|تبقى|بقى|بقا|بقي|هو|هي|اصبح|الجديد|دلوقتي|الان|ل|الى|على|=|:)\s*)*(\d+(?:\.\d+)?)/g, text);
  if (weight !== null) changes.weight = weight;
  const height = lastNumber(/(?:طولي|الطول|height)\s*(?:(?:to|is|now|يبقى|تبقى|بقى|بقا|بقي|هو|هي|اصبح|الجديد|دلوقتي|الان|ل|الى|على|=|:)\s*)*(\d+(?:\.\d+)?)/g, text);
  if (height !== null) changes.height = height;
  const age = lastNumber(/(?:عمري|العمر|السن|سني|سنّي|age)\s*(?:(?:to|is|now|يبقى|تبقى|بقى|بقا|بقي|هو|هي|اصبح|الجديد|دلوقتي|الان|ل|الى|على|=|:)\s*)*(\d+(?:\.\d+)?)/g, text);
  if (age !== null) changes.age = age;

  const correction = [...text.matchAll(/(?:لا قصدي|قصدي|i mean)\s*(\d+(?:\.\d+)?)/g)].pop();
  if (correction) {
    const correctionAt = correction.index;
    const fieldKeys = [
      ['weight', Math.max(text.lastIndexOf('وزني', correctionAt), text.lastIndexOf('الوزن', correctionAt), text.lastIndexOf('weight', correctionAt))],
      ['height', Math.max(text.lastIndexOf('طولي', correctionAt), text.lastIndexOf('الطول', correctionAt), text.lastIndexOf('height', correctionAt))],
      ['age', Math.max(text.lastIndexOf('عمري', correctionAt), text.lastIndexOf('العمر', correctionAt), text.lastIndexOf('age', correctionAt))],
      ['mealsPerDay', Math.max(text.lastIndexOf('عدد الوجبات', correctionAt), text.lastIndexOf('meals', correctionAt))],
    ].filter(([, index]) => index >= 0).sort((a,b) => b[1]-a[1]);
    if (fieldKeys[0]) changes[fieldKeys[0][0]] = Number(correction[1]);
  }

  let mealCount = lastNumber(/(?:عدد الوجبات|الوجبات في اليوم|وجبات في اليوم|meals per day|number of meals|meals)\s*(?:(?:to|is|يبقى|ل|الى|على)\s*)?(\d+)/g, text);
  // Natural Egyptian/English word order: "عايزة خمس وجبات" / "I want four meals".
  const mealCountBeforeUnit = lastNumber(/(?:عايزة|عاوزه|عاوزة|عاوز|اريد|want|make it|خلي)\s*(?:عدد الوجبات\s*)?(\d+)\s*(?:وجبات|وجبه|وجبة|meals?)/g, text)
    ?? lastNumber(/(\d+)\s*(?:وجبات|وجبه|وجبة|meals?)/g, text);
  if (mealCountBeforeUnit !== null) mealCount = mealCountBeforeUnit;
  if (/(?:زود|زوّد|زودي|increase|add one)\s*(?:عدد الوجبات|الوجبات|meals)/.test(text)) changes.mealsPerDayDelta = 1;
  else if (/(?:قلل|قللي|نقص|decrease|reduce)\s*(?:عدد الوجبات|الوجبات|meals)/.test(text)) changes.mealsPerDayDelta = -1;
  else if (mealCount !== null) {
    if (mealCount < 1 || mealCount > 6) return { error: 'Choose a supported number of meals between 1 and 6.' };
    changes.mealsPerDay = mealCount;
  } else if (/(?:خلي|عايزة|عاوزة|اريد|want)\s*(?:عدد الوجبات|الوجبات|meals)\s*(?:اربعة|4|ثلاثة|تلاتة|3|خمسة|5|ستة|6|اتنين|2)/.test(text)) {
    const words = Object.entries(WORD_NUMBERS).sort((a,b)=>b[0].length-a[0].length);
    for (const [word, value] of words) if (text.includes(` ${word}`) && /(?:الوجبات|meals)/.test(text)) changes.mealsPerDay = Number(value);
  }

  if (/(?:نشاطي|النشاط|نشاط|activity)/.test(text)) {
    if (/(?:قليل جدا|قليله جدا|خامل|مش بعمل رياضه|مش بتمرن|sedentary|very low|activity (?:to|is)? very low)/.test(text)) changes.activity = 'sedentary';
    else if (/(?:قليل|خفيف|نشاطي قليل|نشاط قليل|lightly active|light active|low activity|activity (?:to|is)? low)/.test(text)) changes.activity = 'light';
    else if (/(?:متوسط|moderate|moderately active|activity (?:to|is)? moderate)/.test(text)) changes.activity = 'moderately';
    else if (/(?:عالي جدا|نشاطي عالي|نشاط عالي|عالي|نشيط جدا|very active|high activity|highly active|activity (?:to|is)? high)/.test(text)) changes.activity = 'very';
    else if (/(?:نشاط اضافي|نشاط مكثف|extra active|activity (?:to|is)? extra)/.test(text)) changes.activity = 'extra';
  }

  const goalIntent = /(?:هدف|هدفي|goal|i want|want to|عايزة|عاوزة|اريد|خلي|غير)/.test(text);
  if (goalIntent && /(?:اخس|خساره الوزن|انقاص الوزن|weight loss|lose weight|اثبت|ثبات الوزن|حافظ على وزني|maintain weight|maintenance|ازيد وزني|زيادة الوزن|ابني عضل|بناء العضلات|gain weight|build muscle|healthy eating|اكل صحي)/.test(text)) {
    if (/(?:اخس|خساره الوزن|انقاص الوزن|weight loss|lose weight)/.test(text)) changes.goal = 'lose';
    else if (/(?:اثبت|ثبات الوزن|حافظ على وزني|maintain weight|maintenance)/.test(text)) changes.goal = 'maintain';
    else if (/(?:ازيد وزني|زيادة الوزن|ابني عضل|بناء العضلات|gain weight|build muscle)/.test(text)) changes.goal = 'gain';
    else if (/(?:صحي|اكل صحي|healthy eating|general health)/.test(text)) changes.goal = 'healthy';
  }
  if (/(?:مش بعمل رياضه|مش بتمرن|لا امارس الرياضه|don't exercise|do not exercise)/.test(text)) changes.activity = 'sedentary';

  const preferenceAliases = [
    [['vegetarian','نباتي','نباتية'], 'Vegetarian'],
    [['vegan','نباتي تماما','فيجن'], 'Vegan'],
    [['high protein','بروتين عالي','غني بالبروتين'], 'High Protein'],
    [['low carb','قليل الكربوهيدرات','لو كارب'], 'Low Carb'],
    [['balanced','متوازن','متوازنه'], 'Balanced'],
  ];
  const preferenceMatch = preferenceAliases.find(([aliases]) => aliases.some(alias => text.includes(normalizeVoiceText(alias))));
  if (preferenceMatch && /(?:prefer|preference|بحب|افضل|أفضل|تفضيل|خلي اكلي)/.test(text)) changes.preferences = [preferenceMatch[1]];

  const allergenAliases = [
    [['peanut','فول سوداني','الفول السوداني'], 'peanut'],
    [['milk','dairy','لبن','حليب','اللبن'], 'milk'],
    [['egg','بيض','البيض'], 'egg'],
    [['fish','سمك','السمك'], 'fish'],
    [['shrimp','shellfish','جمبري','قشريات'], 'shellfish'],
    [['tree nuts','almond','cashew','walnut','مكسرات','لوز','كاجو','جوز'], 'tree nuts'],
    [['wheat','gluten','قمح','جلوتين','جلوتين'], 'gluten'],
    [['soy','صويا'], 'soy'],
    [['sesame','سمسم'], 'sesame'],
  ];
  const allergenMatch = allergenAliases.find(([aliases]) => aliases.some(alias => text.includes(normalizeVoiceText(alias))));
  if (allergenMatch && /(?:allergic|allergy|حساسيه|حساسية)/.test(text)) {
    changes.allergiesOperation = {
      action: /(?:remove|delete|شيل|احذف|امسح)/.test(text) ? 'remove' : 'add',
      values: [allergenMatch[1]],
    };
  }

  const conditionAliases = [
    [['diabetes','سكر','السكر','سكري'], 'diabetes'],
    [['hypertension','high blood pressure','ضغط','الضغط'], 'hypertension'],
    [['high cholesterol','cholesterol','كوليسترول','الكوليسترول'], 'high_cholesterol'],
    [['food allergies','allergies','حساسيه الطعام','حساسية الطعام','حساسيه'], 'food_allergies'],
  ];
  const conditionMatches = conditionAliases.filter(([aliases]) => aliases.some(a => text.includes(normalizeVoiceText(a))));
  const conditionIntent = /(?:عندي|عندك|ضيف|اضف|أضف|add|remove|delete|شيل|احذف|امسح|غير المرض|غير الامراض|خلي المرض|خلي الامراض|غير الحالة الصحية|خلي الحالة الصحية|i have|add health|remove health|change health|set health)/.test(text);
  if (conditionMatches.length && conditionIntent) {
    const removing = /(?:شيل|احذف|امسح|remove|delete|take off)/.test(text);
    const replacing = /(?:غير المرض|غير الامراض|خلي المرض|خلي الامراض|خلي الحالة الصحية|set health condition|change my condition)/.test(text);
    const clearing = /(?:معنديش امراض|ليس لدي امراض|no health conditions|no medical conditions)/.test(text);
    if (clearing) changes.healthConditions = [];
    else if (replacing) changes.healthConditions = conditionMatches.map(([,key]) => key);
    else changes.healthConditionOperation = { action: removing ? 'remove' : 'add', values: conditionMatches.map(([,key]) => key) };
  }
  if (/(?:معنديش امراض|no health conditions|no medical conditions)/.test(text)) changes.healthConditions = [];

  return changes;
}

const YES_WORDS = new Set(['yes', 'yeah', 'yep', 'yup', 'sure', 'confirm', 'confirmed', 'ok', 'okay', 'go', 'do', 'it', 'ايوه', 'ايوا', 'ايوي', 'اه', 'ايه', 'اجل', 'تمام', 'ماشي', 'اوكي', 'اوك', 'موافق', 'نفذ', 'نفذي', 'نفذها', 'اكد', 'اكدي', 'يلا', 'طبعا', 'اكيد', 'صح', 'كمل']);
const NO_WORDS = new Set(['no', 'nope', 'nah', 'cancel', 'stop', 'لا', 'لاء', 'الغاء', 'الغي', 'الغيها', 'بلاش', 'خلاص', 'متعملش', 'ماتعملش', 'ماتنفذش', 'متنفذش', 'وقف', 'مش', 'عايز', 'عايزه', 'عاوز', 'عاوزه']);
// Short yes/no answers only (up to 3 words) so a real command is never mistaken for one.
function classifyAnswer(text) {
  const words = fold(text).split(' ').filter(Boolean);
  if (!words.length || words.length > 3) return null;
  const yes = new Set([...YES_WORDS].map(fold));
  const no = new Set([...NO_WORDS].map(fold));
  if (words.every(word => yes.has(word))) return 'confirm';
  if (words.every(word => no.has(word)) && !words.every(word => word === 'مش' || word.startsWith('عاوز') || word.startsWith('عايز'))) return 'cancel';
  return null;
}

function pick(rawText, arabic, english) {
  return /[\u0600-\u06FF]/.test(String(rawText)) ? arabic : english;
}

function isResetTodayIntent(text) {
  const explicit = includesAny(text, ['اعمل reset','اعمل ريستارت','اعمل restart','صفر السعرات','صفر الكالوريز','رجعلي الكالوريز','رجع السعرات','ابدأ من الاول','ابدا من الاول','امسح الوجبات اللي سجلتها النهارده','reset my meals','reset today calories','reset today meals','reset meal tracking']);
  if (explicit) return true;
  if (/^(?:reset|restart|ريستارت)$/.test(text)) return true;
  if (/(?:reset|restart|ريستارت)/.test(text) && /(?:today|meal|meals|calorie|calories|السعرات|الوجبات|الكالوريز|سعراتي)/.test(text)) return true;
  return false;
}

function parseVoiceCommandsStrict(rawText = '', catalog = [], meals = [], savedMeals = [], options = {}) {
  const profile = parseProfileChanges(rawText);
  if (profile.error) return { type: 'clarify', message: profile.error };
  const text = normalizeVoiceText(rawText);
  const actions = [];
  const resetIntent = isResetTodayIntent(text);
  if (Object.keys(profile).length) actions.push({ type: 'profile-update', changes: profile });
  if (resetIntent) actions.push({ type: 'reset-today' });
  if (actions.length > 1) return { type: 'batch', actions };
  if (actions.length === 1) return actions[0];
  const answer = classifyAnswer(text);
  if (answer) return { type: answer };
  return parseVoiceCommand(rawText, catalog, meals, savedMeals, options);
}

function parseQuantity(text, ingredient) {
  const unitPattern = /(\d+(?:\.\d+)?)\s*(kilograms?|kgs?|kg|grams?|grammes?|g|جرام(?:ات)?|غرام(?:ات)?|كجم|كيلو(?:جرام)?|pieces?|piece|حبات|حبة|ثمرات|ثمرة)/i;
  const match = text.match(unitPattern);
  if (!match) {
    const number = text.match(/(?:^|\s)(\d+(?:\.\d+)?)(?=\s|$)/);
    return number ? { error: 'unit', message: 'حددي الوحدة: جرام ولا كيلو ولا عدد الحبات؟ / Please specify grams, kilograms, or pieces.' } : null;
  }
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'quantity', message: 'Enter a quantity greater than zero.' };
  const unit = match[2].toLowerCase();
  if (['kg', 'kgs', 'kilogram', 'kilograms', 'كجم', 'كيلو', 'كيلوجرام'].includes(unit)) return { grams: amount * 1000, spokenAmount: amount, unit: 'kg' };
  if (['piece', 'pieces', 'حبة', 'حبات', 'ثمرة', 'ثمرات'].includes(unit)) {
    const each = Number(ingredient?.gramsPerPiece);
    if (!Number.isFinite(each) || each <= 0) return { error: 'unit', message: 'The database has no verified grams-per-piece value for this ingredient. Please specify grams.' };
    return { grams: amount * each, spokenAmount: amount, unit: 'piece' };
  }
  return { grams: amount, spokenAmount: amount, unit: 'g' };
}

function matchIngredient(text, catalog) {
  const matches = new Map();
  for (const item of catalog) {
    const name = normalizeVoiceText(item.name);
    if (name && fold(text).includes(fold(name))) matches.set(String(item._id), item);
  }
  // Voice names the admin typed for an ingredient (any ingredient she adds can be ordered by voice).
  for (const item of catalog) {
    const own = Array.isArray(item.aliases) ? item.aliases : [];
    if (own.some(alias => { const a = fold(normalizeVoiceText(alias)); return a.length >= 2 && ` ${fold(text)} `.includes(` ${a} `); })) matches.set(String(item._id), item);
  }
  for (const [aliases, canonical] of ALIASES) {
    if (!includesAny(text, aliases.map(normalizeVoiceText))) continue;
    for (const item of catalog) {
      const name = normalizeVoiceText(item.name);
      if (name.includes(canonical) || (canonical === 'rice' && name.includes('rice')) || (canonical === 'yogurt' && name.includes('yogurt'))) {
        matches.set(String(item._id), item);
      }
    }
  }
  return [...matches.values()];
}

const MEAL_STOP_WORDS = new Set(['grilled', 'healthy', 'bowl', 'meal', 'wrap', 'plate', 'salad', 'smoothie', 'with', 'and', 'the', 'من', 'مع', 'و']);

// How well a spoken sentence matches a menu meal name: share of its distinctive words that were said.
function rankMeals(text, meals) {
  const spoken = ` ${fold(text)} `;
  return meals.map(meal => {
    const name = fold(meal?.name || '');
    const words = name.split(' ').filter(word => word.length >= 3 && !MEAL_STOP_WORDS.has(word));
    if (!name || !words.length) return { meal, score: 0, hits: 0 };
    const hits = words.filter(word => spoken.includes(word)).length;
    const score = spoken.includes(` ${name} `) ? 1.5 : hits / words.length;
    return { meal, score, hits };
  }).sort((a, b) => b.score - a.score || b.hits - a.hits);
}

// "add 2 salmon bowls to my cart" -> 2 (default 1). Numbers followed by a weight unit are not counts.
function spokenCount(text) {
  const match = text.match(/(?:^|\s)(\d{1,2})(?!\d|\.\d)(?!\s*(?:جرام|جم|غرام|كيلو|kg|grams?|g)(?=\s|$))(?=\s|$)/i);
  const count = match ? Number(match[1]) : 1;
  return count >= 1 && count <= 20 ? count : 1;
}

// Resolve a spoken menu order against the actual available restaurant menu.
// A named menu item is added to the cart first; the existing checkout flow then
// presents the real total and requires explicit confirmation before ordering.
function parseNamedMenuOrder(rawText, meals = []) {
  const text = normalizeVoiceText(rawText);
  const f = fold(text);
  if (!ORDER_INTENT.test(f) || !Array.isArray(meals) || !meals.length) return null;

  const available = meals.filter(meal => meal && meal.available !== false && meal._id);
  if (!available.length) return null;
  const exact = available.filter(meal => {
    const name = fold(meal.name || '');
    return name.length >= 3 && f.includes(name);
  });
  const online = /(?:اونلاين|اون لاين|online|visa|فيزا|كارت ائتمان|credit card|بالكارت|بالفيزا)/.test(f);
  const paymentMethod = online ? 'Simulated Online Payment' : 'Cash on Delivery';
  if (exact.length === 1) {
    return { type: 'menu-order', mealId: String(exact[0]._id), mealName: exact[0].name, quantity: spokenCount(text), paymentMethod, requiresConfirmation: true };
  }
  if (exact.length > 1) {
    return { type: 'clarify', candidates: exact.map(meal => meal.name), message: /[\u0600-\u06FF]/.test(rawText) ? `تقصد انهي وجبة: ${exact.map(meal => meal.name).join('، ')}؟` : `Which menu meal should I order: ${exact.map(meal => meal.name).join(', ')}?` };
  }

  const ranked = rankMeals(text, available);
  const best = ranked[0];
  const second = ranked[1];
  // Fuzzy matching is intentionally conservative: two distinctive words and
  // a clear lead are required so a similar menu item is never ordered by guess.
  if (best && best.hits >= 2 && best.score >= 0.9 && (!second || best.score - second.score >= 0.2)) {
    return { type: 'menu-order', mealId: String(best.meal._id), mealName: best.meal.name, quantity: spokenCount(text), paymentMethod, requiresConfirmation: true };
  }
  const likelyMealRequest = /(?:وجبه|وجبة|meal|bowl|wrap|salad|smoothie|طبق)/i.test(text);
  if (likelyMealRequest && best?.hits > 0) {
    const candidates = ranked.filter(item => item.hits > 0 && item.score >= best.score - 0.25).slice(0, 4).map(item => item.meal.name);
    if (candidates.length) return { type: 'clarify', candidates, message: /[\u0600-\u06FF]/.test(rawText) ? `مش متأكدة من اسم الوجبة. تقصدي: ${candidates.join('، ')}؟` : `I’m not sure which menu item you mean. Did you mean: ${candidates.join(', ')}?` };
  }
  // An explicitly named but unknown meal must NEVER fall back to ordering the
  // existing cart. A renamed/deleted dish could otherwise trigger checkout.
  const namedTail = f.match(/(?:اطلب|اطلبلي|اوردر|order)\s+(.+)$/)?.[1]
    ?.replace(/^(?:لي|\d+|two|three|one)\s+/, '').trim() || '';
  const genericTail = /^(?:my order|the order|now|please|online|بالفيزا|بالكارت|الوجبه اللي عملتها|الوجبة اللي عملتها|وجبتي|الوجبه دي|الوجبة دي|الطلب|الاوردر|الوجبه|الوجبة)(?:\s|$)/;
  if (namedTail && !genericTail.test(namedTail)) {
    return { type: 'clarify', message: /[\u0600-\u06FF]/.test(rawText)
      ? 'مش لاقية الوجبة بالاسم ده في المنيو الحالية. قولي اسمها زي المكتوب في المنيو.'
      : 'I could not find that meal in the current Menu. Please use the name shown on the Menu.' };
  }
  return null;
}

export function parseVoiceCommand(rawText, catalog = [], meals = [], savedMeals = [], options = {}) {
  const text = normalizeVoiceText(rawText);
  if (!text) return { type: 'unknown', message: pick(rawText, 'مسمعتش أمر. جرب تاني.', 'I did not hear a command. Please try again.') };
  const profileChanges = parseProfileChanges(rawText);
  if (profileChanges.error) return { type: 'clarify', message: profileChanges.error };
  if (Object.keys(profileChanges).length) return { type: 'profile-update', changes: profileChanges };
  const answer = classifyAnswer(text);
  if (answer) return { type: answer };
  if (isResetTodayIntent(text)) return { type: 'reset-today' };

  const logSavedIntent = includesAny(text, [
    'log my saved meal', 'log saved meal', 'log this saved meal', 'log the saved meal',
    'log my meal for today', 'log this meal for today', 'count this meal toward today',
    'سجل الوجبه اللي حفظتها', 'سجل الوجبة اللي حفظتها', 'سجل الوجبه المحفوظه', 'سجل الوجبة المحفوظة',
    'سجل الوجبه النهارده', 'سجل الوجبة النهارده', 'احسب الوجبه دي ضمن سعراتي', 'احسب الوجبة دي ضمن سعراتي',
    'سجلها ضمن سعراتي', 'سجل الوجبه دي', 'سجل الوجبة دي'
  ]) || (/^(log|سجل)\s+/.test(text) && !includesAny(text, ['calorie', 'calories', 'سعرات', 'وزن', 'profile', 'دخول', 'خروج', 'login', 'log in', 'logout', 'log out']));
  if (logSavedIntent) {
    const available = Array.isArray(savedMeals) ? savedMeals : [];
    const matches = available.filter(meal => {
      const name = normalizeVoiceText(meal?.name || '');
      return name.length >= 2 && text.includes(name);
    });
    if (matches.length === 1) return { type: 'log-saved-meal', mealId: String(matches[0]._id), mealName: matches[0].name };
    if (matches.length > 1) return { type: 'clarify', candidates: matches.map(meal => meal.name), message: `Which saved meal should I log: ${matches.map(meal => meal.name).join(', ')}?` };
    if (!available.length) return { type: 'log-saved-meal', requiresLookup: true };
    if (available.length === 1) return { type: 'log-saved-meal', mealId: String(available[0]._id), mealName: available[0].name };
    return { type: 'clarify', candidates: available.slice(0, 8).map(meal => meal.name), message: `Which saved meal should I log today? ${available.slice(0, 8).map(meal => meal.name).join(', ')}` };
  }
  if (includesAny(text, ['احفظ الوجبة', 'احفظ وجبتي', 'احفظ الوجبه', 'احفظ وجبتي دي', 'سيف الوجبة', 'سيف الوجبه', 'اعملها save', 'اعملها سيف', 'اعمل سيف', 'اعمل save', 'احفظها', 'سيفها', 'خزنها', 'خزن الوجبه', 'خزن الوجبة', 'خزن وجبتي', 'save my meal', 'save this meal', 'save meal', 'save the meal', 'save it'])) return { type: 'save-meal' };
  if (includesAny(text, ['add a healthy meal to my cart', 'add healthy meal to cart', 'ضيف وجبه للسله', 'ضيف وجبة للسلة', 'حط وجبه في السله', 'حط وجبة في السلة'])) {
    return { type: 'add-recommended-meal', requiresConfirmation: true, message: 'I will find a real recommended menu meal. You will confirm before it is added to your cart.' };
  }
  if (includesAny(text, ['daily calories', 'my calories', 'calories today', 'سعراتي', 'سعرات النهارده', 'السعرات اللي اكلتها', 'السعرات اللي أكلتها', 'وريني السعرات'])) return { type: 'daily-calories' };
  if (includesAny(text, ['show my cart', 'open cart', 'my cart', 'السله', 'السلة', 'الكارت', 'عربة التسوق', 'وريني الكارت']) && !includesAny(text, ['add', 'put', 'include', 'remove', 'delete', 'take off', 'change', 'set', 'ضيف', 'اضف', 'حط', 'شيل', 'احذف', 'غير', 'عدل'])) return { type: 'cart' };
  if (includesAny(text, ['open my fitness profile', 'open profile', 'fitness profile', 'ملف اللياقه', 'ملف اللياقة', 'البروفايل', 'افتح ملفي'])) return { type: 'profile' };
  if (includesAny(text, ['recommend a meal', 'recommend me a meal', 'suitable for diabetes', 'meal for diabetes', 'رشحلي وجبه', 'رشحلي وجبة', 'رشح لي وجبه', 'رشح لي وجبة', 'اقترح وجبه', 'اقترح وجبة', 'وجبه مناسبه للسكر', 'وجبة مناسبة للسكر', 'وجبه مناسبه للضغط', 'وجبة مناسبة للضغط', 'وجبه مناسبه', 'وجبة مناسبة', 'مرضى الضغط', 'مرضى السكر', 'مرضى السكري'])) return { type: 'recommendations' };
  if (includesAny(text, ['calculate calories', 'calculate my meal', 'meal calories', 'احسبلي سعرات', 'احسب سعرات الوجبه', 'احسب سعرات الوجبة', 'سعرات الوجبه', 'سعرات الوجبة'])) return { type: 'meal-summary' };

  const namedOrder = parseNamedMenuOrder(rawText, meals);
  if (namedOrder) return namedOrder;

  let action = null;
  if (includesAny(text, ['remove', 'delete', 'take off', 'remove from', 'without', 'شيل', 'احذف', 'امسح', 'ازل', 'طلع', 'استغنى عن', 'مش عايز', 'مش عاوز', 'بلاش', 'احذفلي', 'شيلي'])) action = 'remove';
  else if (includesAny(text, ['change', 'set', 'update', 'make it', 'غير', 'عدل', 'خلي', 'بدل', 'قلل', 'زود'])) action = 'change';
  else if (includesAny(text, ['add', 'put', 'include', 'ضيف', 'اضف', 'أضف', 'حط', 'زود', 'زوّد', 'عايز', 'عاوز', 'نفسي', 'هات', 'جيب', 'ضيفلي', 'حطلي', 'i want', 'i need', 'give me'])) action = 'add';
  if (!action && /\d/.test(text) && matchIngredient(text, catalog).length) action = 'add'; // "فراخ ٢٠٠ جرام"
  if (!action) return { type: 'unknown', message: pick(rawText, 'مفهمتش الأمر. جرب تقول مثلا: ضيف ٢٠٠ جرام فراخ، أو وريني السلة، أو قولي مساعدة.', 'I could not identify that action. Try add, remove, or change an ingredient.') };

  const explicitCart = includesAny(text, ['cart', 'bag', 'basket', 'سله', 'سلة', 'كارت', 'عربة التسوق']); // 'سله' also covers للسلة / بالسلة
  const onShopPage = /^\/(menu|cart)/.test(options?.page || '');
  if ((explicitCart || onShopPage) && Array.isArray(meals) && meals.length) {
    const ranked = rankMeals(text, meals);
    const best = ranked[0];
    // Without a cart word (e.g. on the Menu page) only a clear meal-name match counts, so ingredient commands still work there.
    const usable = best && (explicitCart ? best.score >= 0.5 : best.hits >= 2 || best.score >= 1.5);
    if (usable) {
      // One shared word (e.g. just "chicken") is not enough to pick between several meals: ask.
      const top = best.hits === 1 ? ranked.filter(item => item.hits >= 1) : ranked.filter(item => item.score === best.score);
      if (top.length > 1) return { type: 'clarify', candidates: top.map(item => item.meal.name), message: pick(rawText, `تقصد انهي وجبة: ${top.map(item => item.meal.name).join('، ')}؟`, `Which menu meal did you mean: ${top.map(item => item.meal.name).join(', ')}?`) };
      if (action === 'change') return { type: 'clarify', message: pick(rawText, 'عشان تغيري كمية وجبة في السلة افتحي صفحة السلة وعدليها من هناك.', 'To change a menu item in your cart, open the Cart page and edit its quantity there. I will not change it automatically.') };
      // Adding to the cart runs right away; only removing asks first.
      return { type: 'menu-meal', action, mealId: String(best.meal._id), mealName: best.meal.name, quantity: spokenCount(text), requiresConfirmation: action === 'remove' };
    }
    if (explicitCart) {
      const near = ranked.filter(item => item.score > 0).slice(0, 3).map(item => item.meal.name);
      return { type: 'clarify', candidates: near, message: near.length
        ? pick(rawText, `مش متأكد انهي وجبة تقصد. تقصد: ${near.join('، ')}؟`, `I am not sure which meal you mean. Did you mean: ${near.join(', ')}?`)
        : pick(rawText, 'ملقتش وجبة بالاسم ده في المنيو. قولي اسمها زي ما هو مكتوب في المنيو.', 'I could not find a menu meal with that name. Say it as it appears on the Menu.') };
    }
  }

  const candidates = matchIngredient(text, catalog);
  if (!candidates.length) return { type: 'clarify', message: pick(rawText, 'مش لاقي المكون ده في قاعدة بيانات FITNESSO. قول اسمه زي ما هو مكتوب في القائمة.', 'I could not match that ingredient to an available item in the FITNESSO database. Please say its exact menu name.') };
  if (candidates.length > 1) return { type: 'clarify', candidates: candidates.map(x => x.name), message: pick(rawText, `تقصد انهي مكون: ${candidates.map(x => x.name).join('، ')}؟`, `Which ingredient did you mean: ${candidates.map(x => x.name).join(', ')}?`) };
  const ingredient = candidates[0];
  if (action === 'remove') return { type: 'ingredient', action, ingredientId: String(ingredient._id), ingredientName: ingredient.name };
  const quantity = parseQuantity(text, ingredient);
  if (!quantity) return { type: 'clarify', message: pick(rawText, `كام ${ingredient.name} أحط؟ قول الكمية بالجرام أو الكيلو أو عدد الحبات.`, `What quantity of ${ingredient.name} should I use? Please include grams, kilograms, or pieces.`) };
  if (quantity.error) return { type: 'clarify', message: quantity.message };
  if (!Number.isFinite(quantity.grams) || quantity.grams <= 0 || quantity.grams > 3000) return { type: 'clarify', message: pick(rawText, 'اختار كمية أكبر من صفر وأقل من ٣٠٠٠ جرام.', 'Please choose a quantity between 0 and 3000 grams.') };
  return { type: 'ingredient', action, ingredientId: String(ingredient._id), ingredientName: ingredient.name, grams: quantity.grams, quantityUnit: quantity.unit };
}

// ---------------------------------------------------------------------------
// Flexible phrasing layer. It runs only when the strict parser did not
// understand the sentence, so every command that worked before still works.
// ---------------------------------------------------------------------------
const STRONG_EDIT_WORDS = ['ضيف', 'اضف', 'حط', 'شيل', 'احذف', 'امسح', 'غير', 'عدل', 'زود', 'قلل', 'add', 'remove', 'delete', 'put', 'change'];

const NAV_TARGETS = [
  { path: '/custom-meal', ar: 'ابني وجبتك', en: 'Build a Meal', words: ['ابني وجبه', 'ابني وجبتي', 'اعمل وجبه', 'احضر وجبه', 'وجبه مخصصه', 'وجبه بنفسي', 'وجبتي الخاصه', 'بيلد ا ميل', 'بيلد ميل', 'build a meal', 'build my meal', 'custom meal', 'make a meal', 'create a meal', 'مكونات'] },
  { path: '/checkout', ar: 'الدفع', en: 'Checkout', words: ['checkout', 'check out', 'تشيك اوت', 'تشيكاوت', 'صفحه الدفع', 'اكمل الطلب', 'اتمم الشراء', 'اكمل الشراء', 'ادفع'] },
  { path: '/login', ar: 'تسجيل الدخول', en: 'Log in', words: ['تسجيل الدخول', 'سجل دخول', 'سجلي دخول', 'login', 'log in', 'sign in'] },
  { path: '/register', ar: 'إنشاء حساب', en: 'Sign up', words: ['حساب جديد', 'انشاء حساب', 'اعمل حساب', 'register', 'sign up', 'create account', 'create an account'] },
  { path: '/orders', ar: 'طلباتي', en: 'My Orders', words: ['طلباتي', 'اوردراتي', 'الطلبات', 'اوردراتي', 'طلباتي السابقه', 'تتبع الطلب', 'تتبع طلبي', 'my orders', 'orders', 'order history', 'track my order', 'ماي اوردرز', 'اوردرز', 'اخر طلب', 'اخر اوردر', 'حاله الطلب', 'فين طلبي', 'فين الاوردر'] },
  { path: '/recommendations', ar: 'اقتراحات الوجبات', en: 'Find My Meals', words: ['find my meals', 'اقتراحات الوجبات', 'صفحه الاقتراحات', 'صفحه الترشيحات'] },
  { path: '/nutrition', ar: 'التغذية', en: 'Nutrition', words: ['التغذيه', 'صفحه التغذيه', 'تتبع التغذيه', 'سجل الاكل', 'nutrition', 'nutrition log', 'food log', 'meal log'] },
  { path: '/dashboard', ar: 'لوحة التحكم', en: 'Dashboard', words: ['داشبورد', 'الداشبورد', 'لوحه التحكم', 'حسابي', 'صفحتي', 'dashboard', 'my account', 'my dashboard', 'ماي اكونت', 'اكونتي'] },
  { path: '/admin', ar: 'لوحة الإدارة', en: 'Admin', words: ['ادمن', 'الادمن', 'لوحه الادمن', 'لوحه الاداره', 'admin'] },
  { path: '/menu', ar: 'القائمة', en: 'Menu', words: ['منيو', 'المنيو', 'القايمه', 'قايمه الطعام', 'قائمه الطعام', 'قائمه الوجبات', 'الوجبات الجاهزه', 'مينيو', 'menu', 'meal list', 'what meals do you have', 'available meals'] },
  { path: '/cart', ar: 'السلة', en: 'Cart', words: ['سله', 'السله', 'كارت', 'الكارت', 'عربه', 'عربه التسوق', 'cart', 'basket', 'shopping bag', 'my bag'] },
  { path: '/about', ar: 'قصتنا', en: 'Our Story', words: ['قصتنا', 'عنا', 'من نحن', 'about', 'our story', 'about us'] },
  { path: '/', ar: 'الرئيسية', en: 'Home', words: ['الرئيسيه', 'الصفحه الرئيسيه', 'الصفحه الاولي', 'الهوم', 'home', 'home page', 'main page', 'start page'] },
];

const HELP_ARABIC = 'تقدر تقولي بأي صيغة، أمثلة: «ضيف ٢٠٠ جرام فراخ» أو «عايز رز ١٠٠ جرام» أو «شيل الطماطم» · «وريني السلة» أو «وديني للطلبات» أو «افتح المنيو» · «اكلت كام سعرة النهارده؟» · «احفظ الوجبة» · «رشحلي وجبة» · «وزني ٦٠».';
const HELP_ENGLISH = 'Say it your own way. Examples: "add 200 grams chicken", "I want 100g rice", "remove tomato", "show my cart", "take me to my orders", "how many calories did I eat today", "save the meal", "recommend a meal".';

// "اطلب" / "اعمل اوردر" / "place my order": always ends in a confirmation step, never an instant order.
const ORDER_INTENT = /(?:^|\s)(?:و|ف)?(?:اطلب|اطلبلي|اطلبه|اطلبها|اوردر)(?:\s|$)|(?:اعمل|اعملي|عمل|سوي)\s*(?:ال)?(?:اوردر|طلب)|(?:تاكيد|تأكيد|اتمام|اتمم|كمل|خلص|ثبت|اعتمد|اكد)\s*(?:ال)?(?:اوردر|طلب|شراء)|place\s+(?:my\s+|the\s+|an\s+)?order|order\s+(?:it|this|now|please)|order\s+(?!history\b|status\b|tracking\b)[a-zA-Z0-9؀-ۿ&'-]+|make\s+(?:an?\s+|the\s+)?order|(?:i\s+want\s+to|let me|i\s*d like to)\s+order|buy\s+(?:it|this|now)/;

function findNavTarget(text) {
  const base = fold(text);
  // "للطلبات" / "لسلة" / "بالمنيو": also try the sentence with the attached ل/ب prefix removed.
  const stripped = base.split(' ').map(word => (word.startsWith('لل') ? `ال${word.slice(2)}` : /^[لب]/.test(word) && word.length > 3 ? word.slice(1) : word)).join(' ');
  for (const variant of [base, stripped]) {
    const folded = ` ${variant} `;
    for (const target of NAV_TARGETS) {
      if (target.words.some(word => {
        const key = fold(word);
        // Whole-word match for short single words such as "home" or "عنا".
        return key.includes(' ') || key.length > 4 ? folded.includes(key) : folded.includes(` ${key} `) || folded.includes(` ال${key} `);
      })) return target;
    }
  }
  return null;
}

// "add my meal to the bag": only on the Build a Meal page, and only when the sentence is about the whole meal
// (no grams, so it is never mistaken for adding one ingredient).
export function parseAddBuiltMealToBag(rawText = '', page = '') {
  if (!String(page).startsWith('/custom-meal')) return null;
  const text = normalizeVoiceText(rawText);
  if (!text || /\d/.test(text)) return null;
  const f = fold(text);
  const bag = /(?:سله|كارت|عربه التسوق|cart|bag|basket)/.test(f);
  const meal = /(?:وجبتي|الوجبه|وجبه|my meal|this meal|the meal|my bowl|this bowl)/.test(f);
  const add = /(?:ضيف|اضف|حط|ضيفي|حطي|add|put|send)/.test(f);
  if (bag && meal && add) return { type: 'custom-cart-add' };
  return null;
}

export function hasOrderIntent(rawText = '') {
  const f = fold(normalizeVoiceText(rawText));
  return ORDER_INTENT.test(f) && !/(?:طلباتي|اوردراتي|my orders|orders)/.test(f);
}

// "open / edit my saved meal": loads a meal saved in Build a Meal back into the builder.
export function parseLoadSavedMeal(rawText = '') {
  const text = normalizeVoiceText(rawText);
  if (!text || /\d/.test(text)) return null;
  const f = fold(text);
  const verb = /(?:^|\s)(?:افتح|حمل|هات|عدل|اعدل|عدلي|غير|غيري|load|open|edit|change|modify)(?:\s|$)/.test(f);
  const noun = /(?:وجبتي|الوجبه اللي (?:عملتها|حفظتها|بنيتها)|وجبتي المحفوظه|الوجبه المحفوظه|my saved meal|my custom meal|my meal|my bowl|saved meal)/.test(f);
  const addRemove = /(?:ضيف|اضف|حط|شيل|احذف|امسح|زود|قلل|add|remove|delete|put)/.test(f);
  if (!(verb && noun) || addRemove) return null;
  return { type: 'load-saved-meal-builder', hint: text };
}

export function parseFlexibleIntent(rawText = '') {
  const text = normalizeVoiceText(rawText);
  if (!text) return null;
  const f = fold(text);
  const has = list => includesAny(text, list);
  const arabic = /[\u0600-\u06FF]/.test(String(rawText));
  const strongEdit = STRONG_EDIT_WORDS.some(word => new RegExp(`(?:^|\\s)${fold(word)}`).test(f));

  if (has(['مساعده', 'ساعدني', 'help', 'اقول ايه', 'اقدر اقول', 'ممكن اقول', 'بتعمل ايه', 'تقدر تعمل ايه', 'اوامر', 'what can you do', 'what can i say', 'commands'])) {
    return { type: 'clarify', message: arabic ? HELP_ARABIC : HELP_ENGLISH };
  }
  if (strongEdit) return null;

  const calorieWord = /(?:سعر|سعره|سعرات|كالور|كالوري|كالوريز|calor|kcal)/.test(f);
  const dayWord = /(?:النهارده|انهارده|اليوم|الليله|today|باقي|باقيلي|فاضل|فاضلي|اكلت|كليت|استهلكت|صرفت|consumed|left|remaining|eaten|ate)/.test(f);
  const mealWord = /(?:وجبه|وجبتي|الوجبه|meal|bowl|طبق)/.test(f);
  const macroWord = /(?:بروتين|كارب|كربوهيدرات|دهون|ماكروز|ماكرو|protein|carb|fat|macro)/.test(f);
  if (calorieWord && dayWord && !(mealWord && !/(?:اكلت|كليت|النهارده|today)/.test(f))) return { type: 'daily-calories' };
  if ((calorieWord || macroWord) && mealWord) return { type: 'meal-summary' };
  if (calorieWord && !mealWord) return { type: 'daily-calories' };

  if (has(['احفظ', 'خزن', 'سيف', 'save'])) return { type: 'save-meal' };
  if (has(['رشح', 'اقترح', 'اقتراح', 'نصحني', 'انصحني', 'ايه الاكل المناسب', 'اكل مناسب', 'recommend', 'suggest'])) return { type: 'recommendations' };

  if (ORDER_INTENT.test(f) && !/(?:طلباتي|اوردراتي|my orders|orders)/.test(f)) {
    const online = /(?:اونلاين|اون لاين|online|visa|فيزا|كارت ائتمان|credit card|بالكارت|بالفيزا)/.test(f);
    return { type: 'place-order', paymentMethod: online ? 'Simulated Online Payment' : 'Cash on Delivery', requiresConfirmation: true };
  }
  const target = findNavTarget(rawText);
  if (target) return { type: 'navigate', path: target.path, label: arabic ? target.ar : target.en, message: arabic ? `تمام، فتحتلك ${target.ar}.` : `Opened ${target.en}.` };
  return null;
}

export function parseVoiceCommands(rawText = '', catalog = [], meals = [], savedMeals = [], options = {}) {
  const addBuilt = parseAddBuiltMealToBag(rawText, options?.page);
  if (addBuilt) return addBuilt;
  const loadSaved = parseLoadSavedMeal(rawText);
  if (loadSaved && !isResetTodayIntent(normalizeVoiceText(rawText))) return loadSaved;
  const strict = parseVoiceCommandsStrict(rawText, catalog, meals, savedMeals, options);
  const retriable = strict.type === 'unknown' || (strict.type === 'clarify' && !strict.candidates && /ingredient|المكون/.test(strict.message || ''));
  if (!retriable) return strict;
  return parseFlexibleIntent(rawText) || strict;
}
