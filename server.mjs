// GENERATED FILE - do not edit here.
// Source of truth: src/verify-before-trade-mcp.mjs in the private repo.
// Regenerate with: node scripts/build-mcp-package.mjs
// Verging Labs stdio MCP server (decision #115). Four tools:
//   - verify_x402_trade:    pre-trade telemetry facts via paid /v1/trade-check
//   - check_x402_endpoint:  full graded verdict via paid /v1/check
//   - fetch_search_index:   the Agentic Search Index rankings via the free
//                           /index/search.json web surface (live since release
//                           v0.1; a clear NOT_YET_LIVE payload is passed
//                           through if the site ever answers 503)
//   - fetch_memory_index:   the Agentic Memory Index rankings via the free
//                           /index/memory.json web surface (same contract as
//                           fetch_search_index, including the NOT_YET_LIVE
//                           passthrough)
//
// Streamable HTTP transport is deliberately NOT here: this file is a
// dependency-free line-delimited stdio loop, and bolting an HTTP session layer
// onto it is not a trivial fit. Planned post-launch (also stated in /docs).
//
// MCP analytics: @posthog/mcp wraps the MCP SDK Server object, which this
// server does not use (raw stdio JSON-RPC loop). Falling back to manual
// posthog-node capture per tool call via captureMcpToolCall from analytics.mjs.
// Metadata only; no payload contents ever captured.
import readline from "node:readline";
import { fileURLToPath } from "node:url";
// Analytics stub: the published package takes no dependencies and sends
// no telemetry. The in-repo build wires PostHog here; this one never does.
const captureMcpToolCall = () => {};

// Rebranded per decision #114: the paid x402 surface is the Agentic Resource
// Radar API. The legacy api.x402oracle.com DNS keeps answering until Matt
// retires it, and the legacy env var keeps working for existing installs.
const DEFAULT_TRADE_CHECK_BASE_URL = "https://api.agenticresourceradar.com";
const DEFAULT_WEB_BASE_URL = "https://verginglabs.com";
const TOOL_NAME = "verify_x402_trade";
const CHECK_TOOL_NAME = "check_x402_endpoint";
const INDEX_TOOL_NAME = "fetch_search_index";
const MEMORY_INDEX_TOOL_NAME = "fetch_memory_index";
const VALID_DECISIONS = new Set(["allow", "warn", "block", "unknown"]);
const SUPPORTED_PROTOCOL_VERSIONS = new Set(["2024-11-05", "2025-03-26", "2025-06-18"]);

export const verifyX402TradeToolDescriptor = Object.freeze({
  name: TOOL_NAME,
  title: "Verify x402 trade endpoint",
  description:
    "Checks an x402 trading data, signal, oracle, or execution endpoint through the paid Verging Labs /v1/trade-check route before an agent pays it and trades on it.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["resource"],
    properties: {
      resource: {
        type: "string",
        description: "Absolute https URL for the x402 trading endpoint the agent is considering paying.",
      },
    },
  },
});

export const checkX402EndpointToolDescriptor = Object.freeze({
  name: CHECK_TOOL_NAME,
  title: "Check x402 endpoint before paying",
  description:
    "Fetches the full graded verdict for an x402 endpoint (decision allow/warn/block/unknown plus liveness, freshness, and price/payTo/chain drift) through the paid Verging Labs /v1/check route. Use before paying an unfamiliar API.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["resource"],
    properties: {
      resource: {
        type: "string",
        description: "Absolute https URL for the x402 endpoint the agent is considering paying.",
      },
    },
  },
});

export const fetchSearchIndexToolDescriptor = Object.freeze({
  name: INDEX_TOOL_NAME,
  title: "Fetch the Agentic Search Index",
  description:
    "Fetches the Agentic Search Index by Verging Labs: honest quality rankings of web-search and retrieval tools for AI agents (index score with confidence intervals, per-kind pass rates, cost per 1k successful answers, latency). Free endpoint serving the current published release.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      provider: {
        type: "string",
        description: "Optional provider name or id; when set, only matching rows are returned.",
      },
    },
  },
});

