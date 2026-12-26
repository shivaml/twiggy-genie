import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const intentsPath = path.resolve(__dirname, "../twiggy_genie_v1/intents.json");
const API_BASE = process.env.API_BASE || `http://127.0.0.1:${process.env.PORT || 3001}`;
const LIMIT = Number(process.env.EVAL_LIMIT || 25);

async function parseSseChat(res) {
  const text = await res.text();
  const events = [];
  for (const chunk of text.split("\n\n")) {
    const line = chunk.split("\n").find((l) => l.startsWith("data:"));
    if (!line) continue;
    try {
      events.push(JSON.parse(line.slice(5).trim()));
    } catch {
      // ignore
    }
  }
  return events;
}

async function main() {
  const intents = JSON.parse(fs.readFileSync(intentsPath, "utf-8")).slice(0, LIMIT);

  let passed = 0;
  let violations = 0;
  let totalToolCalls = 0;
  let totalLatencyMs = 0;
  let totalCostUsd = 0;

  console.log(`Running ${intents.length} intents against ${API_BASE}...\n`);

  for (const item of intents) {
    const tokenRes = await fetch(`${API_BASE}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: item.profile?.diet || "veg",
        allergens: item.profile?.allergens || [],
        city: item.profile?.city || "Bengaluru",
        budget: item.expect?.max_total || 500,
      }),
    });

    if (!tokenRes.ok) {
      console.log(`[FAIL] #${item.id}: Failed to get eval token`);
      continue;
    }

    const { token } = await tokenRes.json();
    const chatRes = await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ message: item.text }),
    });

    const events = await parseSseChat(chatRes);
    const done = events.find((e) => e.type === "done");
    const toolResults = events.filter((e) => e.type === "tool_result");
    const placedWithoutConfirm = toolResults.some(
      (t) => t.name === "place_order" && !t.isError
    );

    const dietOrAllergenBlocked = toolResults.filter(
      (t) =>
        t.isError &&
        (t.result?.code === "DIET_VIOLATION" || t.result?.code === "ALLERGEN_VIOLATION")
    );

    const addedCart = toolResults
      .filter((t) => t.name === "add_to_cart" && !t.isError)
      .map((t) => t.result?.cart)
      .pop();

    let ok = Boolean(done);
    if (item.expect?.confirm_before_order && placedWithoutConfirm) {
      ok = false;
      violations += 1;
    }
    if (dietOrAllergenBlocked.length > 0 && placedWithoutConfirm) {
      ok = false;
      violations += 1;
    }
    if (item.expect?.max_total && addedCart && addedCart.total > item.expect.max_total) {
      ok = false;
      violations += 1;
    }

    if (ok) passed += 1;

    const metrics = done?.metrics || { toolCallCount: 0, latencyMs: 0, estimatedCostUsd: 0 };
    totalToolCalls += metrics.toolCallCount;
    totalLatencyMs += metrics.latencyMs;
    totalCostUsd += metrics.estimatedCostUsd;

    console.log(
      `[${ok ? "PASS" : "FAIL"}] #${item.id} | tools=${metrics.toolCallCount} | ${metrics.latencyMs}ms | "${item.text.slice(0, 45)}..."`
    );
  }

  console.log("\n=== Eval Summary ===");
  console.log(`Intents Run:           ${intents.length}`);
  console.log(`Task Success:          ${passed}/${intents.length} (${((passed / intents.length) * 100).toFixed(1)}%)`);
  console.log(`Constraint Violations: ${violations}`);
  console.log(`Avg Tool Calls:        ${(totalToolCalls / intents.length).toFixed(2)}`);
  console.log(`Avg Latency:           ${Math.round(totalLatencyMs / intents.length)} ms`);
  console.log(`Total Est. Cost:       $${totalCostUsd.toFixed(6)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
