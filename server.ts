import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import Stripe from 'stripe';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import admin from 'firebase-admin';
import { initWhatsappBot, getWhatsappQr, getWhatsappStatus, stopWhatsappSession } from './whatsapp-bot.js';

// Initialize Firebase Admin for Push Notifications
try {
  let adminConfig = {};
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    adminConfig = {
      credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON))
    };
  } else {
    // Fallback to the known service account credentials
    const SERVICE_ACCOUNT = {
      projectId: "topfood-9ff42",
      privateKey: "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC9rotbOIBSEFeO\nTNL1wOnHxuvm5CmJYlHz5bw+sZJH3OHgZLfbPcQ5QjiUVyeM8uJVOI6ZEHbGKtGL\nFhnwfw9CSI5utSk120QkOJO0RqR59U9l6RimJbRLT8VYOEnzV5JdkmcGC7LAOjeG\nz8go3oUfJkx51zCk9H8TlJ+XNOxdqBnTwHuz/D/UiQtkjseDvqQQrRL3yTO9HmmQ\nZxvYiujSj65NRXRKltWaUqJUfq+Fm6GzaxSbSsx/2PkVcCfgJYdZ0CJ6UE5cuDQd\nCvVvXvNEwW6t92A8FZH27iW4IBWsOTv7zB59pj+E/USBEF903NFLAPVtbNsfmLGo\n2m5CTxUnAgMBAAECggEACjp1TU/4q3QyJHxEC/iBIsK5SdQX4U6p+Kr0wbS1nKZu\nj7keqPXltOi7QFSKz3Dxf4LzPZHDtd/tOMDSWUOgwQREmfeu5zaRsBpU7K26hNET\nnP061QrHdCAzFhTC+BpKzDzuzUaoNvFsuRpPQtTs/McF7LQL7Xk5uQaUrISwEkS8\nZbV6ErYjoYAUGSewA/Okfju2go2tejXcfjBabB0Hl0HcirN0HjF3+cSfI/JmxpEi\np3qXpT8erVGOjJ6+wc7j6E5o0YUit8fu2xpFDW9xs/xVEZTB4ZHXxeO3mmGij0CZ\nIwtupeFIJdnwUuMOvFQUjb7eqhDZTuyHbBWBL6tTMQKBgQD2b4L0Sxe5hbX+T3+M\no+IrEDY4MAPOMvFjzU2AyF2G0wGJQUuPQcd//SQY6nXurruPs5eCDOGuns+Vw+n2\nRzrglzsEav2u/k9mCs99aA71g3eBHNfIsbH9lQf4hwMbRroq8ecKV1awd+xsy8Lp\nvI1b/GZb/nTJmZugNw1ENKsPJQKBgQDFCyY4JcxzNcgRxh3HJI7uN6Xi386qp6JS\nsFlz6YjSjEWTQik15vA1prNTCywNHr3KYosNR6eQl0bTcQOPAPb8lhT2qHZj5vuF\nRGxtLx43KwwiKfuOY7n5huFJlLMmFd/RLFWr4xeiPN6OoTWVDuN1wRl7qmeGdOeZ\n4CGuYxT3WwKBgQDRkfFGuRl67wffNlIdEz2CK65ASCzkTRRVMEGptDs9LfJPfBS6\nxlDXOjpZagJSsYvV3/+HXFcMPggAr/QmOVsLpfBNiIMmLyTsfWMIndai2WNmjFXB\nWcQpB3UY2BA/QP2PCdrWQ4H4XnPT7dBbH7sDL/kIYLOGwjfDny2MBFI4dQKBgBk0\nTuQ5uYg3JetYGzEA9SN1jMuTcz0TCklnc1nHUpAUD0ZB3UGe07UZKLEDqdPXzdEY\nf87oDoAJSa78MsdVCULP88iFTfeDcULfuLrSnxvRbtDj6+CP0xce8KxXz/6cJ6/6\n6s580uYWwSUfa9owOFo0pAzUhD+HrqRZLhW/aMwnAoGAdIThRy3Qz+1kf7NFE5J6\nFntmHkC/dO/I+hTemAZCfZ+ayrfS2L1pvEeWeOna8GNBBMkKCWlsxBIVLOuJWRZj\nPWlViqgUflTwQN42RtSZ82lScGcaQenH/DCvF9e0FVfUO/IqzJKi8ZIU1OKMUpdJ\nhavTsJSAHClE6VVDhABnMjM=\n-----END PRIVATE KEY-----\n".replace(/\\n/g, '\n'),
      clientEmail: "firebase-adminsdk-fbsvc@topfood-9ff42.iam.gserviceaccount.com"
    };
    adminConfig = {
      credential: admin.credential.cert(SERVICE_ACCOUNT)
    };
  }
  admin.initializeApp(adminConfig);
  console.log("Firebase Admin initialized with credential fallback for Push Notifications.");
} catch (error) {
  console.warn("Could not initialize Firebase Admin. Push notifications via server won't work until FIREBASE_SERVICE_ACCOUNT_JSON is set.", error);
}

const firebaseConfig = {
  apiKey: "AIzaSyCtz-4cniRtbA_rdxAE26-uOA_ji3Xz4RU",
  authDomain: "topfood-9ff42.firebaseapp.com",
  projectId: "topfood-9ff42",
  storageBucket: "topfood-9ff42.firebasestorage.app",
  messagingSenderId: "49269002867",
  appId: "1:49269002867:web:1ea3437d3e74e0671c1006"
};

