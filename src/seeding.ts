/**
 * The standard bracket order for a power-of-two size: seeds in the order they sit in the
 * bracket, adjacent pairs meeting in round one. For 8: 1, 8, 4, 5, 2, 7, 3, 6.
 */
export function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const total = order.length * 2;
    order = order.flatMap((seed) => [seed, total + 1 - seed]);
  }
  return order;
}