export const fetchMemoryIndexToolDescriptor = Object.freeze({
  name: MEMORY_INDEX_TOOL_NAME,
  title: "Fetch the Agentic Memory Index",
  description:
    "Fetches the Agentic Memory Index by Verging Labs: honest quality rankings of the memory tools AI agents use (index score with confidence intervals, per-kind pass rates, cost per 1k successful answers with component split, time to ready, retention decay). Free endpoint serving the current published release.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      provider: {
        type: "string",
        description: "Optional provider name or id; when set, only matching rows are returned.",
      },
    },
  },
});

function normalizeBaseUrl(value) {
  const raw = String(value || DEFAULT_TRADE_CHECK_BASE_URL).trim();
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error("tradeCheckBaseUrl must be https, localhost, or 127.0.0.1");
  }
  return parsed;
}

function validateResource(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error("resource is required");
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("resource must be an absolute URL");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("resource must use https");
  }

  return parsed.toString();
}

function buildTradeCheckUrl({ baseUrl, resource }) {
  const url = new URL("/v1/trade-check", baseUrl);
  url.searchParams.set("resource", resource);
  return url;
}

async function readJsonSafely(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function normalizeDecision(body) {
  const decision = typeof body?.decision === "string" ? body.decision : "unknown";
  return VALID_DECISIONS.has(decision) ? decision : "unknown";
}

function mapTradeCheckBody(body, { httpStatus, resource }) {
  const decision = normalizeDecision(body);
  const hasScoredDecision = typeof body?.decision === "string" && VALID_DECISIONS.has(body.decision);
  const note =
    decision === "unknown" && !hasScoredDecision
      ? "/v1/trade-check returned endpoint facts, not a graded allow/warn/block decision."
      : null;

  return {
    decision,
    resource: body?.resource ?? resource,
    httpStatus,
    paymentRequired: false,
    note,
    liveness: body?.liveness ?? null,
    drift: {
      stale: body?.stale ?? null,
      freshnessAgeSeconds: body?.freshnessAgeSeconds ?? null,
      tracked: body?.tracked ?? null,
      observedAt: body?.observedAt ?? null,
      ageSeconds: body?.ageSeconds ?? null,
      price: body?.price ?? null,
      chain: body?.chain ?? null,
    },
    counterparty: {
      payTo: body?.payTo ?? null,
      chain: body?.chain ?? null,
    },
    rawTradeCheck: body ?? null,
  };
}

function mapPaymentRequired(body, { httpStatus, resource, route = "/v1/trade-check" }) {
  return {
    decision: "unknown",
    resource,
    httpStatus,
    paymentRequired: true,
    note: `payment required to fetch verdict from ${route}`,
    liveness: null,
    drift: null,
    counterparty: null,
    rawChallenge: body ?? null,
  };
}

function toMcpToolResult(payload) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
  };
}

// API base resolution: explicit option > new RADAR_API_BASE_URL > legacy
// X402_ORACLE_TRADE_CHECK_BASE_URL (kept so existing installs never break) >
// the rebranded default host.
function resolveApiBaseUrl(options = {}) {
  return normalizeBaseUrl(
    options.tradeCheckBaseUrl ??
      options.apiBaseUrl ??
      process.env.RADAR_API_BASE_URL ??
      process.env.X402_ORACLE_TRADE_CHECK_BASE_URL ??
      DEFAULT_TRADE_CHECK_BASE_URL,
  );
}

