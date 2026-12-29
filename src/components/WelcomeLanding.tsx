import BrandLogo from './BrandLogo';
import { useEffect, useState } from 'react';
import CatalogImage from './CatalogImage';
import { setPlan, type PlanId } from '@/lib/ads';
import { accountsEnabled } from '@/lib/account';
import { formatBRL, PLAN_PRICING, planTotalCents, type Billing } from '@/lib/plan-pricing';
import AccountFlow, { savePendingPlan } from './AccountFlow';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Megaphone, Popcorn, Sparkles, Users } from 'lucide-react';
import { backdropUrl, CATEGORIES, fetchCategory, fetchNowPlayingBrazil, fetchTrending, getTitle, posterUrl, type MediaItem } from '@/lib/tmdb';

export const WELCOME_KEY = 'mox.welcome-seen';

const genreTiles = [
  { label: 'Filmes', tag: 'Cinema', to: '/category/movies' },
  { label: 'Séries', tag: 'Maratonas', to: '/category/series' },
  { label: 'Animes', tag: 'Coleção', to: '/category/anime' },
  { label: 'Doramas', tag: 'Coleção', to: '/category/doramas' },
  { label: 'Novelas', tag: 'Coleção', to: '/category/novelas' },
  { label: 'TV ao vivo', tag: 'Canais', to: '/tv' },
  { label: 'Acervo', tag: 'Descubra', to: '/acervo' },
];
const genreTabs = [
  { id: 18, label: 'Drama' }, { id: 28, label: 'Ação' }, { id: 35, label: 'Comédia' }, { id: 16, label: 'Animação' },
  { id: 878, label: 'Ficção científica' }, { id: 27, label: 'Terror' }, { id: 10749, label: 'Romance' },
];

type Plan = { id: string; name: string; tagline: string; price: string; featured?: boolean; features: { icon: typeof Check; text: string }[] };
/** Edite aqui nomes, preços e benefícios. Hoje o MOX é gratuito no acesso antecipado. */
export const plans: Plan[] = [
  { id: 'essencial', name: 'Essencial com anúncios', tagline: 'Para começar a assistir', price: 'R$ 19,90', features: [
    { icon: Check, text: '1 dispositivo por vez' }, { icon: Popcorn, text: 'Resolução de vídeo Full HD' }, { icon: Users, text: '2 perfis personalizáveis' }, { icon: Megaphone, text: 'Com anúncios no player' }] },
  { id: 'premium', name: 'Premium', tagline: 'O favorito de quem maratona', price: 'R$ 24,90', featured: true, features: [
    { icon: Check, text: '2 dispositivos ao mesmo tempo' }, { icon: Popcorn, text: 'Resolução de vídeo Full HD' }, { icon: Users, text: '4 perfis personalizáveis (1 Kids)' }, { icon: Megaphone, text: 'Sem anúncios' }] },
  { id: 'familia', name: 'Família', tagline: 'Todo mundo na mesma conta', price: 'R$ 34,90', features: [
    { icon: Check, text: '4 dispositivos ao mesmo tempo' }, { icon: Popcorn, text: 'Resolução de vídeo Full HD' }, { icon: Users, text: '5 perfis personalizáveis (1 Kids)' }, { icon: Megaphone, text: 'Sem anúncios' }, { icon: Sparkles, text: 'Acesso antecipado a novidades' }] },
];
const mosaicPattern = ['one', 'one', 'wide', 'big', 'one', 'wide', 'one', 'one', 'big', 'one', 'wide', 'one', 'one', 'wide', 'one', 'big'] as const;
const faq = [
  { q: 'Como começar?', a: 'Toque em Entrar, escolha seu perfil e pronto.' },
  { q: 'Em quais telas posso assistir?', a: 'No navegador do celular, computador e na TV. Para a TV, abra o endereço do MOX no navegador dela.' },
  { q: 'Meu histórico fica salvo?', a: 'Perfis, lista e histórico ficam salvos neste navegador.' },
  { q: 'Posso instalar como app?', a: 'Sim, o MOX é um PWA: use "Instalar" ou "Adicionar à tela inicial" no navegador.' },
];


