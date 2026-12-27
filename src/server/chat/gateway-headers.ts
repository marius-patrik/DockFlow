export function gatewayHeaders(): Record<string, string> {
  const key = process.env.LITELLM_MASTER_KEY;
  return key ? { authorization: `Bearer ${key}` } : {};
}
