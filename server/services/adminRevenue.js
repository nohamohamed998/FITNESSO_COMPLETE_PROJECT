/** Revenue reporting based on when an order is fulfilled, never order creation. */
export const fulfillmentStatuses = ['Delivered', 'Completed'];
export function recognizedAt(order) {
  if (order.deliveredAt) return new Date(order.deliveredAt);
  const history = [...(order.statusHistory || [])].reverse().find(item => fulfillmentStatuses.includes(item.status));
  return new Date(history?.at || order.updatedAt || order.createdAt);
}
export function revenueTotals(orders) {
  const valid = orders.filter(order => fulfillmentStatuses.includes(order.status));
  const rounded = amount => Math.round((amount + Number.EPSILON) * 100) / 100;
  const revenue = valid.reduce((sum, order) => sum + Number(order.subtotal ?? order.total ?? 0), 0);
  const deliveryFees = valid.reduce((sum, order) => sum + Number(order.deliveryFee || 0), 0);
  let cost = 0;
  let costLinesKnown = 0;
  let costLinesMissing = 0;
  for (const order of valid) {
    if (!(order.items || []).length && !(order.customItems || []).length
      && Number(order.subtotal ?? order.total ?? 0) > 0) costLinesMissing += 1;
    for (const item of (order.items || [])) {
      const price = Number(item.unitPrice ?? 0);
      const unitCost = item.unitCost;
      // Zero cost on a priced menu item is treated as missing data, not a 100% margin.
      if (unitCost === null || unitCost === undefined || !Number.isFinite(Number(unitCost))
        || (Number(unitCost) <= 0 && price > 0)) {
        costLinesMissing += 1;
        continue;
      }
      cost += Number(unitCost) * Number(item.quantity || 0);
      costLinesKnown += 1;
    }
  }
  for (const order of valid) {
    // Custom-meal line items do not yet store ingredient production cost snapshots.
    costLinesMissing += (order.customItems || []).length;
  }
  const completeCostData = costLinesMissing === 0;
  const profit = completeCostData ? revenue - cost : null;
  return {
    revenue: rounded(revenue),
    cost: rounded(cost),
    deliveryFees: rounded(deliveryFees),
    profit: profit === null ? null : rounded(profit),
    profitMargin: profit === null ? null : (revenue ? rounded(profit / revenue * 100) : 0),
    orderCount: valid.length,
    costLinesKnown,
    costLinesMissing,
    completeCostData,
  };
}
export function todayFulfilled(orders, start, end) {
  return orders.filter(order => fulfillmentStatuses.includes(order.status) && recognizedAt(order) >= start && recognizedAt(order) < end);
}

/** Actual recorded collections: independent of delivery status. No double counting. */
export function isConfirmedPayment(order) {
  if (order.paymentStatus !== 'Paid') return false;
  // A real admin-confirmed collection stores paidAt and a paymentHistory event.
  // Legacy demo checkouts that were auto-labelled Paid without proof are not cash received.
  return Boolean(order.paidAt || (order.paymentHistory || []).some(entry => entry.status === 'Paid' && entry.at));
}
export function paymentDate(order) {
  if (order.paidAt) return new Date(order.paidAt);
  const history=[...(order.paymentHistory||[])].reverse().find(entry=>entry.status==='Paid' && entry.at);
  return new Date(history?.at || 0);
}
export function paymentTotals(orders) {
  const paid=orders.filter(isConfirmedPayment);
  const amount=paid.reduce((sum,order)=>sum+Number(order.total||0),0);
  return {collected:Math.round((amount+Number.EPSILON)*100)/100,count:paid.length};
}
export function todayCollected(orders,start,end) {
  return orders.filter(order=>isConfirmedPayment(order)&&paymentDate(order)>=start&&paymentDate(order)<end);
}
