export function notFound(req,res){res.status(404).json({message:'This page or service was not found.'});}
export function errorHandler(err,req,res,next){
 try{console.error('[API]',req.method,req.originalUrl,err);}catch{/* logging must never throw */}
 if(res.headersSent)return next(err);
 const e=err&&typeof err==='object'?err:{};
 const rawStatus=e.status||e.statusCode;
 const status=Number.isInteger(rawStatus)&&rawStatus>=400&&rawStatus<=599?rawStatus:(e.name==='ValidationError'||e.name==='CastError'||e.name==='ZodError'||e.code===11000?400:500);
 const msg=status>=500?'Something went wrong. Please try again later.':status===401?'Please sign in to continue.':status===403?'You cannot access this feature.':e.name==='ZodError'||e.name==='ValidationError'||e.name==='CastError'||e.code===11000?'Please check your information and try again.':'Please check your information and try again.';
 res.status(status).json({message:msg});
}
