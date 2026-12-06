import {z} from 'zod';
// Empty / missing optional nutrition values stay "not entered" (null). They must never turn into 0.
const optionalNumber=z.preprocess(v=>v===''||v===undefined||v===null?null:v,z.coerce.number().finite().min(0).max(100000).nullable());
const required=z.preprocess(v=>v===''||v===null?undefined:v,z.coerce.number({required_error:'required',invalid_type_error:'must be a number'}).finite().min(0).max(100000));
const withDefault=d=>z.preprocess(v=>v===''||v===null?undefined:v,z.coerce.number().finite().min(0).max(100000).default(d));
const list=z.array(z.string().trim().min(1).max(40)).max(30).default([]);
const imageUrl=z.string().trim().max(1000).refine(v=>v===''||/^https?:\/\//i.test(v)||v.startsWith('/'),'Image must be a web link starting with http(s) or a local path').optional().default('');
export const ingredientInput=z.object({
 name:z.string().trim().min(2,'Name must be at least 2 characters').max(80,'Name must be 80 characters or fewer'),
 caloriesPer100g:required,
 proteinPer100g:withDefault(0),carbsPer100g:withDefault(0),fatPer100g:withDefault(0),
 pricePerGram:withDefault(0),
 gramsPerPiece:z.preprocess(v=>v===''||v===null?undefined:v,z.coerce.number().finite().positive().max(100000).default(100)),
 image:imageUrl,
 preparationState:z.string().trim().max(100).optional().default('as listed'),
 allergens:list,dietaryTags:list,aliases:list,
 sugarPer100g:optionalNumber,addedSugarPer100g:optionalNumber,sodiumPer100g:optionalNumber,fiberPer100g:optionalNumber,saturatedFatPer100g:optionalNumber,
 available:z.boolean().default(true),
});
// Returns {ok:true,data} or {ok:false,message}; never throws.
export function parseIngredient(body,{partial=false}={}){
 const schema=partial?ingredientInput.partial():ingredientInput;
 const input=body&&typeof body==='object'&&!Array.isArray(body)?body:{};
 const r=schema.safeParse(input);
 if(r.success)return {ok:true,data:r.data};
 const i=r.error.issues[0];
 return {ok:false,message:`${i.path.join('.')||'Ingredient'}: ${i.message}`};
}
export const bad=message=>Object.assign(new Error(message),{status:400});