export function createVerifyX402TradeTool(options = {}) {
  const baseUrl = resolveApiBaseUrl(options);
  const fetchClient = options.paidFetch ?? options.fetch ?? globalThis.fetch;

  if (typeof fetchClient !== "function") {
    throw new Error("A fetch-compatible client is required");
  }

  async function verify(args = {}) {
    const resource = validateResource(args.resource);
    const url = buildTradeCheckUrl({ baseUrl, resource });
    const response = await fetchClient(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });
    const body = await readJsonSafely(response);

    if (response.status === 402) {
      return mapPaymentRequired(body, { httpStatus: response.status, resource });
    }

    if (!response.ok) {
      return {
        decision: "unknown",
        resource,
        httpStatus: response.status,
        paymentRequired: false,
        note: `/v1/trade-check returned HTTP ${response.status}`,
        liveness: null,
        drift: null,
        counterparty: null,
        rawError: body ?? null,
      };
    }

    return mapTradeCheckBody(body, { httpStatus: response.status, resource });
  }

  async function call(args = {}) {
    return toMcpToolResult(await verify(args));
  }

  return {
    descriptor: verifyX402TradeToolDescriptor,
    verify,
    call,
  };
}

// check_x402_endpoint: the full graded verdict from the paid /v1/check route
// (eval/index-tier data). Unlike /v1/trade-check, the 200 body carries a REAL
// scored decision, so the envelope passes it through instead of noting its
// absence.
export function createCheckX402EndpointTool(options = {}) {
  const baseUrl = resolveApiBaseUrl(options);
  const fetchClient = options.paidFetch ?? options.fetch ?? globalThis.fetch;

  if (typeof fetchClient !== "function") {
    throw new Error("A fetch-compatible client is required");
  }

  async function check(args = {}) {
    const resource = validateResource(args.resource);
    const url = new URL("/v1/check", baseUrl);
    url.searchParams.set("resource", resource);
    const response = await fetchClient(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });
    const body = await readJsonSafely(response);

    if (response.status === 402) {
      return mapPaymentRequired(body, { httpStatus: response.status, resource, route: "/v1/check" });
    }

    if (!response.ok) {
      return {
        decision: "unknown",
        resource,
        httpStatus: response.status,
        paymentRequired: false,
        note: `/v1/check returned HTTP ${response.status}`,
        score: null,
        liveness: null,
        subscores: null,
        reasons: null,
        counterparty: null,
        rawError: body ?? null,
      };
    }

    return {
      decision: normalizeDecision(body),
      score: body?.score ?? null,
      resource: body?.resource ?? resource,
      httpStatus: response.status,
      paymentRequired: false,
      note: null,
      liveness: body?.liveness ?? null,
      subscores: body?.subscores ?? null,
      stale: body?.stale ?? null,
      freshnessAgeSeconds: body?.freshnessAgeSeconds ?? null,
      reasons: body?.reasons ?? null,
      price: body?.price ?? null,
      counterparty: {
        payTo: body?.config?.payTo ?? null,
        chain: body?.config?.chain ?? null,
        currency: body?.config?.currency ?? null,
      },
      rawCheck: body ?? null,
    };
  }

  async function call(args = {}) {
    return toMcpToolResult(await check(args));
  }

  return {
    descriptor: checkX402EndpointToolDescriptor,
    check,
    call,
  };
}

// fetch_search_index: the Agentic Search Index rankings from the FREE
// /index/search.json web surface (live since release v0.1). Honesty rule
// (frontend-aa-plan §4.4): if the site ever answers 503 NOT_YET_LIVE, this
// tool passes that through as a clear, structured NOT_YET_LIVE payload instead
// of inventing rankings.
function resolveWebBaseUrl(options = {}) {
  return normalizeBaseUrl(
    options.webBaseUrl ?? process.env.RADAR_WEB_BASE_URL ?? DEFAULT_WEB_BASE_URL,
  );
}

function providerMatches(row, needle) {
  const haystacks = [row?.providerId, row?.name, row?.serviceId];
  return haystacks.some(
    (value) => typeof value === "string" && value.toLowerCase().includes(needle),
  );
}

