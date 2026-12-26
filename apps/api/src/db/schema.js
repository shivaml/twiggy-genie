import {
  pgTable,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
  uuid,
  customType,
} from "drizzle-orm/pg-core";

const bytea = customType({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  city: text("city").notNull(),
  address: text("address").notNull().default("City Center"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  diet: text("diet").notNull().default("veg"),
  allergens: jsonb("allergens").notNull().default([]),
  budget: integer("budget").notNull().default(500),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  cuisine: text("cuisine").notNull(),
  description: text("description").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  rating: doublePrecision("rating").notNull(),
  openHours: text("open_hours").notNull(),
  isOpen: boolean("is_open").notNull().default(true),
  priceBand: integer("price_band").notNull(),
});

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id")
    .notNull()
    .references(() => restaurants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  vegType: text("veg_type").notNull(),
  jainFriendly: boolean("jain_friendly").notNull().default(false),
  spiceLevel: integer("spice_level").notNull(),
  allergens: jsonb("allergens").notNull().default([]),
  price: integer("price").notNull(),
  prepMinutes: integer("prep_minutes").notNull(),
  rating: doublePrecision("rating").notNull(),
});

export const cartItems = pgTable("cart_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id")
    .notNull()
    .references(() => restaurants.id),
  dishId: text("dish_id")
    .notNull()
    .references(() => dishes.id),
  quantity: integer("quantity").notNull().default(1),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const orderPreviews = pgTable("order_previews", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull(),
  cartHash: text("cart_hash").notNull(),
  total: integer("total").notNull(),
  etaMinutes: integer("eta_minutes").notNull(),
  requiresHighValueConfirm: boolean("requires_high_value_confirm").notNull().default(false),
  used: boolean("used").notNull().default(false),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const orders = pgTable("orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id")
    .notNull()
    .references(() => restaurants.id),
  items: jsonb("items").notNull(),
  total: integer("total").notNull(),
  etaMinutes: integer("eta_minutes").notNull(),
  status: text("status").notNull().default("PLACED"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const conversations = pgTable("conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("New Chat"),
  isCompressed: boolean("is_compressed").notNull().default(false),
  compressedBlob: bytea("compressed_blob"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  toolCalls: jsonb("tool_calls"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const groupCarts = pgTable("group_carts", {
  code: text("code").primaryKey(),
  hostUserId: uuid("host_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const groupCartItems = pgTable("group_cart_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  groupCode: text("group_code")
    .notNull()
    .references(() => groupCarts.code, { onDelete: "cascade" }),
  addedByName: text("added_by_name").notNull(),
  dishId: text("dish_id")
    .notNull()
    .references(() => dishes.id),
  quantity: integer("quantity").notNull().default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const emailOtps = pgTable("email_otps", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull(),
  code: text("code").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
