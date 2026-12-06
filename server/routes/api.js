import { updateFitnessProfile, visibleHealthConditions } from '../services/fitnessProfile.js';
import {getAIInsights} from '../services/aiBridge.js';
import {conditionGuide} from '../services/conditionGuide.js';
import {Router} from 'express';import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import mongoose from 'mongoose';import {z} from 'zod';import {User,FitnessProfile,Category,Meal,Cart,Order,Transaction,NutritionLog,MealPlan,Ingredient,CustomMeal} from '../models/index.js';import {protect,adminOnly} from '../middleware/auth.js';import {priceCartCustomItems,sameCustomMeal} from '../services/cartCustom.js';import {parseIngredient} from '../services/ingredients.js';import {asyncRoute} from '../middleware/asyncRoute.js';import {slugify,escapeRegex,parseCategoryInput} from '../services/categories.js';import {calculateNutrition,scoreMeal,sumNutritionRecords,consumedOrdersAfterReset,calculateDailyBudget} from '../services/nutrition.js';import {revenueTotals,todayFulfilled,paymentTotals,todayCollected,recognizedAt,fulfillmentStatuses} from '../services/adminRevenue.js';
import {resolveLocalDay,nutritionLogsForLocalDay} from '../services/localDay.js';
const r=Router();const tokenFor=u=>jwt.sign({id:u._id},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||'7d'});const safeUser=u=>({_id:u._id,name:u.name,email:u.email,role:u.role,phone:u.phone});
r.post('/auth/register',asyncRoute(async(req,res)=>{const s=z.object({name:z.string().min(2),email:z.string().email(),password:z.string().min(8),phone:z.string().optional()}).parse(req.body);if(await User.exists({email:s.email.toLowerCase()}))return res.status(400).json({message:'Unable to create your account. Please check your information and try again.'});const user=await User.create({...s,email:s.email.toLowerCase(),password:await bcrypt.hash(s.password,12)});res.status(201).json({token:tokenFor(user),user:safeUser(user)});}));
r.post('/auth/login',asyncRoute(async(req,res)=>{const {email,password}=req.body||{};const normalizedEmail=String(email||'').trim().toLowerCase();if(!global.dbReady)return res.status(503).json({message:'Something went wrong. Please try again later.'});const user=await User.findOne({email:normalizedEmail}).select('+password');if(!user||!user.isActive||!await bcrypt.compare(String(password||''),user.password||''))return res.status(401).json({message:'Invalid email or password'});res.json({token:tokenFor(user),user:safeUser(user)});}));r.get('/auth/me',protect,(req,res)=>res.json({user:safeUser(req.user)}));
const validId=id=>mongoose.isValidObjectId(id);

const mealInput=z.object({name:z.string().trim().min(2),description:z.string().optional(),image:z.string().optional(),price:z.coerce.number().finite().min(0),costPrice:z.coerce.number().finite().min(0).default(0),categoryName:z.string().optional(),category:z.string().optional().nullable(),ingredients:z.array(z.string()).optional(),aliases:z.array(z.string().trim().min(1).max(100)).max(30).optional(),nutrition:z.object({calories:z.coerce.number().finite().min(0).default(0),protein:z.coerce.number().finite().min(0).default(0),carbs:z.coerce.number().finite().min(0).default(0),fat:z.coerce.number().finite().min(0).default(0),fiber:z.coerce.number().finite().min(0).nullable().optional(),sugar:z.coerce.number().finite().min(0).nullable().optional(),addedSugar:z.coerce.number().finite().min(0).nullable().optional(),sodium:z.coerce.number().finite().min(0).nullable().optional(),saturatedFat:z.coerce.number().finite().min(0).nullable().optional()}).optional(),servingSize:z.string().optional(),mealType:z.string().optional(),available:z.boolean().optional(),dietaryTags:z.array(z.string()).optional(),allergens:z.array(z.string()).optional()});
const ingredientBody=(body,opts)=>{const r=parseIngredient(body,opts);if(!r.ok)throw Object.assign(new Error(r.message),{status:400});return r.data;};
const rounded=x=>Math.round((x+Number.EPSILON)*10)/10;
async function buildCustomMeal(data,user){const input=z.object({name:z.string().trim().min(2).max(100),items:z.array(z.object({ingredientId:z.string(),grams:z.coerce.number().finite().positive().max(3000)})).min(1).max(30)}).parse(data);if(input.items.some(i=>!validId(i.ingredientId)))throw Object.assign(new Error('Invalid ingredient ID'),{status:400});const entries=await Ingredient.find({_id:{$in:input.items.map(i=>i.ingredientId)},available:true});const byId=new Map(entries.map(i=>[String(i._id),i]));if(input.items.some(i=>!byId.has(i.ingredientId)))throw Object.assign(new Error('Ingredient unavailable'),{status:400});const ingredients=input.items.map(i=>{const x=byId.get(i.ingredientId),ratio=i.grams/100;return {ingredient:x._id,name:x.name,grams:i.grams,nutrition:{calories:rounded(x.caloriesPer100g*ratio),protein:rounded(x.proteinPer100g*ratio),carbs:rounded(x.carbsPer100g*ratio),fat:rounded(x.fatPer100g*ratio)}}});const nutrition=Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,rounded(ingredients.reduce((sum,i)=>sum+i.nutrition[k],0))]));return {user,name:input.name,ingredients,nutrition};}

