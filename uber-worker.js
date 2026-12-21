// Cache de token OAuth em memória por instância do Worker (evita estourar o limite de 100 tokens/hora da Uber)
const tokenCache = new Map();

function buildCorsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...buildCorsHeaders(),
      "Content-Type": "application/json",
    },
  });
}

async function safeParseJson(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function getUberAccessToken(clientId, clientSecret, forceRefresh = false) {
  const cacheKey = `${clientId}:${clientSecret}`;
  const now = Date.now();
  const cached = tokenCache.get(cacheKey);

  if (!forceRefresh && cached && cached.token && cached.expiresAt > now) {
    return cached.token;
  }

  const authReq = await fetch("https://auth.uber.com/oauth/v2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "client_credentials",
      scope: "eats.deliveries",
    }),
  });

  const authData = await safeParseJson(authReq);
  if (!authReq.ok || !authData.access_token) {
    const err = new Error("Erro auth Uber: " + JSON.stringify(authData));
    err.status = authReq.status >= 400 && authReq.status < 600 ? authReq.status : 502;
    throw err;
  }

  // Uber costuma retornar expires_in = 2592000s (30 dias). Guardamos com margem de seguranca de 5 min.
  const expiresInSec = Number(authData.expires_in) || 3600;
  const ttlMs = Math.max(60 * 1000, (expiresInSec - 300) * 1000);
  tokenCache.set(cacheKey, {
    token: authData.access_token,
    expiresAt: now + ttlMs,
  });

  return authData.access_token;
}

async function callUberApiWithRetry(url, initBuilder, clientId, clientSecret) {
  let token = await getUberAccessToken(clientId, clientSecret, false);
  let res = await fetch(url, initBuilder(token));

  // Se o token em cache tiver sido invalidado pela Uber (401), renova uma única vez
  if (res.status === 401) {
    token = await getUberAccessToken(clientId, clientSecret, true);
    res = await fetch(url, initBuilder(token));
  }

  const data = await safeParseJson(res);
  return { res, data };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: buildCorsHeaders() });
    }

    try {
      const url = new URL(request.url);

      if (request.method === "POST" && url.pathname === "/criar-entrega") {
        const body = await request.json();
        const { clientId, clientSecret, customerId, orderDetails } = body || {};

        if (!clientId || !clientSecret || !customerId) {
          return jsonResponse({ error: "Credenciais ausentes." }, 400);
        }

        const { res: deliveryReq, data: deliveryData } = await callUberApiWithRetry(
          `https://api.uber.com/v1/customers/${customerId}/deliveries`,
          (token) => ({
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(orderDetails),
          }),
          clientId,
          clientSecret
        );

        if (!deliveryReq.ok) {
          return jsonResponse(
            { error: "Erro criar entrega: " + JSON.stringify(deliveryData), details: deliveryData },
            deliveryReq.status >= 400 && deliveryReq.status < 600 ? deliveryReq.status : 502
          );
        }

        return jsonResponse({ success: true, delivery: deliveryData }, 200);
      }

      if (request.method === "POST" && url.pathname === "/cancelar-entrega") {
        const body = await request.json();
        const { clientId, clientSecret, customerId, deliveryId } = body || {};

        if (!clientId || !clientSecret || !customerId || !deliveryId) {
          return jsonResponse({ error: "Parâmetros ausentes." }, 400);
        }

        const { res: cancelReq, data: cancelData } = await callUberApiWithRetry(
          `https://api.uber.com/v1/customers/${customerId}/deliveries/${deliveryId}/cancel`,
          (token) => ({
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
          }),
          clientId,
          clientSecret
        );

        if (!cancelReq.ok) {
          return jsonResponse(
            { error: "Erro cancelar entrega: " + JSON.stringify(cancelData), details: cancelData },
            cancelReq.status >= 400 && cancelReq.status < 600 ? cancelReq.status : 502
          );
        }

        return jsonResponse({ success: true, delivery: cancelData }, 200);
      }

      if (request.method === "POST" && url.pathname === "/status-entrega") {
        const body = await request.json();
        const { clientId, clientSecret, customerId, deliveryId } = body || {};

        if (!clientId || !clientSecret || !customerId || !deliveryId) {
          return jsonResponse({ error: "Parâmetros ausentes." }, 400);
        }

        const { res: statusReq, data: statusData } = await callUberApiWithRetry(
          `https://api.uber.com/v1/customers/${customerId}/deliveries/${deliveryId}`,
          (token) => ({
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
          clientId,
          clientSecret
        );

        if (!statusReq.ok) {
          return jsonResponse(
            { error: "Erro consultar entrega: " + JSON.stringify(statusData), details: statusData },
            statusReq.status >= 400 && statusReq.status < 600 ? statusReq.status : 502
          );
        }

        return jsonResponse({ success: true, delivery: statusData }, 200);
      }

      return new Response("Not found", { status: 404, headers: buildCorsHeaders() });
    } catch (e) {
      const status = e && e.status >= 400 && e.status < 600 ? e.status : 500;
      return jsonResponse({ error: e?.message || "Erro interno no Worker Uber." }, status);
    }
  },
};