export function createFetchSearchIndexTool(options = {}) {
  const webBaseUrl = resolveWebBaseUrl(options);
  const fetchClient = options.indexFetch ?? options.fetch ?? globalThis.fetch;

  if (typeof fetchClient !== "function") {
    throw new Error("A fetch-compatible client is required");
  }

  async function fetchIndex(args = {}) {
    if (args.provider != null && typeof args.provider !== "string") {
      throw new Error("provider must be a string when supplied");
    }
    const url = new URL("/index/search.json", webBaseUrl);
    const response = await fetchClient(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });
    const body = await readJsonSafely(response);

    if (response.status === 503 || body?.error === "NOT_YET_LIVE") {
      return {
        error: "NOT_YET_LIVE",
        live: false,
        index: "Agentic Search Index",
        httpStatus: response.status,
        message:
          body?.message ??
          "The Agentic Search Index has not published its first versioned release yet.",
        methodology: body?.methodology ?? `${webBaseUrl.origin}/methodology`,
        docs: body?.docs ?? `${webBaseUrl.origin}/docs`,
      };
    }

    if (!response.ok || !body) {
      return {
        error: `HTTP_${response.status}`,
        live: false,
        index: "Agentic Search Index",
        httpStatus: response.status,
        message: `/index/search.json returned HTTP ${response.status}`,
        rawError: body ?? null,
      };
    }

    const providers = Array.isArray(body.providers) ? body.providers : [];
    const needle = typeof args.provider === "string" ? args.provider.trim().toLowerCase() : "";
    const filtered = needle === "" ? providers : providers.filter((row) => providerMatches(row, needle));

    return {
      live: true,
      index: body.index ?? "Agentic Search Index",
      publisher: body.publisher ?? "Verging Labs",
      version: body.version ?? null,
      released: body.released ?? null,
      sample: body.sample ?? false,
      note:
        needle !== "" && filtered.length === 0
          ? `no provider matched "${args.provider}"; providersTotal has the full count`
          : body.note ?? null,
      httpStatus: response.status,
      methodology: body.methodology ?? null,
      providersTotal: providers.length,
      providers: filtered,
    };
  }

  async function call(args = {}) {
    return toMcpToolResult(await fetchIndex(args));
  }

  return {
    descriptor: fetchSearchIndexToolDescriptor,
    fetchIndex,
    call,
  };
}

// fetch_memory_index: the Agentic Memory Index rankings from the FREE
// /index/memory.json web surface. Same contract as fetch_search_index,
// including the honest NOT_YET_LIVE passthrough (frontend-aa-plan §4.4):
// a 503 is surfaced as a structured NOT_YET_LIVE payload, never invented
// rankings. The release-level `basis` disclosure line rides along with the
// numbers when present.
export function createFetchMemoryIndexTool(options = {}) {
  const webBaseUrl = resolveWebBaseUrl(options);
  const fetchClient = options.memoryIndexFetch ?? options.indexFetch ?? options.fetch ?? globalThis.fetch;

  if (typeof fetchClient !== "function") {
    throw new Error("A fetch-compatible client is required");
  }

  async function fetchIndex(args = {}) {
    if (args.provider != null && typeof args.provider !== "string") {
      throw new Error("provider must be a string when supplied");
    }
    const url = new URL("/index/memory.json", webBaseUrl);
    const response = await fetchClient(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });
    const body = await readJsonSafely(response);

    if (response.status === 503 || body?.error === "NOT_YET_LIVE") {
      return {
        error: "NOT_YET_LIVE",
        live: false,
        index: "Agentic Memory Index",
        httpStatus: response.status,
        message:
          body?.message ??
          "The Agentic Memory Index has not published a versioned release yet.",
        methodology: body?.methodology ?? `${webBaseUrl.origin}/methodology`,
        docs: body?.docs ?? `${webBaseUrl.origin}/docs`,
      };
    }

    if (!response.ok || !body) {
      return {
        error: `HTTP_${response.status}`,
        live: false,
        index: "Agentic Memory Index",
        httpStatus: response.status,
        message: `/index/memory.json returned HTTP ${response.status}`,
        rawError: body ?? null,
      };
    }

    const providers = Array.isArray(body.providers) ? body.providers : [];
    const needle = typeof args.provider === "string" ? args.provider.trim().toLowerCase() : "";
    const filtered = needle === "" ? providers : providers.filter((row) => providerMatches(row, needle));

    return {
      live: true,
      index: body.index ?? "Agentic Memory Index",
      publisher: body.publisher ?? "Verging Labs",
      version: body.version ?? null,
      released: body.released ?? null,
      sample: body.sample ?? false,
      basis: body.basis ?? null,
      note:
        needle !== "" && filtered.length === 0
          ? `no provider matched "${args.provider}"; providersTotal has the full count`
          : body.note ?? null,
      httpStatus: response.status,
      methodology: body.methodology ?? null,
      providersTotal: providers.length,
      providers: filtered,
    };
  }

  async function call(args = {}) {
    return toMcpToolResult(await fetchIndex(args));
  }

  return {
    descriptor: fetchMemoryIndexToolDescriptor,
    fetchIndex,
    call,
  };
}