// Custom meal orders: all amounts are recomputed from current database records.
import { calculateCustomOrder } from '../services/customOrders.js';
const customOrderInput=z.object({name:z.string().trim().min(2).max(100),items:z.array(z.object({ingredientId:z.string(),grams:z.number().finite().positive().max(3000)})).min(1).max(30)});
r.post('/custom-orders',protect,asyncRoute(async(req,res)=>{
 const input=customOrderInput.parse(req.body);
 const key=String(req.headers['idempotency-key']||'');
 if(!/^[a-zA-Z0-9_-]{16,100}$/.test(key))return res.status(400).json({message:'Please review your meal and try again.'});
 const previous=await Order.findOne({user:req.user._id,orderType:'custom',idempotencyKey:key});
 if(previous)return res.status(200).json(previous);
 if(input.items.some(x=>!validId(x.ingredientId))||new Set(input.items.map(x=>x.ingredientId)).size!==input.items.length)return res.status(400).json({message:'Please review your meal and try again.'});
 const docs=await Ingredient.find({_id:{$in:input.items.map(x=>x.ingredientId)},available:true});
 if(docs.length!==input.items.length)return res.status(400).json({message:'Some ingredients are unavailable. Please review your meal.'});
 const values=calculateCustomOrder(input.items,docs);
 let order;
 try {
   order=await Order.create({user:req.user._id,orderType:'custom',idempotencyKey:key,customItems:values.items,items:[],nutrition:values.nutrition,subtotal:values.total,deliveryFee:0,total:values.total,status:'Ordered',statusHistory:[{status:'Ordered',by:req.user._id}],customer:{name:req.user.name}});
 } catch(error) {
   if(error.code!==11000)throw error;
   order=await Order.findOne({user:req.user._id,orderType:'custom',idempotencyKey:key});
   if(!order)throw error;
   return res.json(order);
 }
 res.status(201).json(order);
}));

