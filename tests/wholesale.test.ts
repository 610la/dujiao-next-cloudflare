import assert from "node:assert/strict";
import test from "node:test";
import { normalizeWholesalePrices, parseWholesalePrices, resolveWholesaleUnitPrice } from "../worker/wholesale.ts";

const skus = [
  { id: 11, sku_code: "BASIC" },
  { id: 12, sku_code: "PRO" },
];

test("wholesale tiers retain and validate sku scope", () => {
  const normalized = normalizeWholesalePrices([
    { min_quantity: 5, unit_price: 9 },
    { sku_id: 12, sku_code: "PRO", min_quantity: 2, unit_price: 7 },
    { sku_code: "PRO", min_quantity: 5, unit_price: 6 },
  ], skus);
  assert.deepEqual(normalized, [
    { sku_id: 0, sku_code: "", min_quantity: 5, unit_price: "9.00" },
    { sku_id: 12, sku_code: "PRO", min_quantity: 2, unit_price: "7.00" },
    { sku_id: 12, sku_code: "PRO", min_quantity: 5, unit_price: "6.00" },
  ]);
  assert.throws(
    () => normalizeWholesalePrices([{ sku_id: 99, min_quantity: 2, unit_price: 7 }], skus),
    /wholesale_price_invalid/,
  );
});

test("sku-specific tiers override universal tiers and use line quantity", () => {
  const tiers = parseWholesalePrices([
    { min_quantity: 5, unit_price: 9 },
    { sku_id: 12, sku_code: "PRO", min_quantity: 2, unit_price: 7 },
  ]);
  assert.deepEqual(resolveWholesaleUnitPrice(tiers, 10, 11, "BASIC", 5, 1), {
    unitPrice: 9,
    discountAmount: 1,
    matched: true,
  });
  assert.deepEqual(resolveWholesaleUnitPrice(tiers, 10, 12, "PRO", 5, 1), {
    unitPrice: 10,
    discountAmount: 0,
    matched: false,
  });
  assert.deepEqual(resolveWholesaleUnitPrice(tiers, 10, 12, "PRO", 5, 2), {
    unitPrice: 7,
    discountAmount: 6,
    matched: true,
  });
});

test("price tiers must decrease independently within each scope", () => {
  assert.throws(
    () => normalizeWholesalePrices([
      { sku_code: "PRO", min_quantity: 2, unit_price: 7 },
      { sku_code: "PRO", min_quantity: 5, unit_price: 8 },
    ], skus),
    /wholesale_price_invalid/,
  );
  assert.doesNotThrow(() => normalizeWholesalePrices([
    { min_quantity: 5, unit_price: 9 },
    { sku_code: "PRO", min_quantity: 2, unit_price: 9.5 },
  ], skus));
});
