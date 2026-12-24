/**
 * Intervalos de anúncios do player (plano "Essencial com anúncios").
 * Hoje são anúncios da casa (promoções do próprio MOX). Para usar uma rede de anúncios (VAST),
 * troque `pickAds` por uma chamada à rede e mantenha o formato `AdCreative`.
 * Obs.: o plano fica salvo só neste navegador; a verificação real depende de contas + webhook de pagamento.
 */
export type PlanId = 'essencial' | 'premium' | 'familia';
export type AdCreative = { id: string; eyebrow: string; title: string; body: string; seconds: number; hue: number };
export type AdBreakKind = 'pre' | 'mid';

const PLAN_KEY = 'mox.plan.v1';
/** Intervalo entre pausas de anúncio durante o filme/episódio. */
export const AD_MID_ROLL_SECONDS = 15 * 60;
/** Não interrompe quando faltam menos de 2 minutos para acabar. */
export const AD_MIN_REMAINING_SECONDS = 120;
export const AD_COUNT: Record<AdBreakKind, number> = { pre: 1, mid: 2 };

export function getPlan(): PlanId | null {
  try { const v = localStorage.getItem(PLAN_KEY); return v === 'essencial' || v === 'premium' || v === 'familia' ? v : null; } catch { return null; }
}
export function setPlan(plan: PlanId) { try { localStorage.setItem(PLAN_KEY, plan); } catch { /* sem armazenamento */ } }
/** Anúncios só no plano com anúncios; sem plano escolhido, o player segue sem intervalos. */
export function adsEnabled() {
  if (import.meta.env.VITE_ADS_DISABLED === 'true') return false;
  return getPlan() === 'essencial';
}

const HOUSE_ADS: AdCreative[] = [
  { id: 'no-ads', eyebrow: 'MOX Premium', title: 'Assista sem intervalos.', body: 'Troque para o Premium e tenha 2 dispositivos, 4 perfis e nenhum anúncio.', seconds: 8, hue: 268 },
  { id: 'kids', eyebrow: 'Perfil Kids', title: 'Um cantinho só dos pequenos.', body: 'Crie um perfil Kids com títulos livres ou 10 anos, sem áreas adultas.', seconds: 8, hue: 190 },
  { id: 'pin', eyebrow: 'Perfis protegidos', title: 'Seu perfil, só seu.', body: 'Proteja qualquer perfil com um PIN de 4 números.', seconds: 8, hue: 320 },
  { id: 'tv', eyebrow: 'Modo TV', title: 'Agora na sala.', body: 'Abra o MOX no navegador da TV e navegue com o controle remoto.', seconds: 8, hue: 30 },
];

/** Escolhe os anúncios do intervalo, girando a lista para não repetir sempre o mesmo. */
export function pickAds(kind: AdBreakKind, offset = nextOffset()): AdCreative[] {
  return Array.from({ length: AD_COUNT[kind] }, (_, i) => HOUSE_ADS[(offset + i) % HOUSE_ADS.length]);
}
function nextOffset() {
  try { const n = Number(sessionStorage.getItem('mox.ad-offset') || 0); sessionStorage.setItem('mox.ad-offset', String(n + 1)); return n; } catch { return 0; }
}
