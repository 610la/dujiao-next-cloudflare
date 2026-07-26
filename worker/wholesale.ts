export type WholesaleSkuRef = {
  id?: number;
  sku_code?: string;
};

export type WholesalePriceTier = {
  sku_id: number;
  sku_code: string;
  min_quantity: number;
  unit_price: number;
};

export type NormalizedWholesalePriceTier = Omit<WholesalePriceTier, "unit_price"> & {
  unit_price: string;
};

const integer = (value: unknown): number => {
  const parsed = Math.trunc(Number(value || 0));
  return Number.isFinite(parsed) ? parsed : 0;
};

const moneyCents = (value: unknown): number => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? Math.round((parsed + Number.EPSILON) * 100) : 0;
};

const moneyNumber = (cents: number): number => Number((cents / 100).toFixed(2));
const moneyString = (value: unknown): string => moneyNumber(moneyCents(value)).toFixed(2);
const skuCode = (value: unknown): string => String(value ?? "").trim();

const parseRows = (raw: unknown): unknown[] => {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export function wholesaleTierScopeKey(tier: Pick<WholesalePriceTier, "sku_id" | "sku_code">): string {
  const code = skuCode(tier.sku_code).toLowerCase();
  if (code) return `code:${code}`;
  return tier.sku_id > 0 ? `id:${tier.sku_id}` : "all";
}

export function parseWholesalePrices(raw: unknown): WholesalePriceTier[] {
  return parseRows(raw)
    .map((item: any) => ({
      sku_id: Math.max(0, integer(item?.sku_id)),
      sku_code: skuCode(item?.sku_code),
      min_quantity: Math.max(0, integer(item?.min_quantity)),
      unit_price: moneyNumber(moneyCents(item?.unit_price)),
    }))
    .filter((item) => item.min_quantity > 0 && moneyCents(item.unit_price) > 0)
    .sort((a, b) => wholesaleTierScopeKey(a).localeCompare(wholesaleTierScopeKey(b)) || a.min_quantity - b.min_quantity);
}

export function normalizeWholesalePrices(raw: unknown, skus: WholesaleSkuRef[] = []): NormalizedWholesalePriceTier[] {
  const skuById = new Map<number, WholesaleSkuRef>();
  const skuByCode = new Map<string, WholesaleSkuRef>();
  for (const sku of skus) {
    const id = Math.max(0, integer(sku.id));
    const code = skuCode(sku.sku_code);
    if (id > 0) skuById.set(id, sku);
    if (code) skuByCode.set(code.toLowerCase(), sku);
  }

  const tiers = parseWholesalePrices(raw).map((tier) => {
    const requestedCode = skuCode(tier.sku_code);
    if (tier.sku_id > 0) {
      const sku = skuById.get(tier.sku_id);
      if (!sku) throw new Error("wholesale_price_invalid");
      const canonicalCode = skuCode(sku.sku_code);
      if (requestedCode && canonicalCode && requestedCode.toLowerCase() !== canonicalCode.toLowerCase()) {
        throw new Error("wholesale_price_invalid");
      }
      return { ...tier, sku_code: canonicalCode };
    }
    if (requestedCode) {
      const sku = skuByCode.get(requestedCode.toLowerCase());
      if (!sku) throw new Error("wholesale_price_invalid");
      return {
        ...tier,
        sku_id: Math.max(0, integer(sku.id)),
        sku_code: skuCode(sku.sku_code),
      };
    }
    return { ...tier, sku_id: 0, sku_code: "" };
  });

  const seen = new Set<string>();
  const previousPriceByScope = new Map<string, number>();
  const normalized: NormalizedWholesalePriceTier[] = [];
  for (const tier of tiers) {
    const scope = wholesaleTierScopeKey(tier);
    const uniqueKey = `${scope}:${tier.min_quantity}`;
    const priceCents = moneyCents(tier.unit_price);
    const previousPrice = previousPriceByScope.get(scope);
    if (seen.has(uniqueKey) || (previousPrice !== undefined && priceCents >= previousPrice)) {
      throw new Error("wholesale_price_invalid");
    }
    seen.add(uniqueKey);
    previousPriceByScope.set(scope, priceCents);
    normalized.push({
      sku_id: tier.sku_id,
      sku_code: tier.sku_code,
      min_quantity: tier.min_quantity,
      unit_price: moneyString(tier.unit_price),
    });
  }
  return normalized;
}

function tierMatchPriority(tier: WholesalePriceTier, currentSkuId: number, currentSkuCode: string): number {
  if (tier.sku_id <= 0 && !skuCode(tier.sku_code)) return 1;
  const tierCode = skuCode(tier.sku_code).toLowerCase();
  const currentCode = skuCode(currentSkuCode).toLowerCase();
  if (tier.sku_id > 0) {
    if (currentSkuId <= 0 || tier.sku_id !== currentSkuId) return 0;
    if (tierCode && tierCode !== currentCode) return 0;
    return 3;
  }
  return tierCode && tierCode === currentCode ? 2 : 0;
}

export function resolveWholesaleUnitPrice(
  tiers: WholesalePriceTier[],
  baseUnitPrice: number,
  currentSkuId: number,
  currentSkuCode: string,
  matchQuantity: number,
  lineQuantity: number,
): { unitPrice: number; discountAmount: number; matched: boolean } {
  const baseCents = moneyCents(baseUnitPrice);
  if (baseCents <= 0 || matchQuantity <= 0 || lineQuantity <= 0 || !tiers.length) {
    return { unitPrice: moneyNumber(baseCents), discountAmount: 0, matched: false };
  }
  const hasSpecificTier = tiers.some((tier) => tierMatchPriority(tier, currentSkuId, currentSkuCode) >= 2);
  let bestCents = 0;
  for (const tier of tiers) {
    const priority = tierMatchPriority(tier, currentSkuId, currentSkuCode);
    if (priority <= 0 || (hasSpecificTier ? priority < 2 : priority !== 1)) continue;
    const thresholdQuantity = priority >= 2 ? lineQuantity : matchQuantity;
    const tierCents = moneyCents(tier.unit_price);
    if (tier.min_quantity <= 0 || tierCents <= 0 || thresholdQuantity < tier.min_quantity) continue;
    if (bestCents === 0 || tierCents < bestCents) bestCents = tierCents;
  }
  if (bestCents <= 0 || bestCents >= baseCents) {
    return { unitPrice: moneyNumber(baseCents), discountAmount: 0, matched: false };
  }
  return {
    unitPrice: moneyNumber(bestCents),
    discountAmount: moneyNumber((baseCents - bestCents) * lineQuantity),
    matched: true,
  };
}
