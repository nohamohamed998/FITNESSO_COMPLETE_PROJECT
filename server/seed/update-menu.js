import '../config/env.js';
import mongoose from 'mongoose';
import { access, writeFile } from 'node:fs/promises';
import { connectDB } from '../config/db.js';
import { Category, Meal } from '../models/index.js';
import { freshJuices, mangoMenuFields, menuCategoryByName, menuCategoryNames, menuPhoto, slugifyMenuName } from './menuCatalog.js';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const backup = args.find(value => value.startsWith('--backup='))?.slice('--backup='.length);
if (apply && !backup) throw new Error('Supply a new backup file with --backup=<path>.');

function catalogFields(name, categories) {
  const categoryName = menuCategoryByName.get(name);
  return { category: categories.get(categoryName)._id, categoryName, image: menuPhoto(name) };
}

try {
  for (const name of menuCategoryByName.keys()) {
    await access(new URL(`../../client/public${menuPhoto(name)}`, import.meta.url));
  }
  await connectDB();
  const categories = new Map((await Category.find({ name: { $in: menuCategoryNames } }).lean()).map(category => [category.name, category]));
  for (const name of menuCategoryNames) {
    if (!categories.has(name)) throw new Error(`Missing category: ${name}`);
  }
  const knownNames = [...menuCategoryByName.keys()];
  const seedSlugs = knownNames.map(slugifyMenuName);
  const candidates = await Meal.find({ $or: [
    { slug: { $in: seedSlugs } }, { name: 'Healthy Chichen Burger' },
  ] }).lean();
  const existing = candidates.filter(meal => menuCategoryByName.has(meal.name));
  const fresh = freshJuices.filter(juice => !existing.some(meal => meal.slug === slugifyMenuName(juice.name)));
  const updates = existing.flatMap(meal => {
    const fields = catalogFields(meal.name, categories);
    const oldStock = /^https:\/\/images\.unsplash\.com\/photo-(?:1546069901-ba9599a7e63c|1512621776951-a57141f2eefd|1547592180-85f173990554)\?/.test(meal.image || '');
    const wrongBurgerPhoto = meal.name === 'Healthy Chichen Burger' && meal.image?.includes('chicken-caesar-wrap-2.jpg');
    if (meal.image && !oldStock && !wrongBurgerPhoto) delete fields.image;
    if (meal.name === 'Mango Protein Smoothie') {
      const aliases = [...new Set([...(meal.aliases || []), ...mangoMenuFields.aliases])];
      if (aliases.length !== (meal.aliases || []).length) fields.aliases = aliases;
      if (meal.ingredients?.includes('Lean protein') && meal.ingredients.includes('Brown rice')) {
        fields.description = mangoMenuFields.description;
        fields.ingredients = mangoMenuFields.ingredients;
        fields.allergens = mangoMenuFields.allergens;
      }
    }
    if (Object.entries(fields).every(([key, value]) => String(meal[key]) === String(value))) return [];
    return [{ meal, fields }];
  });

  console.log(`${updates.length} existing dishes to update, ${fresh.length} juices to add.`);
  if (apply && (updates.length || fresh.length)) {
    await writeFile(backup, JSON.stringify({
      updated: updates.map(({ meal, fields }) => ({ _id: meal._id, slug: meal.slug,
        previousFields: Object.fromEntries(Object.keys(fields).map(key => [key, meal[key] ?? null])) })),
      newSlugs: fresh.map(juice => slugifyMenuName(juice.name)),
    }, null, 2), { flag: 'wx' });
    const operations = updates.map(({ meal, fields }) => ({ updateOne: {
      filter: { _id: meal._id, updatedAt: meal.updatedAt }, update: { $set: fields },
    } }));
    for (const juice of fresh) {
      const slug = slugifyMenuName(juice.name);
      operations.push({ updateOne: {
        filter: { slug },
        update: { $setOnInsert: { ...juice, ...catalogFields(juice.name, categories), slug, servingSize: '1 glass', mealType: 'snack', available: true } },
        upsert: true,
      } });
    }
    const result = await Meal.bulkWrite(operations);
    console.log(`Updated ${result.modifiedCount}, added ${result.upsertedCount}.`);
    if (result.modifiedCount !== updates.length || result.upsertedCount !== fresh.length) {
      throw new Error('The menu changed during the update. Run again in preview mode to review remaining changes.');
    }
  }
} finally {
  await mongoose.disconnect();
}
