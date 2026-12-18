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

export function normalizeGoogleDriveImageUrl(value, { allowEmpty = true } = {}) {
  if (typeof value !== "string") {
    throw new TypeError("Google Drive link must be text.");
  }

  const trimmed = value.trim();
  if (!trimmed && allowEmpty) return "";
  if (!trimmed) throw new TypeError("Enter a Google Drive image link.");

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new TypeError("Enter a valid Google Drive sharing link.");
  }

  if (
    url.protocol !== "https:"
    || url.hostname !== "drive.google.com"
    || url.username
    || url.password
  ) {
    throw new TypeError("Use an HTTPS Google Drive sharing link.");
  }

  const pathMatch = url.pathname.match(/^\/file\/d\/([^/]+)/);
  const fileId = url.searchParams.get("id") || pathMatch?.[1];
  if (!fileId || !/^[A-Za-z0-9_-]{10,200}$/.test(fileId)) {
    throw new TypeError("The Google Drive link does not contain a valid file ID.");
  }

  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1000`;
}
