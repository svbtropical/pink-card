/**
 * Compute the global rating as the average of three sub-ratings,
 * rounded to 2 decimals.
 */
export function computeGlobalRating(technique: number, stamina: number, positioning: number): number {
  return Math.round(((technique + stamina + positioning) / 3) * 100) / 100;
}
