/**
 * Ranks abroad stock by estimated profit: buy abroad, sell at the market price.
 *
 * Assumptions to confirm before relying on the numbers:
 * - `cost` is the per-unit abroad price (YATA's `cost` field).
 * - `marketPrices[id]` is a per-unit price supplied by the caller. Where it comes from is still open.
 * - `capacity` is how many units the player can carry on this trip, which depends on their travel setup.
 *
 * @param {Array<{id:number, name:string, cost:number, quantity:number}>} stock
 * @param {{capacity:number, marketPrices?:Record<number, number>}} options
 * @returns {Array} rows with units, profitPerUnit and profit, sorted by profit descending
 */
export function rankStock(stock, { capacity, marketPrices = {} }) {
  return stock
    .map((row) => {
      const market = marketPrices[row.id] ?? null;
      const units = Math.min(row.quantity, capacity);
      const profitPerUnit = market === null ? null : market - row.cost;
      const profit = profitPerUnit === null ? null : units * profitPerUnit;
      // fullProfit: what the same item would make if the shelf were full enough to fill your whole carry
      const fullProfit = profitPerUnit === null ? null : capacity * profitPerUnit;
      return { ...row, units, market, profitPerUnit, profit, fullProfit };
    })
    .filter((row) => row.profit !== null)
    .sort((a, b) => b.profit - a.profit);
}
