import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function b64(bytes: Uint8Array) { return btoa(String.fromCharCode(...bytes)); }
function unb64(value: string) { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
async function cryptoKey() {
  const raw = Deno.env.get("COURIER_CREDENTIALS_ENCRYPTION_KEY") || "";
  const key = unb64(raw);
  if (key.length !== 32) throw new Error("Server encryption key is missing or invalid. Configure a base64-encoded 32-byte COURIER_CREDENTIALS_ENCRYPTION_KEY.");
  return crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(), new TextEncoder().encode(JSON.stringify(value)));
  return { encrypted_payload: b64(new Uint8Array(cipher)), iv: b64(iv) };
}
async function decrypt(row: any) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(row.iv) }, await cryptoKey(), unb64(row.encrypted_payload));
  return JSON.parse(new TextDecoder().decode(plain));
}
async function testProvider(provider: string, c: any) {
  if (provider === "Pathao") {
    const base = c.environment === "sandbox" ? "https://courier-api-sandbox.pathao.com" : "https://api-hermes.pathao.com";
    const response = await fetch(base + "/aladdin/api/v1/issue-token", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ client_id: c.client_id, client_secret: c.client_secret, username: c.username, password: c.password, grant_type: "password" }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access_token) throw new Error(data.message || data.error || "Pathao authentication failed. Check API access and credentials.");
    return { verified: true, message: "Pathao API authentication successful. Pickup store ID is saved." };
  }
  if (provider === "Carrybee") {
    const base = c.environment === "sandbox" ? "https://sandbox.carrybee.com" : "https://developers.carrybee.com";
    const response = await fetch(base + "/api/v2/cities", {
      headers: { Accept: "application/json", "Client-ID": c.client_id, "Client-Secret": c.client_secret, "Client-Context": c.client_context },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.message || "Carrybee API authentication failed. Confirm API access, Client Context and environment with Carrybee.");
    return { verified: true, message: "Carrybee API authentication successful. Pickup store ID is saved." };
  }
  throw new Error("Unsupported courier provider.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Please sign in again." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "Admin authentication required." }, 401);
    const admin = createClient(url, serviceKey);
    const body = await req.json();
    const provider = body.provider;
    const action = body.action;
    if (!["Pathao", "Carrybee"].includes(provider)) return json({ error: "Invalid courier provider." }, 400);

    if (action === "status") {
      const { data, error } = await admin.from("courier_api_credentials").select("connected,verified,last_test_at").eq("provider", provider).maybeSingle();
      if (error) throw error;
      return json({ connected: !!data?.connected, verified: !!data?.verified, last_test_at: data?.last_test_at || null });
    }
    if (action === "disconnect") {
      const { error } = await admin.from("courier_api_credentials").delete().eq("provider", provider);
      if (error) throw error;
      return json({ message: provider + " API disconnected." });
    }
    if (action === "save") {
      const c = body.credentials || {};
      if (!c.client_id || !c.client_secret || !c.store_id ||
          (provider === "Pathao" && (!c.username || !c.password)) ||
          (provider === "Carrybee" && !c.client_context)) return json({ error: "Required API fields are missing." }, 400);
      const encrypted = await encrypt(c);
      const { error } = await admin.from("courier_api_credentials").upsert({
        provider, ...encrypted, connected: true, verified: false, last_test_at: null, updated_at: new Date().toISOString(),
      }, { onConflict: "provider" });
      if (error) throw error;
      return json({ message: "API credentials encrypted and saved on the server." });
    }
    if (action === "test") {
      let c = body.credentials || {};
      if (!c.client_id) {
        const { data, error } = await admin.from("courier_api_credentials").select("*").eq("provider", provider).maybeSingle();
        if (error || !data) return json({ error: "Save API credentials first." }, 400);
        c = await decrypt(data);
      }
      const result = await testProvider(provider, c);
      const encrypted = await encrypt(c);
      const { error } = await admin.from("courier_api_credentials").upsert({
        provider, ...encrypted, connected: true, verified: true, last_test_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }, { onConflict: "provider" });
      if (error) throw error;
      return json(result);
    }
    return json({ error: "Unsupported action." }, 400);
  } catch (e) {
    // Never return credentials or raw request bodies to the client.
    return json({ error: e instanceof Error ? e.message : "Courier API request failed." }, 400);
  }
});
