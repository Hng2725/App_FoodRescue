export function calculateOrderPricing(items: Array<{ rescuePriceVnd: number; originalPriceVnd: number; quantity: number }>) {
  const subtotalVnd = items.reduce((sum, item) => sum + item.originalPriceVnd * item.quantity, 0);
  const totalVnd = items.reduce((sum, item) => sum + item.rescuePriceVnd * item.quantity, 0);
  return { subtotalVnd, discountVnd: subtotalVnd - totalVnd, totalVnd };
}
