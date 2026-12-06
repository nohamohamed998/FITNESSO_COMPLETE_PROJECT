import '../config/env.js';import mongoose from 'mongoose';import bcrypt from 'bcryptjs';import {connectDB} from '../config/db.js';import {User,Category,Meal,Ingredient} from '../models/index.js';
import { freshJuices, mangoMenuFields, menuCategoryByName, menuCategoryNames, menuPhoto, slugifyMenuName } from './menuCatalog.js';
const names=['Grilled Chicken Protein Bowl','Salmon Brown Rice Bowl','Lean Beef Power Bowl','Turkey Avocado Wrap','Chicken Caesar Salad','Egg White Breakfast Bowl','Greek Yogurt Protein Bowl','Tuna Quinoa Salad','Protein Oatmeal','Berry Protein Smoothie','Grilled Chicken Sweet Potato','Healthy Chicken Pasta','Shrimp Protein Bowl','Mediterranean Chickpea Salad','Banana Peanut Butter Protein Shake','Turkey Rice Meal Prep','Cottage Cheese Breakfast Bowl','Grilled Salmon Avocado Bowl','Healthy Beef Burrito Bowl','Mango Protein Smoothie','Chicken Pesto Bowl','Quinoa Vegetable Bowl','Protein Pancakes','Grilled Chicken Sandwich','Healthy Beef Burger','Avocado Egg Toast','Chicken Fajita Bowl','Lentil Power Bowl','Tuna Avocado Sandwich','Strawberry Protein Smoothie','Teriyaki Chicken Rice Bowl','Roasted Veggie Couscous','Herb Lemon Cod Plate','Tofu Sesame Noodle Bowl','Turkey Meatball Marinara','Spinach Feta Omelette','Apple Cinnamon Overnight Oats','Crispy Chickpea Snack Box','Pineapple Green Smoothie','Dark Chocolate Chia Pudding'];
await connectDB();
for (const name of menuCategoryNames) await Category.updateOne({ name }, { $setOnInsert: { name, slug: slugifyMenuName(name) } }, { upsert: true });
const cats = new Map((await Category.find()).map(category => [category.name, category]));
for(let i=0;i<names.length;i++){const name=names[i];const category=cats.get(menuCategoryByName.get(name));const vegetarian=/Chickpea|Quinoa Vegetable|Tofu|Lentil|Overnight Oats|Chia Pudding|Veggie/.test(names[i]);const protein=vegetarian?12+(i%12):25+(i%20);const calories=320+(i*37)%390;const slug=slugifyMenuName(name);const meal={name,slug,description:`A freshly prepared ${names[i].toLowerCase()} made with quality ingredients and balanced flavor.`,image:menuPhoto(name),ingredients:vegetarian?['Seasonal vegetables','Whole grains','Olive oil','Fresh herbs']:['Lean protein','Brown rice','Seasonal vegetables','Olive oil','Fresh herbs'],price:Math.round(145+(i*19)%155),nutrition:{calories,protein,carbs:28+(i*7)%48,fat:8+(i*3)%18,fiber:4+(i%7)},servingSize:'1 bowl (350g)',prepTime:10+(i%5)*5,category:category._id,categoryName:category.name,dietaryTags:vegetarian?['Vegetarian','Balanced']:['High Protein','Balanced'],allergens:i%6===0?['Dairy']:[],available:true,bestseller:i<8,featured:i<12,mealType:i%4===0?'breakfast':i%4===1?'lunch':i%4===2?'dinner':'snack'};if(name==='Mango Protein Smoothie')Object.assign(meal,mangoMenuFields);await Meal.updateOne({slug},{$setOnInsert:meal},{upsert:true});}
for (const juice of freshJuices) {
  const category = cats.get(menuCategoryByName.get(juice.name));
  const slug = slugifyMenuName(juice.name);
  await Meal.updateOne({ slug }, { $setOnInsert: {
    ...juice, slug, category: category._id, categoryName: category.name, image: menuPhoto(juice.name),
    servingSize: '1 glass', mealType: 'snack', available: true,
  } }, { upsert: true });
}
const ingredientSeeds=[
['Lettuce',15,1.4,2.9,0.2],['Chicken breast (cooked)',165,31,0,3.6],['Carrot',41,0.9,9.6,0.2],['Cucumber',15,0.7,3.6,0.1],['Tomato',18,0.9,3.9,0.2],['Brown rice (cooked)',123,2.7,25.6,1],['Egg',143,12.6,0.7,9.5],['Salmon (cooked)',206,22.1,0,12.4],['Avocado',160,2,8.5,14.7],['Olive oil',884,0,0,100],['Broccoli',34,2.8,6.6,0.4],['Greek yogurt (plain)',97,9,3.9,5],['Oats (dry)',389,16.9,66.3,6.9],['Banana',89,1.1,22.8,0.3],['Spinach',23,2.9,3.6,0.4]];
const priceMap={'Lettuce':0.12,'Chicken breast (cooked)':0.40,'Carrot':0.10,'Cucumber':0.12,'Tomato':0.12,'Brown rice (cooked)':0.10,'Egg':0.20,'Salmon (cooked)':0.65,'Avocado':0.35,'Olive oil':0.55,'Broccoli':0.18,'Greek yogurt (plain)':0.24,'Oats (dry)':0.13,'Banana':0.12,'Spinach':0.16};
// Curated food photography URLs; images are optional and the UI has a bundled fallback.
// Existing administrator-uploaded/entered images are never overwritten.
const ingredientImages={
 'Lettuce':'photo-1512621776951-a57141f2eefd',
 'Chicken breast (cooked)':'photo-1532550907401-a500c9a57435',
 'Carrot':'photo-1447175008436-054170c2e979',
 'Cucumber':'photo-1512621776951-a57141f2eefd',
 'Tomato':'photo-1546470427-e5b89e3dddc8',
 'Brown rice (cooked)':'photo-1512058564366-18510be2db19',
 'Egg':'photo-1518569656558-1f25e69d93d7',
 'Salmon (cooked)':'photo-1467003909585-2f8a72700288',
 'Avocado':'photo-1523049673857-eb18f1d7b578',
 'Olive oil':'photo-1474979266404-7eaacbcd87c5',
 'Broccoli':'photo-1459411621453-7b03977f4bfc',
 'Greek yogurt (plain)':'photo-1488477181946-6428a0291777',
 'Oats (dry)':'photo-1517673400267-0251440c45dc',
 'Banana':'photo-1571771894821-ce9b6c11b08e',
 'Spinach':'photo-1512621776951-a57141f2eefd'};
