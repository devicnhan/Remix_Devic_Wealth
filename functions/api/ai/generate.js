export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => ({}));
    const env = context.env || {};
    const contents = body?.contents;
    const systemInstruction = body?.systemInstruction;
    const useSearch = Boolean(body?.useSearch);
    const clientApiKey = body?.apiKey || env.GEMINI_API_KEY || '';

    if (!contents) {
      return new Response(JSON.stringify({ ok: false, error: 'Thiếu nội dung.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const apiKey = clientApiKey;
    if (!apiKey) {
      return new Response(JSON.stringify({ ok: false, error: 'Chưa cấu hình GEMINI_API_KEY hoặc API key cá nhân trong Cloudflare Environment Variables.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const geminiBody = {};
    if (systemInstruction) {
      geminiBody.systemInstruction = { parts: [{ text: systemInstruction }] };
    }
    if (Array.isArray(contents)) {
      geminiBody.contents = contents.map(c => {
        if (typeof c === 'string') return { role: 'user', parts: [{ text: c }] };
        return c;
      });
    } else {
      geminiBody.contents = [{ role: 'user', parts: [{ text: String(contents) }] }];
    }
    if (useSearch) {
      geminiBody.tools = [{ googleSearch: {} }];
    }

    const model = 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiBody)
    });
    const data = await resp.json();
    if (!resp.ok) {
      return new Response(JSON.stringify({ ok: false, error: data.error?.message || `Gemini API HTTP ${resp.status}` }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const candidate = data.candidates?.[0];
    const text = candidate?.content?.parts?.[0]?.text || '';
    const chunks = candidate?.groundingMetadata?.groundingChunks || [];
    const sources = chunks.map(c => ({ uri: c?.web?.uri || '', title: c?.web?.title || '' })).filter(s => s.uri && s.title);

    return new Response(JSON.stringify({ ok: true, text, sources, engine: `Gemini Cloudflare (${model})` }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err.message || String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
