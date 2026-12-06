import test from 'node:test';
import assert from 'node:assert/strict';
import {revenueTotals,todayFulfilled,paymentTotals,todayCollected} from '../services/adminRevenue.js';
const d = iso => new Date(iso);
const start=d('2026-11-25T00:00:00Z'),end=d('2026-11-26T00:00:00Z');
test('Delivered menu orders recognize revenue on delivery day not order creation day',()=>{
 const order={status:'Delivered',total:150,items:[{unitCost:60,quantity:1}],createdAt:d('2026-11-20T08:00:00Z'),deliveredAt:d('2026-11-25T12:00:00Z')};
 assert.equal(todayFulfilled([order],start,end).length,1);
 assert.equal(revenueTotals([order]).revenue,150);
 assert.equal(revenueTotals([order]).profit,90);
});
test('Completed custom orders count as revenue, pending and cancelled do not',()=>{
 const orders=[{status:'Completed',total:95,items:[],statusHistory:[{status:'Completed',at:d('2026-11-25T11:00:00Z')}]},{status:'Ordered',total:300},{status:'Cancelled',total:1000}];
 assert.equal(revenueTotals(orders).revenue,95);
 assert.equal(todayFulfilled(orders,start,end).length,1);
});
test('Revenue does not double-count a delivered order',()=>{
 const row={status:'Delivered',total:75,updatedAt:d('2026-11-25T12:00:00Z')};
 assert.equal(revenueTotals([row]).revenue,75);
});

test('Delivery alone is not collected cash',()=>{assert.equal(paymentTotals([{status:'Delivered',paymentStatus:'Pending',total:350}]).collected,0);});
test('Collected cash counts once and uses paid date',()=>{const row={status:'Delivered',paymentStatus:'Paid',total:350,createdAt:d('2026-11-20T00:00:00Z'),paidAt:d('2026-11-25T13:00:00Z')};assert.equal(paymentTotals([row]).collected,350);assert.equal(todayCollected([row],start,end).length,1);});
test('Refunded payments are removed from current collected totals',()=>{assert.equal(paymentTotals([{paymentStatus:'Refunded',total:200}]).collected,0);});


test('missing menu cost data never displays a fake 100 percent margin',()=>{
 const result=revenueTotals([{status:'Delivered',total:200,items:[{unitPrice:200,unitCost:0,quantity:1}]}]);
 assert.equal(result.profit,null);
 assert.equal(result.profitMargin,null);
 assert.equal(result.completeCostData,false);
 assert.equal(result.costLinesMissing,1);
});


test('legacy simulated checkout marked Paid without a payment receipt is not collected cash',()=>{
 const legacy={paymentMethod:'Simulated Online Payment',paymentStatus:'Paid',total:420,createdAt:d('2026-11-25T13:00:00Z'),paidAt:null,paymentHistory:[]};
 assert.equal(paymentTotals([legacy]).collected,0);
 assert.equal(todayCollected([legacy],start,end).length,0);
});
