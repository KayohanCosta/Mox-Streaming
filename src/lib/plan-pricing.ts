/** Tabela de preços exibida no app. O servidor (supabase/functions/mox-payments e api/checkout) usa os mesmos valores; um teste confere. */
export type Billing = 'monthly' | 'annual';
export const PLAN_PRICING: Record<string, { name: string; monthlyCents: number }> = {
  essencial: { name: 'Essencial com anúncios', monthlyCents: 1990 },
  premium: { name: 'Premium', monthlyCents: 2490 },
  familia: { name: 'Família', monthlyCents: 3490 },
};
/** Anual parcelado: 12 meses com 25% de desconto, cobrado de uma vez (parcelável no cartão). */
export const planTotalCents = (planId: string, billing: Billing) => {
  const monthly = PLAN_PRICING[planId]?.monthlyCents ?? 0;
  return billing === 'annual' ? Math.round(monthly * 0.75) * 12 : monthly;
};
export const formatBRL = (cents: number) => `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
