/** Parse a Malaysian Ringgit amount out of arbitrary UI text, e.g. "Total RM 24.00". */
export function parseRM(text: string): number {
  const m = text.replace(/,/g, '').match(/RM\s?(\d+(?:\.\d{1,2})?)/i);
  if (!m) throw new Error(`no RM amount in: "${text}"`);
  return Math.round(Number(m[1]) * 100) / 100;
}

/** Sum line items to a 2dp total, avoiding float drift. */
export function sumLineItems(items: { qty: number; unit: number }[]): number {
  return Math.round(items.reduce((s, i) => s + i.qty * i.unit, 0) * 100) / 100;
}
