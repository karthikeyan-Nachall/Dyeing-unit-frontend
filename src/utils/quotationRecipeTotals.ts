/**
 * Helpers for persisted quotation `recipe` JSON (Rate Calculator / Order Management previews).
 */

/** Amount for one saved recipe line. */
export function lineAmountFromRecipeItem(item: any): number {
  if (item?.amount != null && item.amount !== '') {
    const a = Number(item.amount);
    if (!Number.isNaN(a)) return a;
  }
  return Number(item.quantity || 0) * Number(item.rate || 0);
}

/** Sum chemical vs dye cost from a persisted quotation `recipe` array. */
export function chemicalDyeTotalsFromRecipe(recipe: any[]): {
  totalChemicalCost: number;
  totalDyeCost: number;
} {
  let totalChemicalCost = 0;
  let totalDyeCost = 0;
  for (const stage of recipe || []) {
    for (const item of stage.items || []) {
      const amt = lineAmountFromRecipeItem(item);
      const t = String(item.type || '').toLowerCase();
      if (t === 'dye') totalDyeCost += amt;
      else if (t === 'chemical') totalChemicalCost += amt;
    }
  }
  return { totalChemicalCost, totalDyeCost };
}
