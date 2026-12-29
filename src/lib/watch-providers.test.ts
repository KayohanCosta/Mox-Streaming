import { expect, it } from 'vitest';
import { groupWatchProviders, groupWatchProviderSections, recentCinemaRelease, providerDestination } from './watch-providers';

const provider = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: `/${id}.png` });
it('groups plans and channels under the streaming brand while retaining availability modes', () => {
  const result = groupWatchProviders({ flatrate: [provider(1796, 'Netflix Standard with Ads'), provider(8, 'Netflix'), provider(1899, 'HBO Max'), provider(999, 'HBO Max Amazon Channel'), provider(9, 'Amazon Prime Video')], rent: [provider(10, 'Amazon Video'), provider(2, 'Apple TV Store'), provider(33, 'Other Service')], buy: [provider(10, 'Amazon Video')] });
  expect(result.map(group => group.name)).toEqual(['Netflix', 'HBO Max', 'Prime Video', 'Apple TV', 'Other Service']);
  expect(result[0].provider.provider_id).toBe(8);
  expect(result[1].variants).toEqual(['HBO Max', 'HBO Max Amazon Channel']);
  expect(result[2].options).toEqual(['Assinatura', 'Aluguel', 'Compra']);
});
it('does not merge unrelated channels just because they are offered through Amazon', () => {
  expect(groupWatchProviders({ flatrate: [provider(1, 'Paramount+ Amazon Channel'), provider(2, 'Starz Amazon Channel'), provider(3, 'Amazon Prime Video')] }).map(group => group.name)).toEqual(['Paramount+', 'Starz Amazon Channel', 'Prime Video']);
});

it('groups access modes separately and deduplicates plans inside each mode', () => {
  const sections = groupWatchProviderSections({
    flatrate: [provider(1, 'Netflix'), provider(2, 'Netflix Standard with Ads')],
    rent: [provider(3, 'Amazon Video')], buy: [provider(3, 'Amazon Video')],
  });
  expect(sections.map(section => section.key)).toEqual(['flatrate', 'rent', 'buy']);
  expect(sections[0].providers.map(group => group.name)).toEqual(['Netflix']);
});
it('suppresses older or future cinema releases and shortens the window with digital options', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  expect(recentCinemaRelease('2026-11-10', false, now)).toBe(true);
  expect(recentCinemaRelease('2026-11-10', true, now)).toBe(false);
  expect(recentCinemaRelease('2026-12-01', true, now)).toBe(true);
  expect(recentCinemaRelease('2026-12-24', false, now)).toBe(false);
  expect(recentCinemaRelease(undefined, false, now)).toBe(false);
});
it('uses JustWatch for providers without a known destination', () => {
  const group = groupWatchProviders({ rent: [provider(1, 'Other Service')] })[0];
  expect(providerDestination(group, 'Filme A')).toEqual({ href: 'https://www.justwatch.com/br/busca?q=Filme%20A', direct: false });
});