const db = admin.apps.length > 0 ? admin.firestore() : null;
const resolvedDirname = typeof __dirname !== 'undefined'
  ? __dirname
  : (typeof import.meta !== 'undefined' && import.meta.url
      ? path.dirname(fileURLToPath(import.meta.url))
      : process.cwd());

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Standard robust CORS configuration that handles all preflight requests gracefully
  app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-Requested-With"],
    optionsSuccessStatus: 200
  }));

  app.use(express.json());

  // In-memory catalog and image cache for sub-second mobile responses and zero-cost repeated reads
  interface CachedStoreCatalog {
    data: any;
    timestamp: number;
  }
  const storeCatalogMemoryCache = new Map<string, CachedStoreCatalog>();
  const CATALOG_CACHE_TTL_MS = 60 * 1000; // 60 seconds

  const imageBufferCache = new Map<string, { buffer: Buffer; mime: string }>();

  function serveImageBufferOrRedirect(raw: string | undefined | null, res: express.Response) {
    if (!raw) return res.status(404).send("Not found");
    if (!raw.startsWith("data:")) {
      return res.redirect(raw);
    }
    const match = raw.match(/^data:([a-zA-Z0-9\/+-]+);base64,(.+)$/);
    if (!match) return res.status(400).send("Invalid image format");
    const mime = match[1];
    const buffer = Buffer.from(match[2], "base64");
    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
    return res.send(buffer);
  }

  // Fast image delivery endpoints with disk/browser caching
  app.get("/api/product-image/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const cached = imageBufferCache.get(`prod_${id}`);
      if (cached) {
        res.setHeader("Content-Type", cached.mime);
        res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
        return res.send(cached.buffer);
      }
      const dbAdmin = admin.firestore();
      const docSnap = await dbAdmin.collection("products").doc(id).get();
      if (!docSnap.exists) return res.status(404).send("Product not found");
      const img = docSnap.data()?.image;
      if (!img) return res.status(404).send("No image");
      if (img.startsWith("data:")) {
        const match = img.match(/^data:([a-zA-Z0-9\/+-]+);base64,(.+)$/);
        if (match) {
          const item = { mime: match[1], buffer: Buffer.from(match[2], "base64") };
          if (imageBufferCache.size < 500) imageBufferCache.set(`prod_${id}`, item);
          res.setHeader("Content-Type", item.mime);
          res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
          return res.send(item.buffer);
        }
      }
      return serveImageBufferOrRedirect(img, res);
    } catch (e: any) {
      console.error("Error serving product image:", e);
      res.status(500).send("Error");
    }
  });

  app.get("/api/logo-image/:storeId", async (req, res) => {
    try {
      const storeId = req.params.storeId;
      const cached = imageBufferCache.get(`logo_${storeId}`);
      if (cached) {
        res.setHeader("Content-Type", cached.mime);
        res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
        return res.send(cached.buffer);
      }
      const dbAdmin = admin.firestore();
      const docSnap = await dbAdmin.collection("restaurantProfile").doc(`${storeId}_logo`).get();
      if (!docSnap.exists) return res.status(404).send("Logo not found");
      const logo = docSnap.data()?.logo;
      if (logo && logo.startsWith("data:")) {
        const match = logo.match(/^data:([a-zA-Z0-9\/+-]+);base64,(.+)$/);
        if (match) {
          const item = { mime: match[1], buffer: Buffer.from(match[2], "base64") };
          imageBufferCache.set(`logo_${storeId}`, item);
          res.setHeader("Content-Type", item.mime);
          res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
          return res.send(item.buffer);
        }
      }
      return serveImageBufferOrRedirect(logo, res);
    } catch (e: any) {
      console.error("Error serving logo:", e);
      res.status(500).send("Error");
    }
  });

  app.get("/api/banner-image/:storeId/:index", async (req, res) => {
    try {
      const { storeId, index } = req.params;
      const cacheKey = `banner_${storeId}_${index}`;
      const cached = imageBufferCache.get(cacheKey);
      if (cached) {
        res.setHeader("Content-Type", cached.mime);
        res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
        return res.send(cached.buffer);
      }
      const dbAdmin = admin.firestore();
      const docSnap = await dbAdmin.collection("restaurantProfile").doc(`${storeId}_banner${index}`).get();
      if (!docSnap.exists) return res.status(404).send("Banner not found");
      const bData = docSnap.data();
      const raw = typeof bData?.banner === "string" ? bData.banner : (bData?.banner?.banner || "");
      if (raw && raw.startsWith("data:")) {
        const match = raw.match(/^data:([a-zA-Z0-9\/+-]+);base64,(.+)$/);
        if (match) {
          const item = { mime: match[1], buffer: Buffer.from(match[2], "base64") };
          imageBufferCache.set(cacheKey, item);
          res.setHeader("Content-Type", item.mime);
          res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
          return res.send(item.buffer);
        }
      }
      return serveImageBufferOrRedirect(raw, res);
    } catch (e: any) {
      console.error("Error serving banner:", e);
      res.status(500).send("Error");
    }
  });

  app.get("/api/store-catalog", async (req, res) => {
    try {
      const storeId = req.query.storeId as string;
      if (!storeId) {
        return res.status(400).json({ error: "storeId é obrigatório" });
      }

      // Check in-memory cache first
      const cached = storeCatalogMemoryCache.get(storeId);
      if (cached && Date.now() - cached.timestamp < CATALOG_CACHE_TTL_MS) {
        res.setHeader("Cache-Control", "public, max-age=30");
        return res.json(cached.data);
      }

      const dbAdmin = admin.firestore();

      // Parallelize queries in the cloud datacenter
      const [profileDoc, logoDoc, b0Doc, b1Doc, b2Doc, catsSnap, prodsSnap] = await Promise.all([
        dbAdmin.collection("restaurantProfile").doc(storeId).get(),
        dbAdmin.collection("restaurantProfile").doc(`${storeId}_logo`).get(),
        dbAdmin.collection("restaurantProfile").doc(`${storeId}_banner0`).get(),
        dbAdmin.collection("restaurantProfile").doc(`${storeId}_banner1`).get(),
        dbAdmin.collection("restaurantProfile").doc(`${storeId}_banner2`).get(),
        dbAdmin.collection("categories").where("storeId", "==", storeId).get(),
        dbAdmin.collection("products").where("storeId", "==", storeId).get(),
      ]);

      if (!profileDoc.exists) {
        return res.status(404).json({ error: "Loja não encontrada", exists: false });
      }

      const profile = { id: profileDoc.id, ...profileDoc.data() };
      const hasLogo = logoDoc.exists && logoDoc.data()?.logo;
      const logo = hasLogo
        ? (logoDoc.data().logo.startsWith("data:") ? `/api/logo-image/${storeId}` : logoDoc.data().logo)
        : null;
      
      const banners: any[] = [];
      if (b0Doc.exists && b0Doc.data()?.banner) {
        const b = b0Doc.data().banner;
        const bStr = typeof b === "string" ? b : (b.banner || "");
        banners.push({
          banner: bStr.startsWith("data:") ? `/api/banner-image/${storeId}/0` : bStr,
          linkUrl: b0Doc.data().linkUrl || ""
        });
      }
      if (b1Doc.exists && b1Doc.data()?.banner) {
        const b = b1Doc.data().banner;
        const bStr = typeof b === "string" ? b : (b.banner || "");
        banners.push({
          banner: bStr.startsWith("data:") ? `/api/banner-image/${storeId}/1` : bStr,
          linkUrl: b1Doc.data().linkUrl || ""
        });
      }
      if (b2Doc.exists && b2Doc.data()?.banner) {
        const b = b2Doc.data().banner;
        const bStr = typeof b === "string" ? b : (b.banner || "");
        banners.push({
          banner: bStr.startsWith("data:") ? `/api/banner-image/${storeId}/2` : bStr,
          linkUrl: b2Doc.data().linkUrl || ""
        });
      }

      const categories: any[] = [];
      catsSnap.forEach((doc) => {
        categories.push({ id: doc.id, ...doc.data() });
      });
      categories.sort((a, b) => (a.order || 0) - (b.order || 0));

      const products: any[] = [];
      prodsSnap.forEach((doc) => {
        const data = doc.data();
        let img = data.image || "";
        if (img && img.startsWith("data:")) {
          img = `/api/product-image/${doc.id}`;
        }
        products.push({ id: doc.id, ...data, image: img });
      });
      products.sort((a, b) => (a.order || 0) - (b.order || 0));

      const responsePayload = {
        success: true,
        profile,
        logo,
        banners,
        categories,
        products,
        version: (profile as any).menuVersion || 1,
      };

      storeCatalogMemoryCache.set(storeId, {
        data: responsePayload,
        timestamp: Date.now(),
      });

      res.setHeader("Cache-Control", "public, max-age=30");
      return res.json(responsePayload);
    } catch (error: any) {
      console.error("Erro ao obter catálogo da loja:", error);
      res.status(500).json({ error: "Erro interno ao carregar catálogo." });
    }
  });

  app.post("/api/store-catalog/invalidate", (req, res) => {
    const { storeId } = req.body;
    if (storeId) {
      storeCatalogMemoryCache.delete(storeId);
      imageBufferCache.delete(`logo_${storeId}`);
      imageBufferCache.delete(`banner_${storeId}_0`);
      imageBufferCache.delete(`banner_${storeId}_1`);
      imageBufferCache.delete(`banner_${storeId}_2`);
    } else {
      storeCatalogMemoryCache.clear();
      imageBufferCache.clear();
    }
    res.json({ success: true });
  });

  // API route for pushing notifications
  app.post("/api/send-notification", async (req, res) => {
    const { token, title, body, data } = req.body;
    
    if (!token || !title || !body) {
      return res.status(400).json({ error: "Faltam parâmetros obrigatórios (token, title, body)." });
    }

    try {
      const message = {
        notification: {
          title: title,
          body: body,
          image: 'favicon.png'
        },
        data: data || {},
        token: token,
      };

      const response = await admin.messaging().send(message);
      res.json({ success: true, messageId: response });
    } catch (error: any) {
      console.error("Erro ao enviar notificação push:", error);
      res.status(500).json({ error: error.message || "Falha ao enviar notificação." });
    }
  });

  // API route for Uber Direct Delivery
  const uberTokenCache = new Map<string, { token: string; expiresAt: number }>();

  async function getUberAccessTokenCached(clientId: string, clientSecret: string, forceRefresh = false): Promise<string> {
    const cacheKey = `${clientId}:${clientSecret}`;
    const now = Date.now();
    const cached = uberTokenCache.get(cacheKey);
    if (!forceRefresh && cached && cached.token && cached.expiresAt > now) {
      return cached.token;
    }

    const authResponse = await fetch('https://auth.uber.com/oauth/v2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'client_credentials',
        scope: 'eats.deliveries'
      })
    });
    const authData: any = await authResponse.json().catch(() => ({}));
    if (!authResponse.ok || !authData.access_token) {
      const err: any = new Error(`Erro autenticação Uber: ${authData.error_description || JSON.stringify(authData)}`);
      err.status = authResponse.status >= 400 && authResponse.status < 600 ? authResponse.status : 502;
      throw err;
    }

    const expiresInSec = Number(authData.expires_in) || 3600;
    const ttlMs = Math.max(60 * 1000, (expiresInSec - 300) * 1000);
    uberTokenCache.set(cacheKey, { token: authData.access_token, expiresAt: now + ttlMs });
    return authData.access_token;
  }

  async function fetchUberWithTokenRetry(
    url: string,
    initBuilder: (token: string) => RequestInit,
    clientId: string,
    clientSecret: string
  ) {
    let token = await getUberAccessTokenCached(clientId, clientSecret, false);
    let response = await fetch(url, initBuilder(token));
    if (response.status === 401) {
      token = await getUberAccessTokenCached(clientId, clientSecret, true);
      response = await fetch(url, initBuilder(token));
    }
    const text = await response.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    return { response, data };
  }

  app.post("/api/uber-direct/criar-entrega", async (req, res) => {
    const { orderDetails, storeId } = req.body;
    
    try {
      if (!storeId) {
        return res.status(400).json({ error: "Store ID é necessário." });
      }

      // Fetch Uber Direct config from Firestore
      const dbAdmin = admin.firestore();
      const storeDoc = await dbAdmin.collection('restaurantProfile').doc(storeId).get();
      
      if (!storeDoc.exists) {
        return res.status(404).json({ error: "Perfil da loja não encontrado." });
      }

      const storeData = storeDoc.data();
      const uberDirectConfig = storeData?.uberDirect;

      const clientId = uberDirectConfig?.clientId;
      const clientSecret = uberDirectConfig?.clientSecret;
      const customerId = uberDirectConfig?.customerId;

      if (!clientId || !clientSecret || !customerId) {
        return res.status(400).json({ error: "As credenciais da Uber Direct não foram configuradas no Painel." });
      }

      const { response: uberDeliveryRes, data: uberDeliveryData } = await fetchUberWithTokenRetry(
        `https://api.uber.com/v1/customers/${customerId}/deliveries`,
        (accessToken) => ({
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(orderDetails)
        }),
        clientId,
        clientSecret
      );
      
      if (!uberDeliveryRes.ok) {
        const status = uberDeliveryRes.status >= 400 && uberDeliveryRes.status < 600 ? uberDeliveryRes.status : 502;
        return res.status(status).json({ error: `Erro na API Uber: ${JSON.stringify(uberDeliveryData)}`, details: uberDeliveryData });
      }

      res.json({ success: true, delivery: uberDeliveryData });

    } catch (error: any) {
      console.error("Erro na integração Uber Direct:", error);
      const status = error?.status >= 400 && error?.status < 600 ? error.status : 500;
      res.status(status).json({ error: error.message || "Falha ao solicitar entrega na Uber." });
    }
  });

  // API route for Canceling Uber Direct Delivery
  app.post("/api/uber-direct/cancelar-entrega", async (req, res) => {
    const { deliveryId, storeId } = req.body;
    
    try {
      if (!storeId || !deliveryId) {
        return res.status(400).json({ error: "Store ID e Delivery ID são necessários." });
      }

      // Fetch Uber Direct config from Firestore
      const dbAdmin = admin.firestore();
      const storeDoc = await dbAdmin.collection('restaurantProfile').doc(storeId).get();
      
      if (!storeDoc.exists) {
        return res.status(404).json({ error: "Perfil da loja não encontrado." });
      }

      const storeData = storeDoc.data();
      const uberDirectConfig = storeData?.uberDirect;

      const clientId = uberDirectConfig?.clientId;
      const clientSecret = uberDirectConfig?.clientSecret;
      const customerId = uberDirectConfig?.customerId;

      if (!clientId || !clientSecret || !customerId) {
        return res.status(400).json({ error: "As credenciais da Uber Direct não foram configuradas." });
      }

      const { response: uberDeliveryRes, data: uberDeliveryData } = await fetchUberWithTokenRetry(
        `https://api.uber.com/v1/customers/${customerId}/deliveries/${deliveryId}/cancel`,
        (accessToken) => ({
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }),
        clientId,
        clientSecret
      );
      
      if (!uberDeliveryRes.ok) {
        const status = uberDeliveryRes.status >= 400 && uberDeliveryRes.status < 600 ? uberDeliveryRes.status : 502;
        return res.status(status).json({ error: `Erro na API Uber ao cancelar: ${JSON.stringify(uberDeliveryData)}`, details: uberDeliveryData });
      }

      res.json({ success: true, delivery: uberDeliveryData });

    } catch (error: any) {
      console.error("Erro na integração Uber Direct (Cancelamento):", error);
      const status = error?.status >= 400 && error?.status < 600 ? error.status : 500;
      res.status(status).json({ error: error.message || "Falha ao cancelar entrega na Uber." });
    }
  });

  // API route for Checking Uber Direct Delivery Status
  app.post("/api/uber-direct/status-entrega", async (req, res) => {
    const { deliveryId, storeId } = req.body;

    try {
      if (!storeId || !deliveryId) {
        return res.status(400).json({ error: "Store ID e Delivery ID são necessários." });
      }

      const dbAdmin = admin.firestore();
      const storeDoc = await dbAdmin.collection('restaurantProfile').doc(storeId).get();

      if (!storeDoc.exists) {
        return res.status(404).json({ error: "Perfil da loja não encontrado." });
      }

      const storeData = storeDoc.data();
      const uberDirectConfig = storeData?.uberDirect;

      const clientId = uberDirectConfig?.clientId;
      const clientSecret = uberDirectConfig?.clientSecret;
      const customerId = uberDirectConfig?.customerId;

      if (!clientId || !clientSecret || !customerId) {
        return res.status(400).json({ error: "As credenciais da Uber Direct não foram configuradas." });
      }

      const { response: uberStatusRes, data: uberStatusData } = await fetchUberWithTokenRetry(
        `https://api.uber.com/v1/customers/${customerId}/deliveries/${deliveryId}`,
        (accessToken) => ({
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${accessToken}`
          }
        }),
        clientId,
        clientSecret
      );
      if (!uberStatusRes.ok) {
        const status = uberStatusRes.status >= 400 && uberStatusRes.status < 600 ? uberStatusRes.status : 502;
        return res.status(status).json({ error: `Erro na API Uber ao consultar status: ${JSON.stringify(uberStatusData)}`, details: uberStatusData });
      }

      res.json({ success: true, delivery: uberStatusData });
    } catch (error: any) {
      console.error("Erro na integração Uber Direct (Status):", error);
      const status = error?.status >= 400 && error?.status < 600 ? error.status : 500;
      res.status(status).json({ error: error.message || "Falha ao consultar entrega na Uber." });
    }
  });

  // API route for payments
  app.post("/api/create-payment", async (req, res) => {
    const { amount, paymentMethodType, cardToken, email, description, storeId, orderId, phone, customerName, customerEmail, cpfCnpj, asaasCardData } = req.body;
    
    try {
      const projectId = firebaseConfig.projectId;
      const apiKey = firebaseConfig.apiKey;
      const safeStoreId = storeId || "main";
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/restaurantProfile/${safeStoreId}?key=${apiKey}`;
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Falha ao buscar perfil do restaurante (Status: ${response.status})`);
      }
      
      const docData = await response.json();
      const fields = docData.fields || {};
      
      const mpAccessToken = fields.mpAccessToken?.stringValue;
      const stripeSecretKey = fields.stripeSecretKey?.stringValue;
      const abacatePayToken = fields.abacatePayToken?.stringValue;
      const asaasApiKey = fields.asaasApiKey?.stringValue;
      const asaasEnv = fields.asaasEnv?.stringValue || 'production';
      const onlineGateway = fields.onlineGateway?.stringValue || (asaasApiKey ? 'asaas' : 'abacatepay');

      // ASAAS FLOW
      if (onlineGateway === 'asaas' && asaasApiKey) {
        const asaasBaseUrl = asaasEnv === 'sandbox' ? 'https://sandbox.asaas.com/api/v3' : 'https://www.asaas.com/api/v3';

        async function callAsaasApi(endpoint: string, method = 'GET', bodyData: any = null) {
          const res = await fetch(`${asaasBaseUrl}${endpoint}`, {
            method: method,
            headers: {
              'Content-Type': 'application/json',
              'access_token': asaasApiKey,
              'Accept': 'application/json'
            },
            body: bodyData ? JSON.stringify(bodyData) : undefined
          });
          const data = await res.json();
          if (!res.ok || data.errors) {
            const msg = data.errors && data.errors[0] ? data.errors[0].description : JSON.stringify(data);
            throw new Error(`Erro Asaas (${endpoint}): ${msg}`);
          }
          return data;
        }

        let customerId = null;
        const custPhone = (phone || '').replace(/\D/g, '');
        if (custPhone) {
          try {
            const searchRes = await callAsaasApi(`/customers?mobilePhone=${custPhone}`);
            if (searchRes.data && searchRes.data.length > 0) {
              customerId = searchRes.data[0].id;
            }
          } catch (e) { }
        }

        if (!customerId) {
          const newCust = await callAsaasApi('/customers', 'POST', {
            name: customerName || 'Cliente PopFood',
            email: customerEmail || 'cliente@popfood.com',
            mobilePhone: custPhone || '81999999999',
            cpfCnpj: cpfCnpj || undefined,
            notificationDisabled: true
          });
          customerId = newCust.id;
        } else if (cpfCnpj) {
          // Attempt to update customer with CPF/CNPJ if not present
          try {
            await callAsaasApi(`/customers/${customerId}`, 'POST', {
              cpfCnpj: cpfCnpj
            });
          } catch (e) {}
        }

        const dueDateIso = new Date().toISOString().split('T')[0];

        if (paymentMethodType === 'pix') {
          const payRes = await callAsaasApi('/payments', 'POST', {
            customer: customerId,
            billingType: 'PIX',
            value: Number(amount),
            dueDate: dueDateIso,
            description: description || 'Pedido PopFood',
            externalReference: orderId || `ord_${Date.now()}`
          });

          const pixQr = await callAsaasApi(`/payments/${payRes.id}/pixQrCode`);
          let qrImg = pixQr.encodedImage || '';
          if (qrImg && !qrImg.startsWith('data:')) {
            qrImg = 'data:image/png;base64,' + qrImg;
          }

          return res.json({
            provider: 'asaas',
            method: 'pix',
            qrCode: pixQr.payload,
            qrCodeBase64: qrImg,
            paymentId: payRes.id,
            status: payRes.status || 'PENDING'
          });
        } else {
          // If we have custom asaas credit card data, do a transparent card transaction!
          if (asaasCardData) {
            const payRes = await callAsaasApi('/payments', 'POST', {
              customer: customerId,
              billingType: 'CREDIT_CARD',
              value: Number(amount),
              dueDate: dueDateIso,
              description: description || 'Pedido PopFood',
              externalReference: orderId || `ord_${Date.now()}`,
              creditCard: {
                holderName: asaasCardData.holderName,
                number: asaasCardData.number,
                expiryMonth: asaasCardData.expiryMonth,
                expiryYear: asaasCardData.expiryYear,
                ccv: asaasCardData.ccv
              },
              creditCardHolderInfo: {
                name: asaasCardData.holderName,
                email: asaasCardData.email,
                cpfCnpj: asaasCardData.cpfCnpj,
                postalCode: asaasCardData.postalCode,
                addressNumber: asaasCardData.addressNumber,
                phone: custPhone || '81999999999',
                mobilePhone: custPhone || '81999999999'
              }
            });

            return res.json({
              provider: 'asaas',
              method: 'card',
              status: payRes.status || 'CONFIRMED',
              paymentId: payRes.id
            });
          } else {
            // Fallback to Checkout Link if no card data provided
            const payRes = await callAsaasApi('/payments', 'POST', {
              customer: customerId,
              billingType: 'CREDIT_CARD',
              value: Number(amount),
              dueDate: dueDateIso,
              description: description || 'Pedido PopFood',
              externalReference: orderId || `ord_${Date.now()}`
            });

            return res.json({
              provider: 'asaas',
              method: 'checkout',
              url: payRes.invoiceUrl || payRes.bankSlipUrl,
              paymentId: payRes.id
            });
          }
        }
      }

      // ABACATEPAY FLOW
      if (abacatePayToken && onlineGateway === 'abacatepay') {
        let amountCents = Math.round(Number(amount) * 100);
        
        if (paymentMethodType === 'pix') {
          // TRANSPARENT PIX CHECKOUT (Direct QR Code generation)
          const pixPayload = {
              amount: amountCents,
              description: description || 'Pedido PopFood'
          };
          const pixRes = await fetch('https://api.abacatepay.com/v2/transparents/create', {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json', 
                'Authorization': `Bearer ${abacatePayToken}`,
                'Accept': 'application/json'
              },
              body: JSON.stringify(pixPayload)
          });
          const pixData = await pixRes.json();
          if (!pixRes.ok || pixData.error) {
              throw new Error(`Erro AbacatePay (Pix Transparente): ${pixData.error || JSON.stringify(pixData)}`);
          }
          
          const actualPix = pixData.data || pixData;
          return res.json({
              provider: 'abacatepay',
              method: 'pix',
              qrCode: actualPix.brCode,
              qrCodeBase64: actualPix.brCodeBase64,
              paymentId: actualPix.id,
              status: actualPix.status || 'PENDING'
          });
        } else {
          // CREDIT CARD FLOW (FALLBACK - REDIRECT TO CHECKOUT URL)
          // 1. Create a dynamic product for the order
          const prodPayload = {
              externalId: `pedido-${Date.now()}-${Math.floor(Math.random()*1000)}`,
              name: description || 'Pedido PopFood',
              price: amountCents,
              currency: 'BRL'
          };
          const prodRes = await fetch('https://api.abacatepay.com/v2/products/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${abacatePayToken}` },
              body: JSON.stringify(prodPayload)
          });
          const prodData = await prodRes.json();
          if (!prodRes.ok || prodData.error) {
              throw new Error(`Erro AbacatePay (Produto): ${prodData.error || JSON.stringify(prodData)}`);
          }
          
          // 2. Create the checkout
          const origin = req.headers.origin || 'http://localhost:3000';
          const checkoutPayload = {
              items: [{ id: prodData.data.id, quantity: 1 }],
              returnUrl: `${origin}/cliente.html?store=${safeStoreId}&orderId=${orderId || ''}&abacateReturn=1`,
              completionUrl: `${origin}/cliente.html?store=${safeStoreId}&orderId=${orderId || ''}&abacateReturn=1`
          };
          const checkoutRes = await fetch('https://api.abacatepay.com/v2/checkouts/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${abacatePayToken}` },
              body: JSON.stringify(checkoutPayload)
          });
          const checkoutData = await checkoutRes.json();
          if (!checkoutRes.ok || checkoutData.error) {
              throw new Error(`Erro AbacatePay (Checkout): ${checkoutData.error || JSON.stringify(checkoutData)}`);
          }
          
          return res.json({
              provider: 'abacatepay',
              method: 'checkout',
              url: checkoutData.data.url,
              paymentId: checkoutData.data.id
          });
        }
      }

      // MERCADO PAGO FLOW (Preferred)
      if (mpAccessToken) {
        const client = new MercadoPagoConfig({ accessToken: mpAccessToken });
        const payment = new Payment(client);

        if (paymentMethodType === 'pix') {
          const result = await payment.create({
            body: {
              transaction_amount: Number(amount),
              description: description || 'Pedido PopFood',
              payment_method_id: 'pix',
              payer: {
                email: email || 'cliente@exemplo.com'
              },
            }
          });
          return res.json({ 
            provider: 'mercadopago',
            method: 'pix',
            qrCode: result.point_of_interaction?.transaction_data?.qr_code,
            qrCodeBase64: result.point_of_interaction?.transaction_data?.qr_code_base64,
            paymentId: result.id
          });
        } else if (cardToken) {
          // Card flow
          const result = await payment.create({
            body: {
              transaction_amount: Number(amount),
              token: cardToken,
              description: description || 'Pedido PopFood',
              installments: 1,
              payment_method_id: req.body.paymentMethodId,
              payer: {
                email: email || 'cliente@exemplo.com'
              },
            }
          });
          return res.json({ 
            provider: 'mercadopago',
            method: 'card',
            status: result.status,
            paymentId: result.id
          });
        }
      }

      // STRIPE FLOW (Fallback)
      if (stripeSecretKey) {
        const stripe = new Stripe(stripeSecretKey);
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(amount * 100),
          currency: 'brl',
          payment_method_types: [paymentMethodType === 'pix' ? 'pix' : 'card'],
        });
        return res.json({ 
          provider: 'stripe',
          clientSecret: paymentIntent.client_secret 
        });
      }

      return res.status(400).json({ error: "Nenhum método de pagamento online configurado no perfil do restaurante." });
      
    } catch (error: any) {
      console.error("Erro no processamento do pagamento:", error);
      res.status(500).json({ error: error.message || "Erro interno ao processar pagamento" });
    }
  });

  // Check payment status dynamically (polls both AbacatePay and Mercado Pago)
  app.get("/api/check-payment", async (req, res) => {
    let { paymentId, storeId, orderId } = req.query;
    const safeStoreId = (storeId as string) || "main";
    
    try {
      const projectId = firebaseConfig.projectId;
      const apiKey = firebaseConfig.apiKey;

      // If paymentId is missing but orderId is present, try to find the paymentId in Firestore
      if (!paymentId && orderId) {
        try {
          const orderUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/orders/${orderId}?key=${apiKey}`;
          const orderRes = await fetch(orderUrl);
          if (orderRes.ok) {
            const orderDoc = await orderRes.json();
            paymentId = orderDoc.fields?.paymentId?.stringValue;
          }
        } catch (err) {
          console.error("Erro ao buscar paymentId no Firestore:", err);
        }
      }

      if (!paymentId) {
        return res.status(400).json({ error: "Parâmetro paymentId é obrigatório ou não pôde ser encontrado." });
      }

      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/restaurantProfile/${safeStoreId}?key=${apiKey}`;
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Falha ao buscar perfil do restaurante (Status: ${response.status})`);
      }
      
      const docData = await response.json();
      const fields = docData.fields || {};
      const abacatePayToken = fields.abacatePayToken?.stringValue;
      const asaasApiKey = fields.asaasApiKey?.stringValue;
      const asaasEnv = fields.asaasEnv?.stringValue || 'production';
      const onlineGateway = fields.onlineGateway?.stringValue || (asaasApiKey ? 'asaas' : 'abacatepay');
      const mpAccessToken = fields.mpAccessToken?.stringValue;

      let isPaid = false;
      let statusStr = "PENDING";
      let providerStr = "";

      // 1. ASAAS CHECK
      if (asaasApiKey && (onlineGateway === 'asaas' || (paymentId as string).startsWith('pay_'))) {
        providerStr = "asaas";
        const asaasBaseUrl = asaasEnv === 'sandbox' ? 'https://sandbox.asaas.com/api/v3' : 'https://www.asaas.com/api/v3';
        const checkRes = await fetch(`${asaasBaseUrl}/payments/${paymentId}`, {
          method: 'GET',
          headers: {
            'access_token': asaasApiKey,
            'Accept': 'application/json'
          }
        });
        if (!checkRes.ok) {
          throw new Error(`Erro ao consultar status no Asaas (Status: ${checkRes.status})`);
        }
        const checkData = await checkRes.json();
        const rawStatus = checkData.status || "PENDING";
        if (["RECEIVED", "CONFIRMED", "DUNNING_RECEIVED"].includes(rawStatus)) {
          isPaid = true;
          statusStr = "PAID";
        } else if (rawStatus === "PENDING" || rawStatus === "AWAITING_RISK_ANALYSIS") {
          statusStr = "PENDING";
        } else {
          statusStr = "CANCELLED";
        }
      }
      // 2. ABACATEPAY CHECK
      else if (abacatePayToken) {
        providerStr = "abacatepay";
        const isCheckout = (paymentId as string).startsWith("bill_") || (paymentId as string).startsWith("chk_");
        const abacateUrl = isCheckout 
          ? `https://api.abacatepay.com/v2/checkouts/get?id=${paymentId}`
          : `https://api.abacatepay.com/v2/transparents/check?id=${paymentId}`;

        const checkRes = await fetch(abacateUrl, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${abacatePayToken}`,
            'Accept': 'application/json'
          }
        });
        if (!checkRes.ok) {
          throw new Error(`Erro ao consultar status no AbacatePay (Status: ${checkRes.status})`);
        }
        const checkData = await checkRes.json();
        const actualStatus = checkData.data?.status || checkData.status || "PENDING";
        
        statusStr = actualStatus;
        if (actualStatus === "PAID") {
          isPaid = true;
        }
      }
      // 2. MERCADO PAGO CHECK
      else if (mpAccessToken) {
        providerStr = "mercadopago";
        const client = new MercadoPagoConfig({ accessToken: mpAccessToken });
        const payment = new Payment(client);
        const result = await payment.get({ id: Number(paymentId) });
        
        statusStr = result.status || "pending";
        if (result.status === 'approved') {
          isPaid = true;
          statusStr = "PAID";
        } else if (result.status === 'pending' || result.status === 'in_process') {
          statusStr = "PENDING";
        } else {
          statusStr = "CANCELLED";
        }
      } else {
        return res.status(400).json({ error: "Nenhum provedor de pagamento configurado para esta loja." });
      }

      // If paid, update the order in Firestore directly
      if (isPaid && orderId) {
        try {
          const dbAdmin = admin.firestore();
          const orderDocRef = dbAdmin.collection("orders").doc(orderId as string);
          const orderSnap = await orderDocRef.get();
          if (orderSnap.exists) {
            const orderData = orderSnap.data() || {};
            // Somente altera status para Pendente e envia push se estiver em AguardandoPagamento ou cancelado por timeout de Pix
            const isTimeoutCanceled =
              orderData.status === "Cancelado" &&
              String(orderData.cancelReason || "").toLowerCase().includes("pix");
            if (orderData.status === "AguardandoPagamento" || isTimeoutCanceled) {
              await orderDocRef.update({
                status: "Pendente",
                paymentApproved: true,
                isPaid: true,
                paymentStatus: "Aprovado",
                paidConfirmedAt: new Date().toISOString()
              });
              console.log(`Pedido ${orderId} atualizado de ${orderData.status} para Pendente.`);

              // Enviar Push Notification de Novo Pedido para os tokens do lojista
              try {
                const profileDoc = await dbAdmin.collection("restaurantProfile").doc(safeStoreId).get();
                if (profileDoc.exists) {
                  const profileData = profileDoc.data();
                  const merchantTokens = profileData?.merchantTokens || [];
                  if (merchantTokens.length > 0) {
                    const title = "🚨 Novo Pedido Recebido (Pago)!";
                    const formattedTotal = Number(orderData.total || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                    const body = `Pedido #${(orderId as string).substring(0, 5).toUpperCase()} no valor de ${formattedTotal} foi pago e recebido!`;
                    
                    for (const mToken of merchantTokens) {
                      try {
                        const message = {
                          notification: {
                            title,
                            body,
                            image: 'favicon.png'
                          },
                          data: {
                            orderId: orderId as string,
                            type: "new_order"
                          },
                          token: mToken,
                        };
                        await admin.messaging().send(message);
                        console.log(`Push enviado com sucesso para token ${mToken.substring(0, 8)}...`);
                      } catch (pushErr) {
                        console.error("Erro ao enviar push para token do lojista:", pushErr);
                      }
                    }
                  }
                }
              } catch (pushErr) {
                console.error("Erro ao obter tokens para envio de notificação push:", pushErr);
              }
            } else {
              // Se já estiver em outro status (ex: Pendente, Preparando), apenas atualiza os flags de pagamento
              await orderDocRef.update({
                paymentApproved: true,
                isPaid: true,
                paymentStatus: "Aprovado"
              });
              console.log(`Pedido ${orderId} já estava com status ${orderData.status}. Flags de pagamento atualizados.`);
            }
          }
        } catch (dbErr: any) {
          console.error(`Falha ao atualizar documento do pedido no Firestore:`, dbErr);
        }
      }

      return res.json({
        status: statusStr,
        provider: providerStr,
        isPaid
      });
      
    } catch (error: any) {
      console.error("Erro ao verificar pagamento:", error);
      res.status(500).json({ error: error.message || "Erro interno ao verificar pagamento" });
    }
  });

  // Keep compatibility for older client versions
  app.post("/api/create-payment-intent", async (req, res) => {
    // Redirect to the new unified endpoint
    req.url = "/api/create-payment";
    return app._router.handle(req, res, () => {});
  });

  // One-time startup sweep so any legacy pending schedules get flagged with hasPendingSchedules = true
  setTimeout(async () => {
    try {
      const dbAdmin = admin.firestore();
      const snap = await dbAdmin.collection("restaurantProfile").get();
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        const hasPending = Array.isArray(d?.scheduledNotifications) &&
          d.scheduledNotifications.some((s: any) => s?.status === "pending");
        if (hasPending && d?.hasPendingSchedules !== true) {
          await docSnap.ref.update({ hasPendingSchedules: true });
        }
      }
    } catch (err) {
      console.warn("[Scheduler] Startup migration check skipped:", err);
    }
  }, 15000);

  // Background processor for Scheduled Notifications (queries ONLY stores with pending schedules)
  setInterval(async () => {
    try {
      const now = new Date();
      const dbAdmin = admin.firestore();

      // Query ONLY profiles flagged with pending scheduled notifications (0 doc reads when idle)
      const profilesSnap = await dbAdmin
        .collection("restaurantProfile")
        .where("hasPendingSchedules", "==", true)
        .get();
      if (profilesSnap.empty) return;

      for (const profileDoc of profilesSnap.docs) {
        const storeId = profileDoc.id;
        const pData = profileDoc.data();
        if (!pData || !Array.isArray(pData.scheduledNotifications) || pData.scheduledNotifications.length === 0) {
          await dbAdmin.collection("restaurantProfile").doc(storeId).update({
            hasPendingSchedules: false
          });
          continue;
        }

        let scheduledNotifications = [...pData.scheduledNotifications];
        let campaignsList = Array.isArray(pData.campaigns) ? [...pData.campaigns] : [];

        for (let i = 0; i < scheduledNotifications.length; i++) {
          const sched = scheduledNotifications[i];

          // Check if it is pending and due
          if (sched.status === "pending" && new Date(sched.scheduledFor) <= now) {
            console.log(`[Scheduler] Processando disparo agendado ${sched.id}: "${sched.title}" da loja ${storeId}`);

            // Mark as sending to avoid race conditions
            sched.status = "sending";
            sched.processedAt = new Date().toISOString();

            // Update immediately on DB
            await dbAdmin.collection("restaurantProfile").doc(storeId).update({
              scheduledNotifications: scheduledNotifications,
              hasPendingSchedules: scheduledNotifications.some((s: any) => s.status === "pending")
            });

            // Collect all target FCM tokens for this store (from clients + profile tokens, skipping full orders scan)
            const uniqueTokens = new Set<string>();

            // 1. Fetch from clients collection where storeId == storeId
            try {
              const clientsSnap = await dbAdmin.collection("clients")
                .where("storeId", "==", storeId)
                .get();
              clientsSnap.forEach(clientDoc => {
                const data = clientDoc.data();
                if (data.fcmToken && typeof data.fcmToken === 'string' && data.fcmToken.trim() !== "") {
                  uniqueTokens.add(data.fcmToken.trim());
                }
              });
            } catch (err) {
              console.error(`[Scheduler] Erro ao carregar clients da loja ${storeId}:`, err);
            }

            // 2. Fetch from profile tokens
            if (Array.isArray(pData.clientTokens)) {
              pData.clientTokens.forEach((tok: any) => {
                if (tok && typeof tok === 'string' && tok.trim() !== "") {
                  uniqueTokens.add(tok.trim());
                }
              });
            }
            if (Array.isArray(pData.merchantTokens)) {
              pData.merchantTokens.forEach((tok: any) => {
                if (tok && typeof tok === 'string' && tok.trim() !== "") {
                  uniqueTokens.add(tok.trim());
                }
              });
            }

            const tokens = Array.from(uniqueTokens);
            console.log(`[Scheduler] Encontrados ${tokens.length} tokens únicos de destino para a campanha.`);

            let successCount = 0;
            let failCount = 0;

            if (tokens.length > 0) {
              for (const token of tokens) {
                try {
                  const message = {
                    notification: {
                      title: sched.title,
                      body: sched.body,
                      image: 'favicon.png'
                    },
                    data: {
                      type: "campaign",
                      link: sched.link || ""
                    },
                    token: token,
                  };
                  await admin.messaging().send(message);
                  successCount++;
                } catch (err) {
                  console.error(`[Scheduler] Erro ao enviar para token:`, err);
                  failCount++;
                }
              }
            }

            // Remove from scheduled array and push to campaigns list
            scheduledNotifications = scheduledNotifications.filter(item => item.id !== sched.id);
            campaignsList.push({
              title: sched.title,
              body: sched.body,
              link: sched.link || "",
              sentAt: new Date().toISOString(),
              targetCount: tokens.length
            });

            // Update profile and refresh pending flag
            await dbAdmin.collection("restaurantProfile").doc(storeId).update({
              scheduledNotifications: scheduledNotifications,
              campaigns: campaignsList,
              hasPendingSchedules: scheduledNotifications.some((s: any) => s.status === "pending")
            });

            console.log(`[Scheduler] Campanha agendada ${sched.id} enviada e movida para histórico da loja ${storeId}.`);
            i--; // adjust index
          }
        }
      }
    } catch (err: any) {
      if (err.code === 8 || err.message?.includes('RESOURCE_EXHAUSTED')) {
        console.warn("[Scheduler] Cota do Firestore excedida no processador de agendamentos. Ignorando temporariamente.");
      } else {
        console.error("[Scheduler] Erro no processador de agendamentos:", err);
      }
    }
  }, 300000); // Executa a cada 5 minutos para economizar cota

  // WhatsApp Endpoints
  initWhatsappBot(db);

  app.get("/api/whatsapp/qr", async (req, res) => {
    try {
      const storeId = req.query.storeId as string;
      if (!storeId) return res.status(400).json({ error: "storeId is required" });
      const result = await getWhatsappQr(storeId);
      res.json(result);
    } catch (e) {
      console.error("WhatsApp QR Error:", e);
      res.status(500).json({ error: "Failed to load WhatsApp session" });
    }
  });

  app.get("/api/whatsapp/status", async (req, res) => {
    try {
      const storeId = req.query.storeId as string;
      if (!storeId) return res.status(400).json({ error: "storeId is required" });
      const status = await getWhatsappStatus(storeId);
      res.json(status);
    } catch (e) {
      console.error("WhatsApp Status Error:", e);
      res.status(500).json({ error: "Failed to get status" });
    }
  });

  app.post("/api/whatsapp/logout", async (req, res) => {
    try {
      const { storeId } = req.body;
      if (!storeId) return res.status(400).json({ error: "storeId is required" });
      await stopWhatsappSession(storeId);
      res.json({ success: true });
    } catch (e) {
      console.error("WhatsApp Logout Error:", e);
      res.status(500).json({ error: "Failed to logout" });
    }
  });

  const isCleanStoreSlug = (reqPath: string) => {
    const clean = reqPath.replace(/\/+$/, "");
    const parts = clean.split("/").filter(Boolean);
    if (parts.length !== 1) return false;
    const seg = parts[0].toLowerCase();
    const reserved = new Set([
      "api", "assets", "src", "public", "@vite", "@fs", "node_modules",
      "admin", "painel", "login", "superadmin", "pedidos", "perfil"
    ]);
    return !reserved.has(seg) && !seg.includes(".");
  };

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.get(["/admin", "/painel", "/login"], async (req, res, next) => {
      try {
        const html = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf-8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ "Content-Type": "text/html" }).end(transformed);
      } catch (e) { next(e); }
    });

    app.get("/superadmin", async (req, res, next) => {
      try {
        const html = fs.readFileSync(path.join(process.cwd(), "superadmin.html"), "utf-8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ "Content-Type": "text/html" }).end(transformed);
      } catch (e) { next(e); }
    });

    app.get("*", async (req, res, next) => {
      if (isCleanStoreSlug(req.path)) {
        try {
          const html = fs.readFileSync(path.join(process.cwd(), "cliente.html"), "utf-8");
          const transformed = await vite.transformIndexHtml(req.originalUrl, html);
          return res.status(200).set({ "Content-Type": "text/html" }).end(transformed);
        } catch (e) { return next(e); }
      }
      return next();
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(["/admin", "/painel", "/login"], (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    app.get("/superadmin", (req, res) => {
      res.sendFile(path.join(distPath, 'superadmin.html'));
    });
    app.get('*', (req, res) => {
      if (isCleanStoreSlug(req.path)) {
        return res.sendFile(path.join(distPath, 'cliente.html'));
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