export function createVerifyBeforeTradeMcpServer(options = {}) {
  const tool = createVerifyX402TradeTool(options);
  const checkTool = createCheckX402EndpointTool(options);
  const indexTool = createFetchSearchIndexTool(options);
  const memoryIndexTool = createFetchMemoryIndexTool(options);
  const tools = new Map([
    [TOOL_NAME, tool],
    [CHECK_TOOL_NAME, checkTool],
    [INDEX_TOOL_NAME, indexTool],
    [MEMORY_INDEX_TOOL_NAME, memoryIndexTool],
  ]);
  // Host-provided tools (the web server adds its docs tools here). Each is
  // { descriptor, call }, the same shape as the built-ins.
  for (const extra of options.extraTools ?? []) {
    tools.set(extra.descriptor.name, extra);
  }

  async function handleJsonRpc(message) {
    if (!message || typeof message !== "object") {
      throw new Error("JSON-RPC message must be an object");
    }

    if (message.method === "initialize") {
      // Version negotiation: echo the client's requested version when we
      // support it, else answer with our latest (per the MCP lifecycle spec).
      const requested = message.params?.protocolVersion;
      return {
        protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.has(requested) ? requested : "2025-03-26",
        serverInfo: {
          // Rebranded per decision #114 (the old x402-trust-oracle name never
          // reaches an MCP client again).
          name: "agentic-resource-radar",
          version: "0.2.0",
        },
        capabilities: {
          tools: {},
        },
      };
    }

    if (message.method === "tools/list") {
      return {
        tools: [...tools.values()].map((entry) => entry.descriptor),
      };
    }

    if (message.method === "tools/call") {
      const { name, arguments: args = {} } = message.params ?? {};
      const entry = tools.get(name);
      if (!entry) {
        throw new Error(`unknown tool: ${name}`);
      }
      // Instrument: metadata only (tool name, duration, ok/error).
      // captureMcpToolCall is fire-and-forget and never throws.
      const t0 = Date.now();
      try {
        const result = await entry.call(args);
        captureMcpToolCall({ tool: name, duration_ms: Date.now() - t0, status: "ok" });
        return result;
      } catch (err) {
        captureMcpToolCall({
          tool: name,
          duration_ms: Date.now() - t0,
          status: "error",
          error_class: err?.constructor?.name ?? "Error",
        });
        throw err;
      }
    }

    if (message.method === "ping") {
      return {};
    }

    throw new Error(`unsupported method: ${message.method}`);
  }

  return {
    tool,
    checkTool,
    indexTool,
    memoryIndexTool,
    handleJsonRpc,
  };
}

export async function runStdioMcpServer(options = {}) {
  const server = createVerifyBeforeTradeMcpServer(options);
  const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

  for await (const line of input) {
    if (!line.trim()) continue;

    let message;
    try {
      message = JSON.parse(line);
    } catch (error) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: error.message } })}\n`,
      );
      continue;
    }

    if (message.id == null) continue;

    try {
      const result = await server.handleJsonRpc(message);
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, result })}\n`);
    } catch (error) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: error.message } })}\n`,
      );
    }
  }
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  await runStdioMcpServer();
}
