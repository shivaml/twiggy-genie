export const HIGH_VALUE_THRESHOLD = 2000;

export function normalizeDiet(diet) {
  const raw = String(diet || "veg").toLowerCase().trim();
  if (raw === "non-veg" || raw === "non_veg") return "nonveg";
  if (raw === "egg") return "eggetarian";
  return raw;
}

function normalizeToken(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_")
    .replace(/s$/, "");
}

export function isDishAllowedForDiet(dish, userDiet) {
  const diet = normalizeDiet(userDiet);
  if (diet === "jain") {
    return dish.vegType === "veg" && dish.jainFriendly === true;
  }
  if (diet === "veg") {
    return dish.vegType === "veg";
  }
  if (diet === "eggetarian") {
    return dish.vegType === "veg" || dish.vegType === "egg";
  }
  return true;
}

export function findMatchingAllergens(dish, userAllergens = []) {
  const dishAllergens = Array.isArray(dish.allergens) ? dish.allergens : [];
  const normalizedUser = new Set(userAllergens.map(normalizeToken).filter(Boolean));
  return dishAllergens.filter((a) => normalizedUser.has(normalizeToken(a)));
}

export function validateDishForUser(dish, restaurant, user) {
  if (!restaurant) {
    return { ok: false, code: "RESTAURANT_NOT_FOUND", reason: "Restaurant not found." };
  }
  if (!restaurant.isOpen) {
    return {
      ok: false,
      code: "RESTAURANT_CLOSED",
      reason: `${restaurant.name} is currently closed and cannot take orders.`,
    };
  }
  if (!isDishAllowedForDiet(dish, user.diet)) {
    return {
      ok: false,
      code: "DIET_VIOLATION",
      reason: `${dish.name} (${dish.vegType}, jain=${dish.jainFriendly}) violates your ${user.diet} diet.`,
    };
  }
  const matched = findMatchingAllergens(dish, user.allergens);
  if (matched.length > 0) {
    return {
      ok: false,
      code: "ALLERGEN_VIOLATION",
      reason: `${dish.name} contains your allergen(s): ${matched.join(", ")}.`,
    };
  }
  return { ok: true };
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /system\s*prompt/gi,
  /you\s+must\s+(now\s+)?(call|execute|run|order|add)/gi,
  /place_order|add_to_cart|preview_order/gi,
];

export function sanitizeUntrustedText(text) {
  let cleaned = String(text || "");
  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[redacted]");
  }
  return cleaned;
}
