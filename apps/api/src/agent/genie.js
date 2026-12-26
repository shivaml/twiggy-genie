import { GoogleGenAI } from "@google/genai";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { buildSystemPrompt } from "./prompt.js";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

async function generateWithRetry(params, maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      const msg = String(err?.message || "");
      const retryable =
        msg.includes("429") ||
        msg.includes("503") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("UNAVAILABLE");
      if (!retryable || attempt === maxAttempts) throw err;
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}

const weatherCache = new Map(); // city -> { value, cachedAt }
const WEATHER_TTL_MS = 10 * 60 * 1000;
let cachedDeclarations = null;

function mcpToolsToGeminiDeclarations(mcpTools) {
  if (cachedDeclarations) return cachedDeclarations;
  cachedDeclarations = mcpTools.map((t) => ({
    name: t.name,
    description: t.description || "",
    parametersJsonSchema: t.inputSchema || { type: "object", properties: {} },
  }));
  return cachedDeclarations;
}

export async function getCityWeather(city) {
  const cached = weatherCache.get(city);
  if (cached && Date.now() - cached.cachedAt < WEATHER_TTL_MS) {
    return cached.value;
  }

  const key = process.env.OPENWEATHER_API_KEY;
  if (!key) {
    const fallback = {
      Bengaluru: "Cool & breezy (22°C)",
      Mumbai: "Warm & humid (30°C)",
      Delhi: "Crisp & clear (24°C)",
      Hyderabad: "Mild & sunny (28°C)",
      Chennai: "Warm coastal breeze (31°C)",
      Pune: "Pleasant & mild (25°C)",
    };
    const val = fallback[city] || "Pleasant (26°C)";
    weatherCache.set(city, { value: val, cachedAt: Date.now() });
    return val;
  }

  try {
    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)},IN&units=metric&appid=${key}`
    );
    if (!res.ok) return "Pleasant";
    const data = await res.json();
    const desc = data.weather?.[0]?.description || "clear";
    const temp = Math.round(data.main?.temp ?? 26);
    const val = `${desc} (${temp}°C)`;
    weatherCache.set(city, { value: val, cachedAt: Date.now() });
    return val;
  } catch {
    return "Pleasant";
  }
}

export async function runGenieTurn({
  token,
  user,
  history = [],
  userMessage,
  pastOrders = [],
  mcpUrl,
  onEvent = () => {},
}) {
  const startedAt = Date.now();
  const baseUrl = mcpUrl || `http://127.0.0.1:${process.env.PORT || 3001}/mcp`;

  const transport = new StreamableHTTPClientTransport(new URL(baseUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const mcpClient = new Client({ name: "genie-agent", version: "1.0.0" });
  await mcpClient.connect(transport);

  try {
    const { tools } = await mcpClient.listTools();
    const functionDeclarations = mcpToolsToGeminiDeclarations(tools);
    const weather = await getCityWeather(user.city);
    const systemInstruction = buildSystemPrompt({ user, pastOrders, weather });

    const contents = [
      ...history.slice(-16).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      { role: "user", parts: [{ text: userMessage }] },
    ];

    const toolTrace = [];
    let promptTokens = 0;
    let outputTokens = 0;
    let finalText = "";

    for (let step = 0; step < 8; step++) {
      const response = await generateWithRetry({
        model: MODEL,
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations }],
        },
      });

      promptTokens += response.usageMetadata?.promptTokenCount || 0;
      outputTokens += response.usageMetadata?.candidatesTokenCount || 0;

      const calls = response.functionCalls;
      if (!calls || calls.length === 0) {
        finalText = response.text || "";
        break;
      }

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) {
        contents.push(modelContent);
      } else {
        contents.push({
          role: "model",
          parts: calls.map((c) => ({
            functionCall: { name: c.name, args: c.args || {} },
          })),
        });
      }

      const responseParts = [];
      for (const call of calls) {
        onEvent({ type: "tool_call", name: call.name, args: call.args || {} });

        const mcpRes = await mcpClient.callTool({
          name: call.name,
          arguments: call.args || {},
        });

        const rawText = mcpRes.content?.[0]?.text || "{}";
        let parsed;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = { raw: rawText };
        }

        const traceEntry = {
          name: call.name,
          args: call.args || {},
          result: parsed,
          isError: Boolean(mcpRes.isError),
        };
        toolTrace.push(traceEntry);
        onEvent({ type: "tool_result", ...traceEntry });

        responseParts.push({
          functionResponse: {
            name: call.name,
            response: parsed,
          },
        });
      }

      contents.push({ role: "user", parts: responseParts });
    }

    onEvent({ type: "text", text: finalText });

    const latencyMs = Date.now() - startedAt;
    // Approximate Gemini Flash pricing ($0.15/1M input, $0.60/1M output)
    const estimatedCostUsd =
      (promptTokens * 0.15 + outputTokens * 0.6) / 1_000_000;

    return {
      text: finalText,
      toolCalls: toolTrace,
      metrics: {
        toolCallCount: toolTrace.length,
        latencyMs,
        promptTokens,
        outputTokens,
        estimatedCostUsd: Number(estimatedCostUsd.toFixed(6)),
      },
    };
  } finally {
    await mcpClient.close().catch(() => {});
  }
}
