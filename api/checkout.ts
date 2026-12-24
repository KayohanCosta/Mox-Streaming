/**
 * Vercel serverless function: cria um link de pagamento na InfinitePay.
 * A chave fica SOMENTE no servidor (variável de ambiente INFINITEPAY_API_KEY, nunca no código).
 * Os valores são calculados aqui: o navegador envia apenas o id do plano e o tipo de cobrança.
 */
type Req = { method?: string; body?: unknown; headers: Record<string, string | string[] | undefined> };
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (k: string, v: string) => void };

const MONTHLY_CENTS: Record<string, { name: string; cents: number }> = {
  essencial: { name: 'Essencial com anúncios', cents: 1990 },
  premium: { name: 'Premium', cents: 2490 },
  familia: { name: 'Família', cents: 3490 },
};
const ENDPOINT = 'https://api.checkout.infinitepay.io/links';

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

function findCheckoutUrl(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const o = data as Record<string, unknown>;
  for (const key of ['url', 'link', 'checkout_url', 'payment_url', 'checkoutUrl']) {
    if (typeof o[key] === 'string') return o[key] as string;
  }
  for (const v of Object.values(o)) {
    const nested = typeof v === 'object' ? findCheckoutUrl(v) : null;
    if (nested) return nested;
  }
  return null;
}

const isInfinitePayUrl = (value: string) => {
  try { const u = new URL(value); return u.protocol === 'https:' && /(^|\.)infinitepay\.(io|com\.br)$/.test(u.hostname); } catch { return false; }
};

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method_not_allowed' }); }

  const apiKey = process.env.INFINITEPAY_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'not_configured' });

  const body = (typeof req.body === 'string' ? safeParse(req.body) : req.body) as { planId?: string; billing?: string } | undefined;
  const plan = body?.planId ? MONTHLY_CENTS[body.planId] : undefined;
  const billing = body?.billing === 'annual' ? 'annual' : body?.billing === 'monthly' ? 'monthly' : null;
  if (!plan || !billing) return res.status(400).json({ error: 'invalid_request' });

  // Anual parcelado: 12 meses com 25% de desconto, cobrado de uma vez (parcelável no cartão).
  const cents = billing === 'annual' ? Math.round(plan.cents * 0.75) * 12 : plan.cents;
  const host = first(req.headers['x-forwarded-host']) || first(req.headers.host);
  const proto = first(req.headers['x-forwarded-proto']) || 'https';
  const orderNsu = `mox-${body?.planId}-${billing}-${Date.now()}`;

  try {
    const upstream = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
      body: JSON.stringify({
        items: [{ description: `MOX ${plan.name} — ${billing === 'annual' ? 'plano anual' : 'plano mensal'}`, price: cents, quantity: 1 }],
        order_nsu: orderNsu,
        redirect_url: host ? `${proto}://${host}/?pagamento=retorno` : undefined,
      }),
    });
    if (!upstream.ok) return res.status(502).json({ error: 'provider_error' });
    const url = findCheckoutUrl(await upstream.json());
    if (!url || !isInfinitePayUrl(url)) return res.status(502).json({ error: 'provider_error' });
    return res.status(200).json({ url });
  } catch {
    return res.status(502).json({ error: 'provider_error' });
  }
}

function safeParse(text: string): unknown { try { return JSON.parse(text); } catch { return undefined; } }
