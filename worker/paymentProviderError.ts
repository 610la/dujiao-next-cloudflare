type UnknownRecord = Record<string, unknown>;

const PAYMENT_ERROR_MESSAGES: Record<string, string> = {
  merchant_no_enabled_address: "商户没有启用的收款地址",
  merchant_disabled: "商户当前不可用",
  merchant_not_active: "商户当前不可用",
  order_idempotency_conflict: "支付订单幂等键冲突",
  order_invalid_callback_url: "支付回调地址无效",
  order_invalid_fiat_amount: "支付金额无效",
  order_invalid_metadata: "支付订单附加信息无效",
  order_merchant_order_id_conflict: "商户订单号已存在",
  order_method_not_allowed: "当前支付方式不可用",
  order_no_capacity: "当前支付方式暂无可用收款容量",
  registry_token_not_enabled: "当前数字货币未启用",
};

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as UnknownRecord
    : {};
}

function safeGatewayText(value: unknown, maxLength: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const normalized = String(value)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized.slice(0, maxLength);
}

function looksLikeErrorCode(value: string): boolean {
  return /^[a-z][a-z0-9_.-]{2,79}$/i.test(value);
}

export function paymentProviderHttpError(status: number, responseText: string): string {
  const fallback = `支付网关 HTTP ${status}`;
  let payload: UnknownRecord;
  try {
    payload = asRecord(JSON.parse(responseText));
  } catch {
    return fallback;
  }

  const nestedError = asRecord(payload.error);
  const nestedDetail = asRecord(payload.detail);
  const errorText = safeGatewayText(payload.error, 240);
  const code = safeGatewayText(
    payload.code
      ?? payload.error_code
      ?? nestedError.code
      ?? nestedError.error_code
      ?? nestedDetail.code
      ?? (looksLikeErrorCode(errorText) ? errorText : ""),
    80,
  );
  const message = safeGatewayText(
    payload.message
      ?? payload.error_message
      ?? payload.error_description
      ?? nestedError.message
      ?? nestedError.detail
      ?? nestedDetail.message
      ?? nestedDetail.detail
      ?? (!looksLikeErrorCode(errorText) ? errorText : ""),
    240,
  );
  const translated = code ? PAYMENT_ERROR_MESSAGES[code.toLowerCase()] || "" : "";
  const detail = message || translated;

  if (detail && code && detail.toLowerCase() !== code.toLowerCase()) {
    return `${fallback}：${detail}（${code}）`;
  }
  if (detail || code) return `${fallback}：${detail || code}`;
  return fallback;
}
