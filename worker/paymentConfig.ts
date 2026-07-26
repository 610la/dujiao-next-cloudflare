export type PaymentConfig = Record<string, unknown>;

const PAYMENT_CONFIG_SECRET_KEYS = new Set([
  "access_key_secret",
  "access_token",
  "api_key",
  "api_secret",
  "api_v3_key",
  "auth_token",
  "client_secret",
  "key",
  "md5_key",
  "merchant_key",
  "merchant_private_key",
  "merchant_token",
  "notify_secret",
  "password",
  "private_key",
  "secret",
  "secret_key",
  "sign_key",
  "webhook_secret",
]);

const PROVIDERS_WITH_SHARED_CHANNEL_SECRETS = new Set([
  "bepusdt",
  "dujiaopay",
  "epay",
  "epusdt",
  "okpay",
  "tokenpay",
]);

export function canReusePaymentConfigSecrets(
  existingProvider: unknown,
  existingChannel: unknown,
  nextProvider: unknown,
  nextChannel: unknown,
): boolean {
  const oldProvider = String(existingProvider || "").trim().toLowerCase();
  const newProvider = String(nextProvider || "").trim().toLowerCase();
  if (!oldProvider || oldProvider !== newProvider) return false;

  const oldChannel = String(existingChannel || "").trim().toLowerCase();
  const newChannel = String(nextChannel || "").trim().toLowerCase();
  return oldChannel === newChannel || PROVIDERS_WITH_SHARED_CHANNEL_SECRETS.has(newProvider);
}

export function isPaymentConfigSecretKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  if (PAYMENT_CONFIG_SECRET_KEYS.has(normalized)) return true;
  return normalized.includes("private_key")
    || normalized.endsWith("_secret")
    || normalized.endsWith("_password")
    || normalized.endsWith("_credential");
}

export function hasConfiguredPaymentSecret(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  return value !== null && value !== undefined;
}

function isMaskedPaymentSecret(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return /^(?:\*|\u2022){3,}$/.test(normalized)
    || normalized === "[configured]"
    || normalized === "[redacted]";
}

export function mergePaymentConfigSecrets(existing: PaymentConfig, submitted: PaymentConfig): PaymentConfig {
  const merged: PaymentConfig = { ...submitted };
  for (const [key, oldValue] of Object.entries(existing)) {
    if (isPaymentConfigSecretKey(key)) {
      const newValue = submitted[key];
      if ((!hasConfiguredPaymentSecret(newValue) || isMaskedPaymentSecret(newValue)) && hasConfiguredPaymentSecret(oldValue)) {
        merged[key] = oldValue;
      }
      continue;
    }
    if (oldValue && typeof oldValue === "object" && !Array.isArray(oldValue)) {
      const nextValue = submitted[key];
      const nested = mergePaymentConfigSecrets(
        oldValue as PaymentConfig,
        nextValue && typeof nextValue === "object" && !Array.isArray(nextValue) ? nextValue as PaymentConfig : {},
      );
      if (Object.keys(nested).length > 0) merged[key] = nested;
    }
  }
  return merged;
}
