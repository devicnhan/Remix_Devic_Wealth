export async function onRequestGet(context) {
  const urlObj = new URL(context.request.url);
  const rawTickers = urlObj.searchParams.get('tickers') || '';
  const tickers = rawTickers.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const prices = {};
  try {
    const r = await fetch(`https://bgapidatafeed.vps.com.vn/getliststockdata/${tickers.join(',')}`);
    if (r.ok) {
      const list = await r.json();
      if (Array.isArray(list)) {
        for (const item of list) {
          const sym = String(item?.sym || '').toUpperCase();
          const p = item?.lastPrice || item?.r;
          if (sym && p) prices[sym] = { price: p < 1000 ? p * 1000 : p, source: 'VPS' };
        }
      }
    }
  } catch {}
  return new Response(JSON.stringify({ ok: true, prices }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}
