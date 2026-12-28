import CatalogImage from "./CatalogImage";
import { ArrowUpRight, Ticket, Tv } from 'lucide-react';
import { useState } from 'react';
import { getTitle, type MediaDetails, type Provider } from '@/lib/tmdb';
import { groupWatchProviderSections, justWatchLookup, providerDestination } from '@/lib/watch-providers';

function ProviderLogo({ provider }: { provider: Provider }) {
  const [failed, setFailed] = useState(false);
  return <span className="watch-provider-logo" aria-hidden="true">
    {provider.logo_path && !failed ? <CatalogImage src={`https://image.tmdb.org/t/p/w92${provider.logo_path}`} alt="" width={92} height={92}
      loading="lazy" decoding="async" onError={() => setFailed(true)} /> : <Tv size={23}/>}
  </span>;
}

export default function WhereToWatch({ details, inCinema }: { details: MediaDetails; inCinema: boolean }) {
  const title = getTitle(details);
  const sections = groupWatchProviderSections(details['watch/providers']?.results?.BR);
  return <section id="detail-where-to-watch" className="detail-providers detail-panel" aria-labelledby="where-to-watch-heading">
    <header className="detail-panel-heading"><h2 id="where-to-watch-heading" tabIndex={-1} data-section-heading>Onde assistir</h2></header>
    {inCinema && <div className="cinema-availability">
      <span className="cinema-availability-icon"><Ticket size={22} aria-hidden="true" /></span>
      <div className="cinema-availability-copy"><strong>Em cartaz nos cinemas</strong><p>Consulte as sessões disponíveis na sua cidade.</p></div>
      <a className="provider-lookup" href="https://www.ingresso.com/filmes" target="_blank" rel="noopener noreferrer">Ver sessões <ArrowUpRight size={16} aria-hidden="true" /></a>
    </div>}
    {sections.length ? <div className="watch-provider-groups">{sections.map(section => (
      <div className="watch-provider-group" key={section.key}>
        <h3>{section.label}</h3>
        <ul className="watch-provider-list">{section.providers.map(group => {
          const destination = providerDestination(group, title);
          return <li key={group.name}><a className="watch-provider-card" href={destination.href} target="_blank" rel="noopener noreferrer"
            aria-label={destination.direct ? `Abrir ${group.name}: ${section.label}` : `Ver opções de ${group.name} no JustWatch`}
            title={group.variants.join(' · ')}>
            <ProviderLogo provider={group.provider}/><span>{group.name}</span><ArrowUpRight className="watch-provider-arrow" size={15} aria-hidden="true"/>
          </a></li>;
        })}</ul>
      </div>
    ))}</div> : <p className="provider-empty">{inCinema ? 'Nenhuma opção digital confirmada no Brasil por enquanto.' : 'Ainda não há plataformas confirmadas para este título no Brasil.'}</p>}
    <a className="provider-lookup provider-check" href={justWatchLookup(title)} target="_blank" rel="noopener noreferrer">Ver todas as opções no JustWatch <ArrowUpRight size={16} aria-hidden="true" /></a>
  </section>;
}
