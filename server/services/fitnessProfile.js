import { z } from 'zod';
import { FitnessProfile } from '../models/index.js';
import { calculateNutrition } from './nutrition.js';

const measurement = (min, max) => z.union([z.number(), z.string().trim().min(1)]).pipe(z.coerce.number().finite().min(min).max(max));
const conditions = z.enum(['diabetes', 'hypertension', 'high_cholesterol', 'food_allergies']);
export const visibleHealthConditions = values => (values || []).filter(key => conditions.safeParse(key).success);
const labels = z.array(z.string().trim().min(1).max(200)).max(100);
const operation = values => z.object({ action: z.enum(['add', 'remove', 'replace']), values });
const profileInput = z.object({
  age: measurement(18, 100).refine(Number.isInteger), height: measurement(100, 250), weight: measurement(30, 350),
  sex: z.enum(['female', 'male', 'unspecified']),
  activity: z.enum(['sedentary', 'light', 'moderately', 'very', 'extra']),
  goal: z.enum(['lose', 'maintain', 'gain', 'healthy']),
  mealsPerDay: measurement(1, 6).refine(Number.isInteger), mealsPerDayDelta: z.union([z.literal(-1), z.literal(1)]),
  preferences: labels, allergies: labels, avoid: labels,
  healthConditions: z.array(conditions).max(7),
  allergiesOperation: operation(labels), healthConditionOperation: operation(z.array(conditions).max(7)),
  dietPlanImage: z.string().max(950000).regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/).nullable(),
}).partial();

const error = (message, status = 400) => Object.assign(new Error(message), { status, profileMessage: true });
const required = ['age', 'height', 'weight'];

function applyOperation(values, change) {
  if (change.action === 'replace') return [...new Set(change.values)];
  const byName = new Map(values.map(value => [value.toLowerCase(), value]));
  for (const value of change.values) {
    if (change.action === 'remove') byName.delete(value.toLowerCase());
    else byName.set(value.toLowerCase(), value);
  }
  return [...byName.values()];
}

export async function updateFitnessProfile(user, body) {
  const parsed = profileInput.safeParse(body);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map(issue => issue.path[0]).filter(Boolean))];
    throw error(fields.length ? `Check these profile fields: ${fields.join(', ')}.` : 'Enter valid profile information.');
  }
  const { mealsPerDayDelta, allergiesOperation, healthConditionOperation, ...changes } = parsed.data;
  if (!Object.keys(parsed.data).length) throw error('Enter at least one profile change.');
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await FitnessProfile.findOne({ user }).lean();
    const fields = { ...changes };
    if (mealsPerDayDelta) {
      fields.mealsPerDay = (fields.mealsPerDay ?? current?.mealsPerDay ?? 3) + mealsPerDayDelta;
      if (fields.mealsPerDay < 1 || fields.mealsPerDay > 6) throw error('Meals per day must be between 1 and 6.');
    }
    if (allergiesOperation) fields.allergies = applyOperation(fields.allergies ?? current?.allergies ?? [], allergiesOperation);
    if (healthConditionOperation) fields.healthConditions = applyOperation(visibleHealthConditions(fields.healthConditions ?? current?.healthConditions), healthConditionOperation);
    if (fields.healthConditions) {
      const archived = (current?.healthConditions ?? []).filter(key => !conditions.safeParse(key).success);
      fields.healthConditions = [...new Set([...visibleHealthConditions(fields.healthConditions), ...archived])];
    }
    const merged = { ...current, ...fields };
    if (required.every(key => profileInput.shape[key].safeParse(merged[key]).success && merged[key] != null)) {
      const targets = calculateNutrition({ sex: 'unspecified', activity: 'moderately', goal: 'healthy', ...merged, calorieTarget: undefined });
      Object.assign(fields, { calorieTarget: targets.calories, bmr: targets.bmr, tdee: targets.tdee,
        proteinTarget: targets.protein, carbsTarget: targets.carbs, fatTarget: targets.fat });
    }
    if (!current) {
      try { return await FitnessProfile.create({ user, ...fields }); }
      catch (err) { if (err.code !== 11000) throw err; }
      continue;
    }
    const updated = await FitnessProfile.findOneAndUpdate({ _id: current._id, updatedAt: current.updatedAt ?? null },
      { $set: fields }, { new: true, runValidators: true });
    if (updated) return updated;
  }
  throw error('The profile changed during this update. Try again.', 409);
}
