import { getTitle, type MediaDetails } from "@/lib/tmdb";

type Fact = { label: string; value: string };

function regionName(code: string, fallback: string) {
  // Older TV browsers can lack Intl.DisplayNames.
  const Names = (Intl as unknown as { DisplayNames?: new (locales: string[], options: { type: "region" }) => { of: (code: string) => string | undefined } }).DisplayNames;
  try { return Names ? new Names(["pt-BR"], { type: "region" }).of(code) || fallback : fallback; }
  catch { return fallback; }
}

export function titleFacts(details: MediaDetails, certification: string | null): Fact[] {
  const original = details.original_title || details.original_name;
  const directors = details.credits?.crew?.filter(person => person.job === "Director").map(person => person.name) || [];
  const countries = details.production_countries?.length
    ? details.production_countries.map(country => regionName(country.iso_3166_1, country.name))
    : (details.origin_country || []).map(code => regionName(code, code));
  const studios = details.production_companies?.map(company => company.name) || [];
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].join(" · ");
  const cert = certification?.trim();
  const creators = details.created_by?.map(person => person.name) || [];
  const networks = details.networks?.map(network => network.name) || [];
  const statusLabels: Record<string, string> = {
    'Returning Series': 'Em andamento', 'Ended': 'Encerrada', 'Canceled': 'Cancelada',
    'In Production': 'Em produção', 'Planned': 'Planejada', 'Pilot': 'Piloto',
    'Released': 'Lançado', 'Post Production': 'Em pós-produção', 'Rumored': 'Rumores',
  };
  let language = '';
  if (details.original_language) {
    const Names = (Intl as unknown as { DisplayNames?: new (locales: string[], options: { type: 'language' }) => { of: (code: string) => string | undefined } }).DisplayNames;
    try { language = Names ? new Names(['pt-BR'], {type:'language'}).of(details.original_language) || details.original_language : details.original_language; }
    catch { language = details.original_language; }
  }

  return [
    { label: "Título original", value: original && original !== getTitle(details) ? original : "" },
    { label: "Direção", value: unique(directors) },
    { label: "Criação", value: unique(creators) },
    { label: "País de origem", value: unique(countries) },
    { label: "Idioma original", value: language ? language.charAt(0).toLocaleUpperCase("pt-BR") + language.slice(1) : "" },
    { label: "Emissora ou plataforma original", value: unique(networks) },
    { label: "Status", value: statusLabels[details.status || ""] || "" },
    { label: "Classificação indicativa", value: cert === "L" ? "Livre" : cert && /^\d+$/.test(cert) ? `${cert} anos` : cert || "" },
    { label: "Estúdios e produtoras", value: unique(studios) },
  ].filter(fact => Boolean(fact.value));
}

export default function TitleFacts({ facts }: { facts: Fact[] }) {
  return <section id="detail-facts" className="detail-panel detail-facts" aria-labelledby="facts-heading">
    <header className="detail-panel-heading"><h2 id="facts-heading" tabIndex={-1} data-section-heading>Detalhes</h2></header>
    {facts.length ? <dl>{facts.map(fact => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl> : <p className="detail-section-note">Ainda não há informações complementares disponíveis.</p>}
  </section>;
}
