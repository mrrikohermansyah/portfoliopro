export function normalizeSafeHttpUrl(value, { allowEmpty = true } = {}) {
  if (typeof value !== "string") {
    throw new TypeError("URL must be text.");
  }

  const trimmed = value.trim();
  if (!trimmed && allowEmpty) return "";
  if (!trimmed) throw new TypeError("Enter a URL.");

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new TypeError("Enter a valid URL beginning with http:// or https://.");
  }

  if (
    (url.protocol !== "https:" && url.protocol !== "http:")
    || !url.hostname
    || url.username
    || url.password
  ) {
    throw new TypeError("Only safe HTTP or HTTPS URLs are allowed.");
  }

  return url.href;
}
