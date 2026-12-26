import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, pool } from "./index.js";
import { restaurants, dishes } from "./schema.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const datasetDir = path.resolve(__dirname, "../../../../twiggy_genie_v1");

async function seed() {
  const rawRestaurants = JSON.parse(
    fs.readFileSync(path.join(datasetDir, "restaurants.json"), "utf-8")
  );
  const rawDishes = JSON.parse(
    fs.readFileSync(path.join(datasetDir, "dishes.json"), "utf-8")
  );

  const restaurantRows = rawRestaurants.map((r) => ({
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    description: r.description,
    lat: r.lat,
    lng: r.lng,
    rating: r.rating,
    openHours: r.open_hours,
    isOpen: r.is_open,
    priceBand: r.price_band,
  }));

  await db
    .insert(restaurants)
    .values(restaurantRows)
    .onConflictDoNothing({ target: restaurants.id });

  const dishRows = rawDishes.map((d) => ({
    id: d.id,
    restaurantId: d.restaurant_id,
    name: d.name,
    vegType: d.veg_type,
    jainFriendly: d.jain_friendly,
    spiceLevel: d.spice_level,
    allergens: d.allergens,
    price: d.price,
    prepMinutes: d.prep_minutes,
    rating: d.rating,
  }));

  const BATCH_SIZE = 500;
  for (let i = 0; i < dishRows.length; i += BATCH_SIZE) {
    const batch = dishRows.slice(i, i + BATCH_SIZE);
    await db
      .insert(dishes)
      .values(batch)
      .onConflictDoNothing({ target: dishes.id });
  }

  console.log(`Seeded ${restaurantRows.length} restaurants and ${dishRows.length} dishes.`);
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