const monthlyPrice = (price: string) => Number(price.replace(/[^\d,]/g, '').replace(',', '.'));
/** Mensal: preço por mês. Anual: total do ano em destaque, o equivalente por mês e quanto economiza. */
function PlanPrice({ planId, billing, className = 'plan-price' }: { planId: string; billing: Billing; className?: string }) {
  const monthly = PLAN_PRICING[planId].monthlyCents;
  if (billing === 'monthly') return <p className={className}><strong>{formatBRL(monthly)}</strong> <span>/mês</span></p>;
  const total = planTotalCents(planId, 'annual'); const full = monthly * 12;
  return <div className="plan-price-annual">
    <p className={className}><strong>{formatBRL(total)}</strong> <span>/ano</span></p>
    <p className="plan-price-sub">Equivale a {formatBRL(Math.round(total / 12))}/mês</p>
    <p className="plan-price-save">Economize {formatBRL(full - total)} <span>(no mensal seriam {formatBRL(full)})</span></p>
  </div>;
}
const money = (cents: number) => `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;

function EntryFlow({ step, goSignin, goPlans, finish }: { step: 'loading' | 'signin' | 'plans'; goSignin: () => void; goPlans: () => void; finish: () => void }) {
  const [contact, setContact] = useState('');
  const [billing, setBilling] = useState<'annual' | 'monthly'>('monthly');
  const [selected, setSelected] = useState('premium');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');
  async function pay() {
    setPaying(true); setPayError('');
    setPlan(selected as PlanId);
    try {
      // Só o id do plano e o tipo de cobrança vão para o servidor; o valor é calculado lá.
      const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planId: selected, billing }) });
      const data = await res.json().catch(() => ({})) as { url?: string; error?: string };
      if (res.ok && data.url) { window.location.assign(data.url); return; }
      setPayError(data.error === 'not_configured' ? 'O pagamento ainda não está ativo neste ambiente.' : 'Não foi possível abrir o pagamento agora. Tente novamente em instantes.');
    } catch {
      setPayError('Não foi possível abrir o pagamento agora. Confira sua conexão e tente novamente.');
    }
    setPaying(false);
  }
  useEffect(() => { document.title = step === 'plans' ? 'Escolha seu plano | MOX' : 'Entrar | MOX'; }, [step]);
  if (step === 'loading') return <main className="entry entry-loading" aria-busy="true"><span className="entry-spinner" role="status" aria-label="Carregando" /></main>;
  const brand = <header className="entry-header"><span className="brand-wordmark"><BrandLogo /></span>{step === 'signin' && <button type="button" className="entry-link" onClick={goPlans}>Cadastre-se agora</button>}</header>;
  if (step === 'signin') return <main className="entry">
    {brand}
    <section className="entry-stage" aria-labelledby="entry-title">
      <h1 id="entry-title">Entre</h1>
      <p className="entry-sub">Digite seu e-mail ou número de celular para entrar.</p>
      <form className="entry-card" onSubmit={e => { e.preventDefault(); goPlans(); }}>
        <label htmlFor="entry-contact">E-mail ou número de celular</label>
        <input id="entry-contact" data-tv-initial-focus autoComplete="username" inputMode="email" value={contact} onChange={e => setContact(e.target.value)} />
        <button type="submit" className="entry-primary">Continue</button>
      </form>
      <p className="entry-aside"><strong>Ainda não tem uma conta MOX?</strong><span>Você pode explorar agora, sem cadastro. <button type="button" className="entry-inline" onClick={goPlans}>Conheça os planos</button>.</span></p>
      <p className="entry-fine">O MOX ainda não tem contas: o que você digitar aqui não é enviado nem salvo.</p>
    </section>
    <footer className="entry-footer"><nav aria-label="Rodapé"><Link to="/termos" onClick={markWelcomeSeen}>Termos de Uso</Link><Link to="/privacidade" onClick={markWelcomeSeen}>Política de Privacidade</Link><Link to="/contato" onClick={markWelcomeSeen}>Ajuda</Link></nav><span>MOX © {new Date().getFullYear()}</span></footer>
  </main>;
  return <main className="entry">
    {brand}
    <section className="entry-stage entry-stage-wide" aria-labelledby="entry-plans">
      <h1 id="entry-plans">Escolha seu plano</h1>
      <p className="entry-sub">Filmes, séries, animes, doramas e TV ao vivo em um só lugar.</p>
      <div className="billing-toggle" role="tablist" aria-label="Cobrança"><button type="button" role="tab" aria-selected={billing === 'annual'} onClick={() => setBilling('annual')}>Anual parcelado <em>Economize 25%</em></button><button type="button" role="tab" aria-selected={billing === 'monthly'} onClick={() => setBilling('monthly')}>Mensal</button></div>
      <div className="entry-plans" role="radiogroup" aria-label="Planos">{plans.map(plan => {
        return <button key={plan.id} type="button" role="radio" aria-checked={selected === plan.id} className={`entry-plan${selected === plan.id ? ' is-selected' : ''}`} onClick={() => setSelected(plan.id)}>
          <h2>{plan.name}</h2>
          <PlanPrice planId={plan.id} billing={billing} className="entry-plan-price" />
          <ul>{plan.features.map(f => <li key={f.text}><f.icon size={18} aria-hidden="true" /><span>{f.text}</span></li>)}</ul>
        </button>;
      })}</div>
      <p className="entry-fine entry-fine-center">Pagamento seguro pela InfinitePay, com Pix ou cartão. Você será levado para a página de pagamento. No anual, o valor total é cobrado de uma vez e pode ser parcelado no cartão.</p>
      {payError && <p className="entry-error" role="alert">{payError}</p>}
      <button type="button" className="entry-primary entry-continue" onClick={pay} disabled={paying}>{paying ? 'Abrindo pagamento…' : 'Continuar para o pagamento'}</button>
      {payError && <button type="button" className="entry-link entry-skip" onClick={() => { setPlan('essencial'); finish(); }}>Continuar sem pagar por enquanto</button>}
    </section>
  </main>;
}

export function markWelcomeSeen() {
  try { sessionStorage.setItem(WELCOME_KEY, '1'); } catch { /* storage may be blocked */ }
}
export function welcomeSeen() {
  try { return sessionStorage.getItem(WELCOME_KEY) === '1'; } catch { return true; }
}

export default function WelcomeLanding({ onEnter: finish, returning = false }: { onEnter: () => void; returning?: boolean }) {
  const [step, setStep] = useState<'landing' | 'loading' | 'signin' | 'plans' | 'account'>(accountsEnabled && returning ? 'account' : 'landing');
  const [accountMode, setAccountMode] = useState<'signup' | 'signin' | 'return'>(returning ? 'return' : 'signup');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [premieres, setPremieres] = useState<MediaItem[]>([]);
  const [billing, setBilling] = useState<'annual' | 'monthly'>('monthly');
  const [tab, setTab] = useState(0);
  const [byGenre, setByGenre] = useState<Record<number, MediaItem[]>>({});
  useEffect(() => { if (step !== 'loading') return; const t = setTimeout(() => setStep('signin'), 600); return () => clearTimeout(t); }, [step]);
  useEffect(() => { document.title = 'MOX | Filmes, séries e TV'; }, []);
  useEffect(() => {
    let alive = true;
    Promise.allSettled([fetchTrending(), fetchCategory(CATEGORIES.movies), fetchCategory(CATEGORIES.movies, 2), fetchCategory(CATEGORIES.series), fetchCategory(CATEGORIES.anime), fetchNowPlayingBrazil()]).then(parts => {
      if (!alive) return;
      const seen = new Set<number>(); const all: MediaItem[] = [];
      parts.slice(0, 5).forEach((part, index) => { if (part.status !== 'fulfilled') return; const list = Array.isArray(part.value) ? part.value : part.value.results; list.forEach(item => { if (!item.poster_path || !item.backdrop_path || seen.has(item.id)) return; seen.add(item.id); all.push({ ...item, media_type: item.media_type ?? (index >= 3 ? 'tv' : 'movie') }); }); });
      setItems(all.slice(0, 48));
      const now = parts[5].status === 'fulfilled' ? (parts[5].value as MediaItem[]).filter(i => i.backdrop_path) : [];
      setPremieres((now.length >= 6 ? now : all).filter(i => i.backdrop_path).slice(0, 6));
    });
    return () => { alive = false; };
  }, []);
  const activeTab = genreTabs[tab];
  useEffect(() => {
    if (byGenre[activeTab.id]) return;
    let alive = true;
    fetchCategory(`discover/movie?sort_by=popularity.desc&with_genres=${activeTab.id}&vote_count.gte=200`).then(r => { if (alive) setByGenre(prev => ({ ...prev, [activeTab.id]: r.results.filter(i => i.backdrop_path).slice(0, 6) })); }).catch(() => undefined);
    return () => { alive = false; };
  }, [activeTab.id, byGenre]);
  const start = () => { if (accountsEnabled) { setAccountMode('signin'); setStep('account'); } else setStep('loading'); };
  const choosePlan = (id: string) => { if (!accountsEnabled) { setStep('plans'); return; } savePendingPlan({ planId: id, billing }); setAccountMode('signup'); setStep('account'); };
  const toPlans = () => document.getElementById('welcome-plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (step === 'account') return <AccountFlow key={accountMode} initial={accountMode} onBack={() => { setAccountMode('signup'); setStep('landing'); }} />;
  if (step !== 'landing') return <EntryFlow step={step} goSignin={() => setStep('signin')} goPlans={() => setStep('plans')} finish={finish} />;
  const tiles = items.slice(0, 40);
  const cheapest = money(Math.min(...plans.map(p => Math.round(monthlyPrice(p.price) * 100))));
  const genreItems = byGenre[activeTab.id] ?? [];
  return <main className="welcome">
    <header className="welcome-header"><span className="brand-wordmark"><BrandLogo /></span><div className="welcome-actions"><button type="button" className="welcome-enter welcome-enter-small is-dark" onClick={start}>Entrar</button><button type="button" className="welcome-enter welcome-enter-small" onClick={toPlans}>Assine agora</button></div></header>
    <section className="welcome-hero" aria-labelledby="welcome-title">
      <div className="welcome-mosaic" aria-hidden="true">{tiles.map((item, i) => {
        const kind = mosaicPattern[i % mosaicPattern.length];
        const src = kind === 'wide' ? backdropUrl(item.backdrop_path, 'w300') : posterUrl(item.poster_path, kind === 'big' ? 'w342' : 'w185');
        return <CatalogImage key={`${item.media_type}-${item.id}`} className={`mosaic-tile mosaic-${kind}`} width={kind === "wide" ? 300 : 185} height={kind === "wide" ? 169 : 278} src={src} alt="" loading={i < 8 ? 'eager' : 'lazy'} decoding="async" />;
      })}</div>
      <div className="welcome-hero-copy">
        <h1 id="welcome-title"><BrandLogo className="mox-brand-hero" /></h1>
        <p className="welcome-lead">Planos a partir de <strong>{cheapest}/mês</strong></p>
        <button type="button" data-tv-initial-focus className="welcome-enter" onClick={toPlans}>Assine agora</button>
      </div>
    </section>
    <section className="welcome-section" aria-labelledby="welcome-plans-title" id="welcome-plans">
      <h2 id="welcome-plans-title">Escolha o melhor plano para você</h2>
      <div className="billing-toggle" role="tablist" aria-label="Cobrança"><button type="button" role="tab" aria-selected={billing === 'annual'} onClick={() => setBilling('annual')}>Anual parcelado <em>Economize 25%</em></button><button type="button" role="tab" aria-selected={billing === 'monthly'} onClick={() => setBilling('monthly')}>Mensal</button></div>
      <div className="plan-grid">{plans.map(plan => {
        return <article key={plan.id} className="plan-card" aria-labelledby={`plan-${plan.id}`}>
          <header><h3 id={`plan-${plan.id}`}>{plan.name}</h3></header>
          <ul>{plan.features.map(f => <li key={f.text}><f.icon size={18} aria-hidden="true" /><span>{f.text}</span></li>)}</ul>
          <footer><PlanPrice planId={plan.id} billing={billing} />
            <button type="button" className="plan-select" onClick={() => choosePlan(plan.id)}>Selecionar plano</button></footer>
        </article>;
      })}</div>
      <p className="plan-note">{accountsEnabled ? 'Pagamento seguro pela InfinitePay, com Pix ou cartão. O acesso dura o período pago. No anual, o valor total é cobrado de uma vez e pode ser parcelado no cartão. Telas simultâneas e perfis por plano ainda não são limitados pelo app.' : 'Sem cobrança no acesso antecipado: os valores mostram como será a oferta do MOX. Telas simultâneas e perfis por plano ainda não são limitados pelo app. Economia anual calculada sobre 12 meses de plano mensal.'}</p>
    </section>
    <section className="welcome-section welcome-wide" aria-labelledby="welcome-genres">
      <h2 id="welcome-genres">Milhares de histórias esperando por você</h2>
      <div className="welcome-tall-track">{genreTiles.map((t, i) => { const ref = items[i * 3]; return <Link key={t.to} to={t.to} onClick={markWelcomeSeen} className="welcome-tall">
        {ref && <CatalogImage src={posterUrl(ref.poster_path, 'w342')} width={342} height={513} alt="" loading="lazy" decoding="async" />}
        <span className="welcome-tall-copy"><strong>{t.label}</strong><small>{t.tag}</small>{ref && <em>{getTitle(ref)}</em>}</span></Link>; })}</div>
    </section>
    <section className="welcome-section" aria-labelledby="welcome-all">
      <h2 id="welcome-all">Tudo isso e muito mais está no MOX</h2>
      <div className="welcome-genre-tabs"><button type="button" aria-label="Gênero anterior" onClick={() => setTab((tab + genreTabs.length - 1) % genreTabs.length)}><ChevronLeft size={22} /></button>
        <div role="tablist" aria-label="Gêneros">{[-1, 0, 1].map(offset => { const idx = (tab + offset + genreTabs.length) % genreTabs.length; return <button key={offset} type="button" role="tab" aria-selected={offset === 0} className={offset === 0 ? 'is-active' : ''} onClick={() => setTab(idx)}>{genreTabs[idx].label}</button>; })}</div>
        <button type="button" aria-label="Próximo gênero" onClick={() => setTab((tab + 1) % genreTabs.length)}><ChevronRight size={22} /></button></div>
      <ul className="welcome-grid3 welcome-grid3-genre">{genreItems.map(item => <li key={item.id}><CatalogImage src={backdropUrl(item.backdrop_path, 'w300')} width={300} height={169} alt={getTitle(item)} loading="lazy" decoding="async" /><span>{getTitle(item)}</span></li>)}</ul>
    </section>
    {premieres.length > 0 && <section className="welcome-section" aria-labelledby="welcome-new">
      <h2 id="welcome-new">Estreias, estreias e mais estreias</h2>
      <ul className="welcome-grid3">{premieres.map(item => <li key={`${item.media_type}-${item.id}`}><CatalogImage src={backdropUrl(item.backdrop_path, 'w300')} width={300} height={169} alt={getTitle(item)} loading="lazy" decoding="async" /><span>{getTitle(item)}</span></li>)}</ul>
      <button type="button" className="welcome-enter" onClick={toPlans}>Assine agora</button>
    </section>}
    <section className="welcome-section" aria-labelledby="welcome-faq">
      <h2 id="welcome-faq">Perguntas frequentes</h2>
      <div className="welcome-faq">{faq.map(f => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>
    </section>
    <footer className="welcome-footer"><nav aria-label="Rodapé"><Link to="/termos" onClick={markWelcomeSeen}>Termos</Link><Link to="/privacidade" onClick={markWelcomeSeen}>Privacidade</Link><Link to="/contato" onClick={markWelcomeSeen}>Contato</Link></nav><span>MOX © {new Date().getFullYear()}</span></footer>
  </main>;
}
