import {stripMissingData} from './aiSanitize.js';
const endpoint=process.env.AI_SERVICE_URL||'http://127.0.0.1:8001';
export async function getAIInsights(path,payload){
 const url=new URL(endpoint);
 if(!['http:','https:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new Error('AI service must run locally.');
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),3500);
 try{const response=await fetch(`${endpoint}/${path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal,redirect:'error'});if(!response.ok)throw new Error('AI unavailable');return stripMissingData(await response.json());}
 finally{clearTimeout(timer);}
}
