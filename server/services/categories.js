export const slugify=name=>String(name).trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g,'-').replace(/^-|-$/g,'');
export const escapeRegex=text=>String(text).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// Validates a new/edited category and always fails with a normal 400 error, never by throwing something odd.
export function parseCategoryInput(body){
 const raw=body&&typeof body==='object'?body:{};
 if(raw.name!==undefined&&typeof raw.name!=='string')throw Object.assign(new Error('Category name must be text.'),{status:400});
 const name=String(raw.name??'').trim().replace(/\s+/g,' ');
 const description=(typeof raw.description==='string'?raw.description:'').trim().slice(0,300);
 const fail=message=>Object.assign(new Error(message),{status:400});
 if(name.length<2)throw fail('Category name must be at least 2 characters.');
 if(name.length>60)throw fail('Category name must be 60 characters or fewer.');
 const slug=slugify(name);
 if(!slug)throw fail('Category name must contain letters or numbers.');
 return {name,slug,description};
}
