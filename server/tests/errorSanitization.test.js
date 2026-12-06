import test from 'node:test';
import assert from 'node:assert/strict';
import {errorHandler} from '../middleware/errors.js';
function send(err) {
  const req={method:'POST',originalUrl:'/api/example'};
  const res={headersSent:false,statusCode:0,body:null,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
  const original=console.error;console.error=()=>{};
  try {errorHandler(err,req,res,()=>{});}finally{console.error=original;}
  return res;
}
test('generic 500 does not return secret/internal errors',()=>{
 const result=send(Object.assign(new Error('MongoDB password SECRET on localhost:5000'),{status:500}));
 assert.equal(result.statusCode,500);
 assert.doesNotMatch(JSON.stringify(result.body),/SECRET|MongoDB|localhost|5000/);
});
test('generic 400 exceptions have nontechnical response',()=>{
 const result=send(Object.assign(new Error('Stack trace at /home/dev/private'),{status:400}));
 assert.equal(result.statusCode,400);
 assert.doesNotMatch(JSON.stringify(result.body),/Stack trace|\/home\/dev/);
});
