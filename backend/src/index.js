export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Content-Type": "application/json; charset=utf-8"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (url.pathname !== "/api/generate" || request.method !== "POST") {
      return new Response(
        JSON.stringify({ error: "Not found" }),
        { status: 404, headers: cors }
      );
    }

    try {
      const body = await request.json();
      const { provider, prompt } = body || {};

      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 12000) {
        return new Response(
          JSON.stringify({ error: "متن درخواست نامعتبر است." }),
          { status: 400, headers: cors }
        );
      }

      let text;

      if (provider === "openai") {
        if (!env.OPENAI_API_KEY) {
          throw new Error("OPENAI_API_KEY تنظیم نشده است.");
        }

        const r = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: env.OPENAI_MODEL || "gpt-4.1-mini",
            input: prompt
          })
        });

        const data = await r.json();

        if (!r.ok) {
          return new Response(
            JSON.stringify({ error: data.error?.message || "خطا از سرویس OpenAI" }),
            { status: 502, headers: cors }
          );
        }

        text = data.output?.flatMap(x => x.content || [])
          .filter(x => x.type === "output_text")
          .map(x => x.text)
          .join("\n") || "";

      } else if (provider === "gemini") {
        if (!env.GEMINI_API_KEY) {
          throw new Error("GEMINI_API_KEY تنظیم نشده است.");
        }

        const model = env.GEMINI_MODEL || "gemini-2.5-flash";

        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }]
            })
          }
        );

        const data = await r.json();

        if (!r.ok) {
          return new Response(
            JSON.stringify({ error: data.error?.message || "خطا از سرویس Gemini" }),
            { status: 502, headers: cors }
          );
        }

        text = data.candidates?.[0]?.content?.parts
          ?.map(p => p.text || "")
          .join("\n") || "";

      } else {
        return new Response(
          JSON.stringify({ error: "ارائه‌دهنده پشتیبانی نمی‌شود." }),
          { status: 400, headers: cors }
        );
      }

      return new Response(JSON.stringify({ text }), { headers: cors });

    } catch (err) {
      return new Response(
        JSON.stringify({ error: err.message || "خطای داخلی سرور" }),
        { status: 500, headers: cors }
      );
    }
  }
};
