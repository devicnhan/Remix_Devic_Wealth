export async function onRequestPost(context) {
  try {
    const body = await context.request.json().catch(() => ({}));
    const env = context.env || {};
    const contents = body?.contents;
    const systemInstruction = body?.systemInstruction;
    const useSearch = Boolean(body?.useSearch);
    const clientApiKey = body?.apiKey || env.GEMINI_API_KEY || '';
    const preferredProvider = body?.preferredProvider || 'auto';
    const thirdPartyKeys = body?.thirdPartyKeys || {};

    if (!contents) {
      return new Response(JSON.stringify({ ok: false, error: 'Thiếu nội dung.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const messages = [];
    if (typeof contents === 'string') {
      messages.push({ role: 'user', content: contents });
    } else if (Array.isArray(contents)) {
      for (const item of contents) {
        if (typeof item === 'string') {
          messages.push({ role: 'user', content: item });
        } else if (item && typeof item === 'object') {
          const role = item.role === 'model' || item.role === 'assistant' ? 'assistant' : 'user';
          const txt = Array.isArray(item.parts)
            ? item.parts.map(p => p.text || '').filter(Boolean).join('\n')
            : (item.text || item.content || '');
          messages.push({ role, content: txt });
        }
      }
    }

    // Helper: Call OpenAI compatible provider
    async function callOpenAiCompat(baseUrl, apiKey, model, label) {
      const resp = await fetch(baseUrl.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages: [
            ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
            ...messages
          ]
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(`${label}: HTTP ${resp.status} ${data.error?.message || ''}`);
      const text = data.choices?.[0]?.message?.content || '';
      if (!text) throw new Error(`${label}: phản hồi rỗng`);
      return { ok: true, text, sources: [], engine: `${label} (${model})` };
    }

    // Check third party providers
    const providers = [];
    const openrouterKey = thirdPartyKeys.openrouter || env.OPENROUTER_API_KEY;
    if (openrouterKey) {
      providers.push({ id: 'openrouter', label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', key: openrouterKey, model: 'google/gemini-2.0-flash-exp:free' });
    }
    const deepseekKey = thirdPartyKeys.deepseek || env.DEEPSEEK_API_KEY;
    if (deepseekKey) {
      providers.push({ id: 'deepseek', label: 'DeepSeek', base: 'https://api.deepseek.com/v1', key: deepseekKey, model: 'deepseek-chat' });
    }
    const groqKey = thirdPartyKeys.groq || env.GROQ_API_KEY;
    if (groqKey) {
      providers.push({ id: 'groq', label: 'Groq', base: 'https://api.groq.com/openai/v1', key: groqKey, model: 'llama-3.3-70b-versatile' });
    }
    const openaiKey = thirdPartyKeys.openai || env.OPENAI_API_KEY;
    if (openaiKey) {
      providers.push({ id: 'openai', label: 'OpenAI', base: 'https://api.openai.com/v1', key: openaiKey, model: 'gpt-4o-mini' });
    }
    const cerebrasKey = thirdPartyKeys.cerebras || env.CEREBRAS_API_KEY;
    if (cerebrasKey) {
      providers.push({ id: 'cerebras', label: 'Cerebras', base: 'https://api.cerebras.ai/v1', key: cerebrasKey, model: 'llama-3.3-70b' });
    }

    // Try Gemini if available
    const apiKey = clientApiKey;
    if (apiKey && (preferredProvider === 'gemini' || preferredProvider === 'auto')) {
      try {
        const geminiBody = {};
        if (systemInstruction) {
          geminiBody.systemInstruction = { parts: [{ text: systemInstruction }] };
        }
        geminiBody.contents = messages.map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        }));
        if (useSearch) {
          geminiBody.tools = [{ googleSearch: {} }];
        }

        const model = 'gemini-2.5-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(geminiBody)
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.candidates?.[0]) {
          const candidate = data.candidates[0];
          const text = candidate.content?.parts?.[0]?.text || '';
          const chunks = candidate.groundingMetadata?.groundingChunks || [];
          const sources = chunks.map(c => ({ uri: c?.web?.uri || '', title: c?.web?.title || '' })).filter(s => s.uri && s.title);
          return new Response(JSON.stringify({ ok: true, text, sources, engine: `Gemini Cloudflare (${model})` }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      } catch (geminiErr) {
        // Fallback to third party
      }
    }

    // Try third party providers
    for (const p of providers) {
      try {
        const res = await callOpenAiCompat(p.base, p.key, p.model, p.label);
        return new Response(JSON.stringify(res), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (pErr) {
        // continue
      }
    }

    // If still here and no provider succeeded:
    if (!apiKey && providers.length === 0) {
      return new Response(JSON.stringify({
        ok: false,
        error: 'Chưa có API key nào được cấu hình. Vui lòng nhập Gemini API Key hoặc API bên thứ 3 trong Cài đặt AI.'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({
      ok: false,
      error: 'Không thể kết nối đến các AI đã cấu hình.'
    }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err.message || String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
