import test from 'node:test';
import assert from 'node:assert/strict';
import {apiMessage} from './apiMessage.js';
test('never displays internal endpoint, database, or traceback details',()=>{
 for(const status of [400,401,403,500,503]) {
  const msg=apiMessage({response:{status,data:{message:'MongoDB at localhost:5000 /api/foo stack trace: SECRET'}}});
  assert.doesNotMatch(msg,/MongoDB|localhost|5000|api\/foo|SECRET|stack trace/i);
 }
});
test('returns friendly fallback for input validation',()=>assert.equal(apiMessage({response:{status:400}},'Please check your input.'),'Please check your input.'));
