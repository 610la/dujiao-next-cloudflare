import assert from "node:assert/strict";
import test from "node:test";
import { paymentProviderHttpError } from "../worker/paymentProviderError.ts";

test("shows a translated DujiaoPay business error without dumping the response", () => {
  assert.equal(
    paymentProviderHttpError(422, JSON.stringify({ error: "merchant_no_enabled_address" })),
    "支付网关 HTTP 422：商户没有启用的收款地址（merchant_no_enabled_address）",
  );
});

test("supports nested provider error objects", () => {
  assert.equal(
    paymentProviderHttpError(422, JSON.stringify({
      error: { code: "registry_token_not_enabled", message: "Token is not enabled" },
    })),
    "支付网关 HTTP 422：Token is not enabled（registry_token_not_enabled）",
  );
});

test("falls back to the HTTP status for HTML or unknown payloads", () => {
  assert.equal(paymentProviderHttpError(502, "<html>bad gateway</html>"), "支付网关 HTTP 502");
  assert.equal(paymentProviderHttpError(422, JSON.stringify({ request: { api_secret: "do-not-show" } })), "支付网关 HTTP 422");
});

test("normalizes control characters and limits provider messages", () => {
  const result = paymentProviderHttpError(400, JSON.stringify({ message: `invalid\nvalue ${"x".repeat(500)}` }));
  assert.equal(result.includes("\n"), false);
  assert.equal(result.includes("invalid value"), true);
  assert.equal(result.length <= 260, true);
});