// AI uses server-queried records, never user-supplied catalog/prices.
r.get('/ai/recommendations',protect,asyncRoute(async(req,res)=>{
 const [profile,budget,meals]=await Promise.all([FitnessProfile.findOne({user:req.user._id}).lean(),nutritionBudget(req.user._id),Meal.find({available:true}).lean()]);
 if(!profile?.calorieTarget)return res.status(409).json({message:'Complete your Fitness Profile first.'});
 try{res.set('Cache-Control','no-store');res.json(await getAIInsights('recommend',{profile:{...profile,healthConditions:visibleHealthConditions(profile.healthConditions)},remaining:budget?.availableAfterPlanned||budget?.remaining||{},meals}));}
 catch(error){
   console.error('[AI recommendations]',error?.name||'Error');
   const restricted = visibleHealthConditions(profile.healthConditions).length || ['allergies','avoid'].some(field => profile[field]?.length);
   const remaining = budget?.availableAfterPlanned?.calories ?? budget?.remaining?.calories;
   const recommendations = restricted || !(remaining > 0) ? [] : meals
     .filter(meal => Number.isFinite(meal.nutrition?.calories) && meal.nutrition.calories <= remaining)
     .map(meal => ({ mealId: String(meal._id), score: Math.min(100, Math.max(0, scoreMeal(meal, profile, remaining))), reason: 'Local ranking based on your remaining calories and profile preferences.' }))
     .sort((a,b) => b.score - a.score).slice(0, 12);
   res.json({ recommendations, fallback: true, notice: restricted
     ? 'Start the local AI service to see recommendations for your dietary restrictions.'
     : 'Showing local meal rankings while the AI service is unavailable.' });
 }
}));
r.post('/ai/analyze',protect,asyncRoute(async(req,res)=>{
 const input=z.object({items:z.array(z.object({ingredientId:z.string(),grams:z.number().finite().positive().max(3000)})).min(1).max(30)}).parse(req.body);
 if(new Set(input.items.map(i=>i.ingredientId)).size!==input.items.length||input.items.some(i=>!validId(i.ingredientId)))return res.status(400).json({message:'Please review your ingredients.'});
 const [profile,ingredients]=await Promise.all([FitnessProfile.findOne({user:req.user._id}).lean(),Ingredient.find({_id:{$in:input.items.map(i=>i.ingredientId)},available:true}).lean()]);
 if(!profile)return res.status(409).json({message:'Complete your Fitness Profile first.'});
 if(ingredients.length!==input.items.length)return res.status(400).json({message:'Some ingredients are unavailable.'});
 const [budget,catalog]=await Promise.all([nutritionBudget(req.user._id),Ingredient.find({available:true}).lean()]);
 try{res.json(await getAIInsights('analyze',{profile:{...profile,healthConditions:visibleHealthConditions(profile.healthConditions)},remaining:budget?.remaining||{},items:input.items,ingredients:catalog}));}
 catch(error){console.error('[AI service] request failed:',error?.name||'Error',error?.message||'unavailable');res.status(503).json({code:'ai_unavailable',message:'Personalized recommendations are not ready right now. You can still build and order your meal.'});}
}));
r.get('/ingredients',asyncRoute(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await Ingredient.find({available:true}).sort('name').lean());}));
r.post('/custom-meals',protect,asyncRoute(async(req,res)=>res.status(201).json(await CustomMeal.create(await buildCustomMeal(req.body,req.user._id)))));
r.get('/custom-meals',protect,asyncRoute(async(req,res)=>res.json(await CustomMeal.find({user:req.user._id}).sort({createdAt:-1}))));
r.post('/custom-meals/:id/log',protect,asyncRoute(async(req,res)=>{
 if(!validId(req.params.id))return res.status(400).json({message:'Please choose a valid saved meal.'});
 const meal=await CustomMeal.findOne({_id:req.params.id,user:req.user._id});
 if(!meal)return res.status(404).json({message:'Saved meal not found in your account.'});
 const input=z.object({quantity:z.coerce.number().finite().int().min(1).max(20).default(1),localDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),timezoneOffsetMinutes:z.coerce.number().int().min(-840).max(840).optional()}).parse(req.body||{});
 const day=requestLocalDay({body:input,query:{}});
 const saved=await persistNutritionLog({userId:req.user._id,name:meal.name,quantity:input.quantity,nutrition:meal.nutrition,day,key:idempotencyKey(req)});
 const budget=await nutritionBudget(req.user._id,day);
 res.status(saved.duplicate?200:201).json({log:saved.log,budget,duplicate:saved.duplicate});
}));
r.delete('/custom-meals/:id',protect,asyncRoute(async(req,res)=>{const result=await CustomMeal.deleteOne({_id:req.params.id,user:req.user._id});if(!result.deletedCount)return res.status(404).json({message:'Custom meal not found'});res.json({message:'Deleted'});}));
r.get('/favorites',protect,asyncRoute(async(req,res)=>{const user=await User.findById(req.user._id).populate('favorites');res.json((user.favorites||[]).filter(x=>x&&x.available));}));
r.put('/favorites/:id',protect,asyncRoute(async(req,res)=>{if(!validId(req.params.id)||!await Meal.exists({_id:req.params.id,available:true}))return res.status(404).json({message:'Meal not found'});await User.updateOne({_id:req.user._id},{$addToSet:{favorites:req.params.id}});res.json({saved:true});}));
r.delete('/favorites/:id',protect,asyncRoute(async(req,res)=>{if(!validId(req.params.id))return res.status(400).json({message:'Invalid selection'});await User.updateOne({_id:req.user._id},{$pull:{favorites:req.params.id}});res.json({saved:false});}));
r.get('/categories',asyncRoute(async(req,res)=>res.json(await Category.find().sort('name').lean())));
r.get('/meals',asyncRoute(async(req,res)=>{if(req.query.voiceCatalog==='1'){const all=await Meal.find({available:true}).select('_id name slug available aliases ingredients allergens categoryName').lean();res.set('Cache-Control','no-store');return res.json(all)}const q={available:true};if(req.query.category)q.categoryName=String(req.query.category);if(req.query.search)q.name={$regex:escapeRegex(String(req.query.search).slice(0,60)),$options:'i'};if(req.query.maxCalories)q['nutrition.calories']={$lte:Number(req.query.maxCalories)};if(req.query.minProtein)q['nutrition.protein']={$gte:Number(req.query.minProtein)};if(req.query.tag)q.dietaryTags=String(req.query.tag);const meals=await Meal.find(q).populate('category','name slug').limit(100).lean();res.json(meals);}));r.get('/meals/:id',asyncRoute(async(req,res)=>{const meal=mongoose.isValidObjectId(req.params.id)?await Meal.findById(req.params.id):await Meal.findOne({slug:req.params.id});if(!meal)return res.status(404).json({message:'Meal not found'});res.json(meal);}));
const saveFitnessProfile = asyncRoute(async (req, res) => {
  try { const saved = (await updateFitnessProfile(req.user._id, req.body)).toObject(); res.json({ ...saved, healthConditions: visibleHealthConditions(saved.healthConditions) }); }
  catch (error) {
    if (!error.profileMessage) throw error;
    res.status(error.status).json({ code: 'fitness_profile_validation', message: error.message });
  }
});
r.post('/fitness-profile', protect, saveFitnessProfile);
r.patch('/fitness-profile', protect, saveFitnessProfile);
r.get('/fitness-profile', protect, asyncRoute(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const profile = await FitnessProfile.findOne({ user: req.user._id }).lean();
  res.json(profile ? { ...profile, healthConditions: visibleHealthConditions(profile.healthConditions) } : null);
}));
r.post('/nutrition/calculate',asyncRoute(async(req,res)=>res.json(calculateNutrition(req.body))));
// The database owns the personalized budget; an order is counted as planned until consumed.
export async function nutritionBudget(userId, day = resolveLocalDay()){
 const profile=await FitnessProfile.findOne({user:userId}).lean();
 if(!profile)return null;
 // Repair stale derived targets from older profile records without altering the user's inputs.
 if(!Number.isFinite(Number(profile.calorieTarget))||Number(profile.calorieTarget)<=0){
  try{const calculated=calculateNutrition(profile);Object.assign(profile,{calorieTarget:calculated.calories,bmr:calculated.bmr,tdee:calculated.tdee,proteinTarget:calculated.protein,carbsTarget:calculated.carbs,fatTarget:calculated.fat});}
  catch{return null;}
 }
 const [logs,orders]=await Promise.all([NutritionLog.find(nutritionLogsForLocalDay(userId,day)).lean(),Order.find({user:userId,status:{$ne:'Cancelled'},$or:[{createdAt:{$gte:day.start,$lt:day.end},consumedAt:null},{consumedAt:{$gte:day.start,$lt:day.end}}]}).lean()]);
 const resetAt=profile.nutritionResetDateKey===day.localDateKey&&profile.nutritionResetAt?new Date(profile.nutritionResetAt):null;const consumedOrders=consumedOrdersAfterReset(orders,resetAt);const consumed=sumNutritionRecords([...logs,...consumedOrders]);
 const planned=sumNutritionRecords(orders.filter(order=>!order.consumedAt));
 const values=calculateDailyBudget(profile,consumed,planned);
 return {profile,localDate:day.localDateKey,consumed,planned,...values};
}
function requestLocalDay(req){let localDate=req.query?.localDate||req.body?.localDate;if(!localDate&&req.query?.date){const legacyDate=new Date(req.query.date);if(!Number.isNaN(legacyDate.getTime()))localDate=`${legacyDate.getFullYear()}-${String(legacyDate.getMonth()+1).padStart(2,'0')}-${String(legacyDate.getDate()).padStart(2,'0')}`;}return resolveLocalDay({localDate,timezoneOffsetMinutes:req.query?.timezoneOffsetMinutes??req.body?.timezoneOffsetMinutes});}
function idempotencyKey(req){const key=String(req.get('Idempotency-Key')||'').trim();if(!key)return null;if(key.length<8||key.length>128)throw Object.assign(new Error('Invalid request key.'),{status:400});return key;}
async function persistNutritionLog({userId,name,mealId,quantity,nutrition,day,key}){
 if(key){const existing=await NutritionLog.findOne({user:userId,idempotencyKey:key});if(existing)return {log:existing,duplicate:true};}
 const payload={user:userId,name,quantity,nutrition,date:new Date(),localDateKey:day.localDateKey,timezoneOffsetMinutes:day.timezoneOffsetMinutes,idempotencyKey:key||undefined};
 if(mealId)payload.meal=mealId;
 try{const log=await NutritionLog.create(payload);return {log,duplicate:false};}
 catch(error){if(error?.code===11000&&key){const existing=await NutritionLog.findOne({user:userId,idempotencyKey:key});if(existing)return {log:existing,duplicate:true};}throw error;}
}
r.get('/nutrition/budget',protect,asyncRoute(async(req,res)=>{const budget=await nutritionBudget(req.user._id,requestLocalDay(req));if(!budget)return res.status(409).json({message:'Complete your fitness profile first.'});res.json(budget);}));
r.get('/health-guide',protect,asyncRoute(async(req,res)=>{const profile=await FitnessProfile.findOne({user:req.user._id}).lean();if(!profile)return res.status(409).json({message:'Complete your Fitness Profile first.'});const meals=await Meal.find({available:true}).lean();res.json(conditionGuide(profile,meals));}));
r.get('/recommendations',protect,asyncRoute(async(req,res)=>{const budget=await nutritionBudget(req.user._id,requestLocalDay(req));if(!budget)return res.status(409).json({message:'Complete your fitness profile first.'});const {profile,remaining,consumed,planned}=budget;const meals=await Meal.find({available:true});const blocked=new Set([...(profile.allergies||[]),...(profile.avoid||[])].map(x=>x.toLowerCase()));const safe=meals.filter(m=>!m.allergens?.some(a=>blocked.has(a.toLowerCase()))&&!m.ingredients?.some(i=>blocked.has(i.toLowerCase())));const results=safe.map(m=>{let score=scoreMeal(m,profile,remaining.calories);if(m.nutrition?.protein>remaining.protein&&remaining.protein>0)score-=3;if(m.nutrition?.carbs>remaining.carbs&&remaining.carbs>0)score-=3;return {meal:m,score:Math.max(0,score),reason:profile.goal==='gain'?'Protein-forward choice for your muscle-building goal':profile.goal==='lose'?'Fits your remaining calorie budget':'Balanced option for your daily nutrition'};}).sort((a,b)=>b.score-a.score).slice(0,12);res.set('Cache-Control','no-store');res.json({remaining:remaining.calories,consumed:consumed.calories,planned:planned.calories,targets:budget.targets,availableAfterPlanned:budget.availableAfterPlanned,overage:budget.overage,macros:{remaining,consumed,planned,targets:budget.targets,availableAfterPlanned:budget.availableAfterPlanned},recommendations:results});}));
async function cartResponse(userId){const cart=await Cart.findOne({user:userId}).populate('items.meal');if(!cart)return {items:[],customItems:[]};const obj=cart.toObject();const ids=[...new Set((obj.customItems||[]).flatMap(c=>(c.items||[]).map(x=>String(x.ingredient))))];const docs=ids.length?await Ingredient.find({_id:{$in:ids}}).lean():[];obj.customItems=priceCartCustomItems(obj.customItems,docs);return obj;}
const cartCustomInput=z.object({name:z.string().trim().min(2).max(100),items:z.array(z.object({ingredientId:z.string(),grams:z.coerce.number().finite().positive().max(3000)})).min(1).max(30)});
r.get('/cart',protect,asyncRoute(async(req,res)=>res.json(await cartResponse(req.user._id))));
r.post('/cart/custom',protect,asyncRoute(async(req,res)=>{const input=cartCustomInput.parse(req.body);if(input.items.some(x=>!validId(x.ingredientId))||new Set(input.items.map(x=>x.ingredientId)).size!==input.items.length)return res.status(400).json({message:'Please review the ingredients of your meal.'});const docs=await Ingredient.find({_id:{$in:input.items.map(x=>x.ingredientId)},available:true}).lean();if(docs.length!==input.items.length)return res.status(400).json({message:'Some ingredients are unavailable. Please review your meal.'});calculateCustomOrder(input.items,docs);const entry={name:input.name,items:input.items.map(x=>({ingredient:x.ingredientId,grams:x.grams}))};let cart=await Cart.findOne({user:req.user._id});if(!cart)cart=await Cart.create({user:req.user._id,items:[],customItems:[]});const same=(cart.customItems||[]).some(c=>sameCustomMeal(c,entry));if(!same){if((cart.customItems||[]).length>=10)return res.status(409).json({message:'Your bag already has 10 custom meals. Remove one first.'});cart.customItems.push(entry);await cart.save();}const out=await cartResponse(req.user._id);res.status(same?200:201).json({...out,duplicate:same});}));
r.delete('/cart/custom/:id',protect,asyncRoute(async(req,res)=>{const cart=await Cart.findOne({user:req.user._id});if(cart){cart.customItems=(cart.customItems||[]).filter(c=>String(c._id)!==req.params.id);await cart.save();}res.json(await cartResponse(req.user._id));}));
r.post('/cart/items',protect,asyncRoute(async(req,res)=>{const {mealId,quantity}=z.object({mealId:z.string(),quantity:z.coerce.number().finite().int().min(1).max(20).default(1)}).parse(req.body||{});if(!mongoose.isValidObjectId(mealId))return res.status(400).json({message:'Invalid meal'});const meal=await Meal.findOne({_id:mealId,available:true});if(!meal)return res.status(404).json({message:'Meal unavailable'});let cart=await Cart.findOne({user:req.user._id});if(!cart)cart=await Cart.create({user:req.user._id,items:[]});const item=cart.items.find(i=>String(i.meal)===mealId);if(item)item.quantity=Math.min(20,item.quantity+quantity);else cart.items.push({meal:mealId,quantity});await cart.save();res.json(await cart.populate('items.meal'));}));r.patch('/cart/items/:mealId',protect,asyncRoute(async(req,res)=>{const {quantity}=z.object({quantity:z.coerce.number().finite().int().min(1).max(20)}).parse(req.body||{});const cart=await Cart.findOne({user:req.user._id});if(!cart)return res.status(404).json({message:'Cart not found'});const item=cart.items.find(i=>String(i.meal)===req.params.mealId);if(!item)return res.status(404).json({message:'Item not found'});item.quantity=quantity;await cart.save();res.json(await cart.populate('items.meal'));}));r.delete('/cart/items/:mealId',protect,asyncRoute(async(req,res)=>{const cart=await Cart.findOne({user:req.user._id});if(cart){cart.items=cart.items.filter(i=>String(i.meal)!==req.params.mealId);await cart.save();}res.json(cart?await cart.populate('items.meal'):{items:[]});}));
r.post('/orders',protect,asyncRoute(async(req,res)=>{const cart=await Cart.findOne({user:req.user._id}).populate('items.meal');const customInCart=cart?.customItems||[];if(!cart||(!cart.items.length&&!customInCart.length))return res.status(400).json({message:'Your cart is empty'});const text=v=>String(v??'').trim();const name=text(req.body?.name).slice(0,100),phone=text(req.body?.phone).slice(0,40),address=text(req.body?.address).slice(0,300),notes=text(req.body?.notes).slice(0,300);const paymentMethod=req.body?.paymentMethod;if(!name||!phone||!address)return res.status(400).json({message:'Name, phone and delivery address are required'});if(paymentMethod!==undefined&&!['Cash on Delivery','Simulated Online Payment'].includes(paymentMethod))return res.status(400).json({message:'Please choose a valid payment method.'});const items=cart.items.map(i=>{if(!i.meal||!i.meal.available)throw Object.assign(new Error('A meal in your cart is unavailable'),{status:409});return {meal:i.meal._id,name:i.meal.name,quantity:i.quantity,unitPrice:i.meal.price,unitCost:i.meal.costPrice||0,nutrition:i.meal.nutrition};});let customLines=[];let customTotal=0;const customNutrition={calories:0,protein:0,carbs:0,fat:0};if(customInCart.length){const ids=[...new Set(customInCart.flatMap(c=>c.items.map(x=>String(x.ingredient))))];const docs=await Ingredient.find({_id:{$in:ids},available:true}).lean();for(const c of customInCart){const priced=priceCartCustomItems([c],docs)[0];if(priced.unavailable)throw Object.assign(new Error(`An ingredient of "${c.name}" is unavailable. Remove that meal from your bag or rebuild it.`),{status:409});const values=calculateCustomOrder(c.items.map(x=>({ingredientId:String(x.ingredient),grams:Number(x.grams)})),docs);customTotal+=values.total;for(const k of Object.keys(customNutrition))customNutrition[k]+=values.nutrition[k];customLines.push(...values.items.map(l=>({...l,mealName:c.name})));}}const menuSubtotal=items.reduce((s,i)=>s+i.unitPrice*i.quantity,0);const subtotal=Math.round((menuSubtotal+customTotal)*100)/100;const nutrition=Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,rounded(items.reduce((sum,i)=>sum+Number(i.nutrition?.[k]||0)*i.quantity,0)+customNutrition[k])]));const deliveryFee=subtotal>=500?0:35;if((req.body.expectedCartRevision!==undefined&&String(req.body.expectedCartRevision)!==cart.updatedAt?.toISOString())||(req.body.expectedTotal!==undefined&&req.body.expectedTotal!==Math.round((subtotal+deliveryFee)*100)/100))return res.status(409).json({message:'Your bag changed. Review it again before placing the order.',code:'cart_changed'}); // No payment gateway is connected: checkout is not proof that money was received. Admin confirms collection separately.
const order=await Order.create({user:req.user._id,orderType:items.length?'menu':'custom',items,customItems:customLines,nutrition,subtotal,deliveryFee,total:subtotal+deliveryFee,paymentMethod:paymentMethod||'Cash on Delivery',paymentStatus:'Pending',customer:{name,phone,address,notes}});await Transaction.create({order:order._id,user:req.user._id,amount:order.total,method:order.paymentMethod,status:order.paymentStatus});cart.items=[];cart.customItems=[];await cart.save();res.status(201).json(order);}));r.get('/orders',protect,asyncRoute(async(req,res)=>{const limit=Math.min(200,Math.max(0,parseInt(req.query.limit,10)||0));let q=Order.find({user:req.user._id}).sort({createdAt:-1});if(limit)q=q.limit(limit);res.json(await q.lean());}));r.get('/orders/:id',protect,asyncRoute(async(req,res)=>{const q={_id:req.params.id};if(req.user.role!=='admin')q.user=req.user._id;const o=await Order.findOne(q);if(!o)return res.status(404).json({message:'Order not found'});res.json(o);}));
r.patch('/orders/:id/consume',protect,asyncRoute(async(req,res)=>{const order=await Order.findOne({_id:req.params.id,user:req.user._id});if(!order)return res.status(404).json({message:'Order not found'});if(order.status==='Cancelled')return res.status(409).json({message:'Cancelled orders cannot be marked as eaten.'});if(!['Ready','Completed','Delivered'].includes(order.status))return res.status(409).json({message:'You can confirm consumption once your meal is ready.'});if(!order.consumedAt){order.consumedAt=new Date();await order.save();}res.json(order);}));
r.get('/nutrition/logs',protect,asyncRoute(async(req,res)=>{const day=requestLocalDay(req);res.json(await NutritionLog.find(nutritionLogsForLocalDay(req.user._id,day)).sort({createdAt:-1}));}));
r.post('/nutrition/logs/reset-today',protect,asyncRoute(async(req,res)=>{const input=z.object({localDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),timezoneOffsetMinutes:z.coerce.number().int().min(-840).max(840).optional()}).parse(req.body||{});const day=requestLocalDay({body:input,query:{}});const result=await NutritionLog.deleteMany(nutritionLogsForLocalDay(req.user._id,day));await FitnessProfile.updateOne({user:req.user._id},{$set:{nutritionResetAt:new Date(),nutritionResetDateKey:day.localDateKey}});const budget=await nutritionBudget(req.user._id,day);res.json({reset:true,deletedCount:result.deletedCount||0,localDate:day.localDateKey,budget});}));
r.post('/nutrition/logs',protect,asyncRoute(async(req,res)=>{
 const input=z.object({mealId:z.string(),quantity:z.coerce.number().finite().int().min(1).max(20).default(1),localDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),timezoneOffsetMinutes:z.coerce.number().int().min(-840).max(840).optional()}).parse(req.body||{});
 if(!validId(input.mealId))return res.status(400).json({message:'Please choose a valid meal.'});
 const meal=await Meal.findOne({_id:input.mealId,available:true});if(!meal)return res.status(404).json({message:'Meal not found or unavailable.'});
 const day=requestLocalDay({body:input,query:{}});
 const saved=await persistNutritionLog({userId:req.user._id,mealId:meal._id,name:meal.name,quantity:input.quantity,nutrition:meal.nutrition,day,key:idempotencyKey(req)});
 const budget=await nutritionBudget(req.user._id,day);
 res.status(saved.duplicate?200:201).json({log:saved.log,budget,duplicate:saved.duplicate});
}));
r.delete('/nutrition/logs/:id',protect,asyncRoute(async(req,res)=>{const result=await NutritionLog.deleteOne({_id:req.params.id,user:req.user._id});if(!result.deletedCount)return res.status(404).json({message:'Log not found'});res.json({message:'Log deleted'});}));
r.patch('/meal-plans/:id/slot',protect,asyncRoute(async(req,res)=>{const {day,type,mealId,extraIngredients=[],customIngredients=[]}=req.body;const plan=await MealPlan.findOne({_id:req.params.id,user:req.user._id});if(!plan)return res.status(404).json({message:'Meal plan not found'});const target=plan.days.find(d=>d.day===day);const slot=target?.meals.find(x=>x.type===type);if(!slot)return res.status(400).json({message:'Invalid day or meal type'});if(!Array.isArray(extraIngredients)||extraIngredients.length>12||extraIngredients.some(x=>typeof x!=='string'||x.length>80))return res.status(400).json({message:'Invalid ingredients'});if(mealId){const meal=await Meal.findOne({_id:mealId,available:true});if(!meal)return res.status(404).json({message:'Meal unavailable'});const profile=await FitnessProfile.findOne({user:req.user._id});const blocked=[...(profile?.allergies||[]),...(profile?.avoid||[])].map(x=>x.toLowerCase());if(meal.allergens?.some(x=>blocked.includes(x.toLowerCase()))||meal.ingredients?.some(x=>blocked.includes(x.toLowerCase())))return res.status(400).json({message:'Meal conflicts with your food restrictions'});slot.meal=meal._id;}if(!Array.isArray(customIngredients)||customIngredients.length>30||customIngredients.some(x=>typeof x.name!=='string'||x.name.length>70||!Number.isFinite(Number(x.quantity))||Number(x.quantity)<0||Number(x.quantity)>1000||!['piece','g','tbsp','tsp','cup'].includes(x.unit)))return res.status(400).json({message:'Please check ingredient amounts'});slot.extraIngredients=extraIngredients.map(x=>x.trim()).filter(Boolean);slot.customIngredients=customIngredients.map(x=>({name:x.name.trim(),quantity:Number(x.quantity),unit:x.unit})).filter(x=>x.name&&x.quantity>0);await plan.save();res.json(await plan.populate('days.meals.meal'));}));
r.get('/meal-plans',protect,asyncRoute(async(req,res)=>res.json(await MealPlan.find({user:req.user._id}).populate('days.meals.meal').sort({createdAt:-1}))));r.post('/meal-plans/generate',protect,asyncRoute(async(req,res)=>{const profile=await FitnessProfile.findOne({user:req.user._id});const meals=await Meal.find({available:true});if(!meals.length)return res.status(400).json({message:'No meals available'});const blocked=new Set([...(profile?.allergies||[]),...(profile?.avoid||[])].map(x=>x.toLowerCase()));const safe=meals.filter(m=>!m.allergens?.some(a=>blocked.has(a.toLowerCase()))&&!m.ingredients?.some(a=>blocked.has(a.toLowerCase())));if(!safe.length)return res.status(400).json({message:'No meals match your allergy settings'});const types=['Breakfast','Lunch','Dinner'];const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((day,i)=>({day,meals:types.map((type,j)=>({meal:safe[(i*3+j)%safe.length]._id,type}))}));const plan=await MealPlan.create({user:req.user._id,weekOf:new Date(),days});res.status(201).json(await plan.populate('days.meals.meal'));}));
r.get('/admin/overview',protect,adminOnly,asyncRoute(async(req,res)=>{
 const adminDay=resolveLocalDay(req.query);
 const start=adminDay.start;
 const end=adminDay.end;
 const [customers,orders,meals,pending,recent,allOrders]=await Promise.all([
  User.countDocuments({role:'customer'}),Order.countDocuments(),Meal.countDocuments(),
  Order.countDocuments({status:{$in:['Pending','Confirmed','Ordered','Preparing','Ready','Out for Delivery']}}),
  Transaction.find().sort({createdAt:-1}).limit(8).populate('user','name email'),
  Order.find().lean()
 ]);
 const fulfilled=allOrders.filter(o=>fulfillmentStatuses.includes(o.status));
 const todayOrders=allOrders.filter(o=>new Date(o.createdAt)>=start&&new Date(o.createdAt)<end);
 const todayDelivered=todayFulfilled(fulfilled,start,end);
 const statusNames=['Pending','Confirmed','Ordered','Preparing','Ready','Out for Delivery','Delivered','Completed','Cancelled'];
 const orderStatusCounts=statusNames.map(status=>({status,count:allOrders.filter(o=>o.status===status).length}));
 const salesTrend=Array.from({length:7},(_,index)=>{
  const dayStart=new Date(start.getTime()-(6-index)*24*60*60*1000);
  const dayEnd=new Date(dayStart.getTime()+24*60*60*1000);
  const dayOrders=todayFulfilled(fulfilled,dayStart,dayEnd);
  const date=new Date(`${adminDay.localDateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate()-(6-index));
  const key=`${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;
  return {date:key,label:date.toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}),revenue:revenueTotals(dayOrders).revenue,orders:dayOrders.length};
 });
 const productCounts=new Map();
 for(const order of fulfilled){
  for(const item of order.items||[]){
   const key=String(item.name||'Menu item');
   const current=productCounts.get(key)||{name:key,quantity:0,revenue:0};
   current.quantity+=Number(item.quantity||0);
   current.revenue+=Number(item.unitPrice||0)*Number(item.quantity||0);
   productCounts.set(key,current);
  }
  for(const item of order.customItems||[]){
   const key=String(item.mealName||item.name||'Custom meal');
   const current=productCounts.get(key)||{name:key,quantity:0,revenue:0};
   current.quantity+=Number(item.quantity||1);
   current.revenue+=Number(item.subtotal||item.total||0);
   productCounts.set(key,current);
  }
 }
 const bestSellers=[...productCounts.values()].sort((a,b)=>b.quantity-a.quantity).slice(0,5);
 const todayTotals=revenueTotals(todayDelivered);
 const allTimeTotals=revenueTotals(fulfilled);
 const payments={today:paymentTotals(todayCollected(allOrders,start,end)),allTime:paymentTotals(allOrders),unpaid:allOrders.filter(o=>o.paymentStatus!=='Paid'&&o.status!=='Cancelled').reduce((sum,o)=>sum+Number(o.total||0),0)};
 res.json({
  customers,orders,meals,pending,recent,
  revenue:allTimeTotals.revenue,
  today:todayTotals,allTime:allTimeTotals,payments,
  todayOrders:todayOrders.length,
  todayDeliveredOrders:todayDelivered.length,
  averageDeliveredOrder:allTimeTotals.orderCount?Math.round((allTimeTotals.revenue/allTimeTotals.orderCount+Number.EPSILON)*100)/100:0,
  orderStatusCounts,salesTrend,bestSellers,
  recentOrders:[...allOrders].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,8).map(o=>({_id:o._id,customer:o.customer?.name||'Guest',total:o.total,status:o.status,paymentStatus:o.paymentStatus,createdAt:o.createdAt})),
  note:'Sales are recognized only for Delivered/Completed orders. Collections are counted only after an order is manually marked Paid; pending orders are not revenue. Profit is withheld when menu cost data is incomplete.'
 });
}));
r.get('/admin/categories',protect,adminOnly,asyncRoute(async(req,res)=>res.json(await Category.find().sort('name'))));
r.post('/admin/categories',protect,adminOnly,asyncRoute(async(req,res)=>{const input=parseCategoryInput(req.body);const exists=await Category.findOne({$or:[{name:new RegExp(`^${escapeRegex(input.name)}$`,'i')},{slug:input.slug}]}).lean();if(exists)return res.status(409).json({message:'This category already exists.'});try{const c=await Category.create(input);return res.status(201).json(c);}catch(e){if(e?.code===11000)return res.status(409).json({message:'This category already exists.'});throw e;}}));
r.patch('/admin/categories/:id',protect,adminOnly,asyncRoute(async(req,res)=>{const {name,description}=z.object({name:z.string().trim().min(2).optional(),description:z.string().optional()}).parse(req.body);const update={};if(name){update.name=name;update.slug=slugify(name);}if(description!==undefined)update.description=description;const old=await Category.findById(req.params.id);if(!old)return res.status(404).json({message:'Category not found'});const updated=await Category.findByIdAndUpdate(old._id,update,{new:true,runValidators:true});if(name)await Meal.updateMany({$or:[{category:old._id},{categoryName:old.name}]},{$set:{categoryName:name,category:old._id}});res.json(updated);}));
r.delete('/admin/categories/:id',protect,adminOnly,asyncRoute(async(req,res)=>{const c=await Category.findById(req.params.id);if(!c)return res.status(404).json({message:'Category not found'});const count=await Meal.countDocuments({$or:[{category:c._id},{categoryName:c.name}]});if(count)return res.status(409).json({message:`Category contains ${count} meals. Move or remove them first.`});await c.deleteOne();res.json({message:'Deleted'});}));
r.get('/admin/meals',protect,adminOnly,asyncRoute(async(req,res)=>res.json(await Meal.find().sort({createdAt:-1}))));
r.get('/admin/ingredients',protect,adminOnly,asyncRoute(async(req,res)=>res.json(await Ingredient.find().sort('name'))));
r.post('/admin/ingredients',protect,adminOnly,asyncRoute(async(req,res)=>{const data=ingredientBody(req.body);const dup=await Ingredient.findOne({name:new RegExp(`^${escapeRegex(data.name)}$`,'i')}).lean();if(dup)return res.status(409).json({message:'This ingredient already exists.'});try{return res.status(201).json(await Ingredient.create(data));}catch(e){if(e?.code===11000)return res.status(409).json({message:'This ingredient already exists.'});throw e;}}));
r.patch('/admin/ingredients/:id',protect,adminOnly,asyncRoute(async(req,res)=>{const data=ingredientBody(req.body,{partial:true});delete data._id;try{const item=await Ingredient.findByIdAndUpdate(req.params.id,data,{new:true,runValidators:true});if(!item)return res.status(404).json({message:'Ingredient not found'});return res.json(item);}catch(e){if(e?.code===11000)return res.status(409).json({message:'This ingredient already exists.'});throw e;}}));
r.delete('/admin/ingredients/:id',protect,adminOnly,asyncRoute(async(req,res)=>{const item=await Ingredient.findByIdAndUpdate(req.params.id,{available:false},{new:true});if(!item)return res.status(404).json({message:'Ingredient not found'});res.json({message:'Ingredient archived to preserve meal history'});}));
r.get('/admin/orders',protect,adminOnly,asyncRoute(async(req,res)=>res.json(await Order.find().populate('user','name email').sort({createdAt:-1}))));r.patch('/admin/orders/:id',protect,adminOnly,asyncRoute(async(req,res)=>{
 const order=await Order.findById(req.params.id);
 if(!order)return res.status(404).json({message:'Order not found'});
 const next=req.body?.status;
 const supported=['Pending','Confirmed','Ordered','Preparing','Ready','Out for Delivery','Delivered','Completed','Cancelled'];
 if(!supported.includes(next))return res.status(400).json({message:'Please select a valid order status.'});
 if(next==='Cancelled'&&order.consumedAt)return res.status(409).json({message:'Consumed orders cannot be cancelled.'});
 if(next!==order.status){
  order.status=next;
  order.statusHistory.push({status:next,by:req.user._id,at:new Date()});
  // Reopening an order must clear the fulfillment date so day-of-delivery reports remain correct.
  if(['Delivered','Completed'].includes(next))order.deliveredAt=new Date();
  else order.deliveredAt=null;
  await order.save();
 }
 res.json(order);
}));
r.patch('/admin/orders/:id/payment',protect,adminOnly,asyncRoute(async(req,res)=>{
 const next=req.body?.paymentStatus;
 if(!['Pending','Paid','Refunded'].includes(next))return res.status(400).json({message:'Please select a valid payment status.'});
 const order=await Order.findById(req.params.id);
 if(!order)return res.status(404).json({message:'Order not found'});
 if(next===order.paymentStatus)return res.json(order);
 if(next==='Paid'&&order.status==='Cancelled')return res.status(409).json({message:'Cancelled orders cannot be newly marked paid.'});
 order.paymentStatus=next;
 order.paidAt=next==='Paid'?new Date():null;
 order.paymentHistory.push({status:next,at:new Date(),by:req.user._id});
 await order.save();
 await Transaction.findOneAndUpdate({order:order._id},{order:order._id,user:order.user,amount:order.total,method:order.paymentMethod||'Cash on Delivery',status:next},{upsert:true,new:true,runValidators:true});
 res.json(order);
}));
r.post('/admin/meals',protect,adminOnly,asyncRoute(async(req,res)=>{const data=mealInput.parse(req.body);const category=data.category&&validId(data.category)?await Category.findById(data.category):data.categoryName?await Category.findOne({name:data.categoryName}):null;if(!category&&!data.categoryName)return res.status(400).json({message:'Choose a category for this meal.'});const created=await Meal.create({...data,slug:`${slugify(data.name)}-${Date.now().toString(36)}`,category:category?._id,categoryName:category?.name||data.categoryName});res.status(201).json(created);}));
r.patch('/admin/meals/:id',protect,adminOnly,asyncRoute(async(req,res)=>{const data=mealInput.partial().parse(req.body);if(data.category&&validId(data.category)){const c=await Category.findById(data.category);if(!c)return res.status(404).json({message:'Category not found'});data.categoryName=c.name;}const meal=await Meal.findByIdAndUpdate(req.params.id,data,{new:true,runValidators:true});if(!meal)return res.status(404).json({message:'Meal not found'});res.json(meal);}));
r.delete('/admin/meals/:id',protect,adminOnly,asyncRoute(async(req,res)=>{const meal=await Meal.findByIdAndUpdate(req.params.id,{available:false},{new:true});if(!meal)return res.status(404).json({message:'Meal not found'});res.json({message:'Meal archived to preserve order history'});}));
r.get('/admin/customers',protect,adminOnly,asyncRoute(async(req,res)=>res.json(await User.find({role:'customer'}).select('name email phone createdAt').sort({createdAt:-1}))));r.get('/admin/transactions',protect,adminOnly,asyncRoute(async(req,res)=>res.json(await Transaction.find().populate('user','name email').populate('order','status').sort({createdAt:-1}))));
export default r;
