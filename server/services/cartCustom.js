import {calculateCustomOrder} from './customOrders.js';

// Prices the Build-a-Meal items sitting in a bag from CURRENT ingredient data, so price changes show up in the bag.
// A meal whose ingredient was archived/removed is marked unavailable and cannot be ordered until it is removed.
export function priceCartCustomItems(customItems=[],ingredients=[]){
 const byId=new Map(ingredients.map(i=>[String(i._id),i]));
 return (customItems||[]).map(item=>{
  const base={_id:String(item._id),name:item.name,unavailable:false,lines:[],total:0,nutrition:{calories:0,protein:0,carbs:0,fat:0},weight:0};
  const wanted=(item.items||[]).map(x=>({ingredientId:String(x.ingredient),grams:Number(x.grams)}));
  const live=wanted.map(x=>byId.get(x.ingredientId));
  if(!wanted.length||live.some(i=>!i||i.available===false))return {...base,unavailable:true};
  try{
   const priced=calculateCustomOrder(wanted,ingredients);
   return {...base,lines:priced.items.map(l=>({ingredient:String(l.ingredient),name:l.name,grams:l.grams,subtotal:l.subtotal,nutrition:l.nutrition})),total:priced.total,nutrition:priced.nutrition,weight:priced.weight};
  }catch{return {...base,unavailable:true};}
 });
}

export const sameCustomMeal=(a,b)=>String(a.name).trim().toLowerCase()===String(b.name).trim().toLowerCase()
 &&a.items.length===b.items.length
 &&a.items.every(x=>b.items.some(y=>String(y.ingredient)===String(x.ingredient)&&Number(y.grams)===Number(x.grams)));
