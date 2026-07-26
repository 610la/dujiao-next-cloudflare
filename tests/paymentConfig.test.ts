import assert from "node:assert/strict";
import test from "node:test";
import {
  canReusePaymentConfigSecrets,
  mergePaymentConfigSecrets,
} from "../worker/paymentConfig.ts";

test("DujiaoPay keeps saved secrets when its channel type is normalized", () => {
  assert.equal(canReusePaymentConfigSecrets("dujiaopay", "tron-usdt", "dujiaopay", "dujiaopay"), true);
  assert.deepEqual(
    mergePaymentConfigSecrets(
      { api_secret: "saved-api", webhook_secret: "saved-webhook", order_mode: "transaction" },
      { order_mode: "cashier", api_base_url: "https://pay.example.test" },
    ),
    {
      api_secret: "saved-api",
      webhook_secret: "saved-webhook",
      order_mode: "cashier",
      api_base_url: "https://pay.example.test",
    },
  );
});

test("new secret values replace saved values", () => {
  assert.deepEqual(
    mergePaymentConfigSecrets(
      { api_secret: "saved-api", webhook_secret: "saved-webhook" },
      { api_secret: "new-api", webhook_secret: "[redacted]" },
    ),
    { api_secret: "new-api", webhook_secret: "saved-webhook" },
  );
});

test("secret reuse never crosses providers or unrelated official channels", () => {
  assert.equal(canReusePaymentConfigSecrets("dujiaopay", "tron-usdt", "epay", "alipay"), false);
  assert.equal(canReusePaymentConfigSecrets("official", "stripe", "official", "paypal"), false);
  assert.equal(canReusePaymentConfigSecrets("official", "stripe", "official", "stripe"), true);
});
