export function describeCart(cart, arabic) {
  const items = (cart?.items || []).filter(item => item.meal);
  const custom = cart?.customItems || [];
  const subtotal = items.reduce((sum, item) => sum + item.meal.price * item.quantity, 0)
    + custom.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const empty = !items.length && !custom.length;
  return {
    empty, subtotal,
    blocked: items.some(item => item.meal.available === false) || custom.some(item => item.unavailable),
    names: [...items.map(item => `${item.quantity}× ${item.meal.name}`), ...custom.map(item => item.name)].join(arabic ? '، ' : ', '),
    total: Math.round((subtotal + (empty || subtotal >= 500 ? 0 : 35)) * 100) / 100,
    revision: cart?.updatedAt,
  };
}
