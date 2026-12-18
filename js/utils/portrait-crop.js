const DEFAULT_CROP = Object.freeze({ x: 50, y: 50, zoom: 1 });

function boundedNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function normalizePortraitCrop(value) {
  if (value === undefined || value === null || value === "") {
    return { ...DEFAULT_CROP };
  }

  const crop = typeof value === "string" ? JSON.parse(value) : value;
  if (!crop || typeof crop !== "object" || Array.isArray(crop)) {
    throw new TypeError("Portrait crop settings must be an object.");
  }

  return {
    x: boundedNumber(crop.x, DEFAULT_CROP.x, 0, 100),
    y: boundedNumber(crop.y, DEFAULT_CROP.y, 0, 100),
    zoom: boundedNumber(crop.zoom, DEFAULT_CROP.zoom, 1, 3),
  };
}
