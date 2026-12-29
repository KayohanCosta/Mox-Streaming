import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatBRL, PLAN_PRICING, planTotalCents } from './plan-pricing';
import { plans } from '@/components/WelcomeLanding';

describe('plan pricing', () => {
  it('charges the exact monthly or annual total', () => {
    expect(formatBRL(planTotalCents('premium', 'monthly'))).toBe('R$ 24,90');
    expect(formatBRL(planTotalCents('premium', 'annual'))).toBe('R$ 224,16');
    expect(formatBRL(planTotalCents('essencial', 'annual'))).toBe('R$ 179,16');
    expect(formatBRL(planTotalCents('familia', 'annual'))).toBe('R$ 314,16');
  });
  it('matches the prices shown on the landing page', () => {
    for (const plan of plans) {
      const shown = Math.round(Number(plan.price.replace(/[^\d,]/g, '').replace(',', '.')) * 100);
      expect(PLAN_PRICING[plan.id].monthlyCents).toBe(shown);
      expect(PLAN_PRICING[plan.id].name).toBe(plan.name);
    }
  });
  it('matches the amounts the payment servers charge', () => {
    for (const file of ['supabase/functions/mox-payments/index.ts', 'api/checkout.ts']) {
      const src = readFileSync(file, 'utf8');
      for (const [id, info] of Object.entries(PLAN_PRICING)) {
        expect(src, `${file} ${id}`).toMatch(new RegExp(`${id}: \\{ name: '${info.name}', cents: ${info.monthlyCents} \\}`));
      }
      expect(src).toContain('Math.round(plan.cents * 0.75) * 12');
    }
  });
});
