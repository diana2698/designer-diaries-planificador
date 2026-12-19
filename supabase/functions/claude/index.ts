// Función "claude": recibe el chat desde la app, llama a Claude con tu clave
// (guardada como secreto ANTHROPIC_API_KEY en Supabase) y devuelve el texto en vivo.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" });

  // Solo usuarios con sesión iniciada en la app.
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json(401, { error: "auth" });

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json(503, { error: "no_key" });

  let body: { messages?: unknown; tier?: string };
  try { body = await req.json(); } catch { return json(400, { error: "json" }); }
  const messages = Array.isArray(body.messages)
    ? body.messages
        .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content)
        .slice(-40)
        .map((m: any) => ({ role: m.role, content: m.content.slice(0, 60000) }))
    : [];
  if (!messages.length || messages[0].role !== "user") return json(400, { error: "messages" });
  const quick = body.tier === "quick";

  const client = new Anthropic({ apiKey });
  const params: any = {
    model: "claude-opus-5-5",
    max_tokens: quick ? 4000 : 32000,
    thinking: { type: "adaptive" },
    output_config: { effort: quick ? "low" : "medium" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages,
  };

  const enc = new TextEncoder();
  const out = new ReadableStream({
    async start(ctrl) {
      try {
        const stream = client.beta.messages.stream(params);
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") ctrl.enqueue(enc.encode(ev.delta.text));
        }
        const msg = await stream.finalMessage();
        if (msg.stop_reason === "refusal") ctrl.enqueue(enc.encode("\n\n[Claude no pudo responder esto. Prueba a reformularlo.]"));
      } catch (e) {
        if (e instanceof Anthropic.RateLimitError) ctrl.enqueue(enc.encode("\n\n[Demasiadas consultas seguidas. Espera un momento.]"));
        else if (e instanceof Anthropic.AuthenticationError) ctrl.enqueue(enc.encode("\n\n[La clave de Claude no es válida. Revísala en Supabase.]"));
        else ctrl.enqueue(enc.encode("\n\n[No pude terminar la respuesta. Intenta de nuevo.]"));
        console.error(e);
      }
      ctrl.close();
    },
  });
  return new Response(out, { headers: { ...cors, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
});
