import type { Provider, MediaDetails } from './tmdb';

type Availability = NonNullable<NonNullable<NonNullable<MediaDetails['watch/providers']>['results']>['BR']>;
const brands: [RegExp, string][] = [
  [/^netflix(?:\s|$)/i, 'Netflix'],
  [/^(?:hbo\s*max|max)(?:\s|$)/i, 'HBO Max'],
  [/^(?:amazon prime video|amazon video|prime video)(?:\s|$)/i, 'Prime Video'],
  [/^apple tv(?:\+|\s|$)/i, 'Apple TV'],
  [/^disney(?:\+| plus)(?:\s|$)/i, 'Disney+'],
  [/^paramount(?:\+| plus)(?:\s|$)/i, 'Paramount+'],
];

export type ProviderGroup = { name: string; provider: Provider; options: string[]; variants: string[] };

export function groupWatchProviders(availability?: Availability): ProviderGroup[] {
  const groups = new Map<string, ProviderGroup>();
  for (const [mode, providers] of [['Assinatura', availability?.flatrate], ['Grátis', availability?.free], ['Com anúncios', availability?.ads], ['Aluguel', availability?.rent], ['Compra', availability?.buy]] as const) {
    for (const provider of providers || []) {
      const name = brands.find(([pattern]) => pattern.test(provider.provider_name.trim()))?.[1] || provider.provider_name.trim();
      const key = name.toLocaleLowerCase('pt-BR');
      const group = groups.get(key) || { name, provider, options: [], variants: [] };
      // Prefer the brand's primary logo when the provider lists several variants.
      if (provider.provider_name.trim().toLowerCase() === key || (!group.provider.logo_path && provider.logo_path)) group.provider = provider;
      if (!group.options.includes(mode)) group.options.push(mode);
      if (!group.variants.includes(provider.provider_name)) group.variants.push(provider.provider_name);
      groups.set(key, group);
    }
  }
  return [...groups.values()];
}

export function groupWatchProviderSections(availability?: Availability) {
  return ([
    ['flatrate', 'Incluído na assinatura'], ['rent', 'Alugar'], ['buy', 'Comprar'],
    ['free', 'Grátis'], ['ads', 'Com anúncios'],
  ] as const).map(([key, label]) => ({
    key, label, providers: groupWatchProviders({ [key]: availability?.[key] }),
  })).filter(section => section.providers.length > 0);
}

export function justWatchLookup(title: string) {
  return `https://www.justwatch.com/br/busca?q=${encodeURIComponent(title)}`;
}

const platformUrls: Record<string, string> = {
  'Netflix': 'https://www.netflix.com/br/',
  'HBO Max': 'https://www.hbomax.com/br/pt',
  'Prime Video': 'https://www.primevideo.com/',
  'Disney+': 'https://www.disneyplus.com/pt-br',
  'Apple TV': 'https://tv.apple.com/br',
  'Paramount+': 'https://www.paramountplus.com/br/',
  'Globoplay': 'https://globoplay.globo.com/',
  'Crunchyroll': 'https://www.crunchyroll.com/pt-br',
  'MUBI': 'https://mubi.com/pt/br',
  'YouTube': 'https://www.youtube.com/',
  'Looke': 'https://www.looke.com.br/',
};

export function providerDestination(group: ProviderGroup, title: string) {
  const amazonOnly = group.variants.length > 0 && group.variants.every(name => /amazon channel/i.test(name));
  const url = amazonOnly ? platformUrls['Prime Video'] : Object.prototype.hasOwnProperty.call(platformUrls, group.name) ? platformUrls[group.name] : undefined;
  return { href: url || justWatchLookup(title), direct: Boolean(url) };
}

export function recentCinemaRelease(date: string | undefined, hasDigital: boolean, now = Date.now()) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const timestamp = Date.parse(date + 'T00:00:00Z');
  const today = new Date(now);
  const age = (Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - timestamp) / 86_400_000;
  return Number.isFinite(age) && age >= 0 && age <= (hasDigital ? 30 : 60);
}
