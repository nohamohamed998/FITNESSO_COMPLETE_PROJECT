import zlib from 'node:zlib';
// Small gzip layer for JSON responses (no extra dependency). Skips tiny bodies and clients that do not accept gzip.
export function compressJson(minBytes=1024){
 return (req,res,next)=>{
  const send=res.json.bind(res);
  res.json=body=>{
   try{
    const accepts=/\bgzip\b/.test(String(req.headers['accept-encoding']||''));
    const text=JSON.stringify(body);
    if(!accepts||res.headersSent||text===undefined||Buffer.byteLength(text)<minBytes||res.getHeader('Content-Encoding'))return send(body);
    const zipped=zlib.gzipSync(text,{level:5});
    res.vary('Accept-Encoding');
    res.set('Content-Encoding','gzip');
    res.type('application/json; charset=utf-8');
    return res.send(zipped);
   }catch{return send(body);}
  };
  next();
 };
}
