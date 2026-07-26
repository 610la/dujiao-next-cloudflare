UPDATE payment_channels
SET
  config_json = json_set(
    CASE WHEN json_valid(config_json) THEN config_json ELSE '{}' END,
    '$.trade_type', COALESCE(NULLIF(json_extract(config_json, '$.trade_type'), ''), 'usdt.trc20'),
    '$.order_mode', COALESCE(NULLIF(json_extract(config_json, '$.order_mode'), ''), 'transaction')
  ),
  channel_type = 'bepusdt',
  updated_at = CURRENT_TIMESTAMP
WHERE provider_type = 'bepusdt'
  AND lower(trim(channel_type)) IN ('usdt', 'usdt-trc20', 'usdc-trc20', 'trx');
