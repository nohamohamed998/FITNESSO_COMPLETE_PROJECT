// Runs an async route and hands any failure to the error handler. If the error handler itself fails,
// that is logged instead of becoming an unhandled rejection that stops the whole server.
export const asyncRoute=fn=>(req,res,next)=>{
 Promise.resolve().then(()=>fn(req,res,next)).catch(err=>{
  try{next(err)}catch(inner){console.error('[API] error handler failed',inner);try{if(!res.headersSent)res.status(500).json({message:'Something went wrong. Please try again later.'})}catch{/* connection already closed */}}
 });
};
