const NON_NEGATIVE_FIELDS = new Set([
  'age', 'height', 'weight', 'calories', 'calorieTarget', 'caloriesPer100g',
  'proteinPer100g', 'carbsPer100g', 'fatPer100g', 'pricePerGram', 'gramsPerPiece',
  'sugarPer100g', 'addedSugarPer100g', 'sodiumPer100g', 'fiberPer100g', 'saturatedFatPer100g',
  'protein', 'carbs', 'fat', 'fiber', 'sugar', 'addedSugar', 'sodium', 'saturatedFat',
  'grams', 'quantity', 'price', 'costPrice', 'bmr', 'tdee', 'proteinTarget', 'carbsTarget',
  'fatTarget', 'mealsPerDay', 'prepTime', 'subtotal', 'deliveryFee', 'total', 'unitPrice',
  'unitCost', 'amount', 'maxCalories', 'minProtein',
]);

export function findNegativeNumericInput(value, path = 'body') {
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const issue = findNegativeNumericInput(value[index], `${path}[${index}]`);
      if (issue) return issue;
    }
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (NON_NEGATIVE_FIELDS.has(key) && child !== null && child !== undefined && child !== '') {
      const number = typeof child === 'number' || typeof child === 'string' ? Number(child) : NaN;
      if (!Number.isFinite(number) || number < 0) return { field: childPath };
    }
    if (child && typeof child === 'object') {
      const issue = findNegativeNumericInput(child, childPath);
      if (issue) return issue;
    }
  }
  return null;
}

export function rejectNegativeNumericInputs(req, res, next) {
  const issue = findNegativeNumericInput(req.body) || findNegativeNumericInput(req.query, 'query');
  if (issue) return res.status(400).json({ message: 'Please enter valid numbers. Values cannot be negative or non-finite.' });
  return next();
}