for(const [name,caloriesPer100g,proteinPer100g,carbsPer100g,fatPer100g] of ingredientSeeds){
 const image=name==='Tomato'?'/ingredients/tomato.svg':ingredientImages[name]?`https://images.unsplash.com/${ingredientImages[name]}?auto=format&fit=crop&w=620&q=80`:'';
 await Ingredient.updateOne({name},{$setOnInsert:{name,caloriesPer100g,proteinPer100g,carbsPer100g,fatPer100g,pricePerGram:priceMap[name],image,preparationState:name.includes('(cooked)')?'cooked':name.includes('(dry)')?'dry':'as listed',available:true}},{upsert:true});
 if(image)await Ingredient.updateOne({name,$or:[{image:{$exists:false}},{image:''},{image:null},...(name==='Tomato'?[{image:/photo-1546470427-e5b89e3dddc8/}]:[])]},{$set:{image}});
}
// Backfill missing prices only. Never overwrite an administrator's existing prices.
for(const [name,pricePerGram] of Object.entries(priceMap))await Ingredient.updateOne({name,$or:[{pricePerGram:{$exists:false}},{pricePerGram:null}]},{$set:{pricePerGram}});
const email=process.env.ADMIN_EMAIL;const password=process.env.ADMIN_PASSWORD;if(email&&password&&!await User.exists({email:email.toLowerCase()})){await User.create({name:'FITNESSO Admin',email:email.toLowerCase(),password:await bcrypt.hash(password,12),role:'admin'});console.log(`Admin created: ${email}`);}console.log(`Seed complete: ${names.length} meals, ${categories.length} categories.`);await mongoose.disconnect();
