import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import LoginVideoBackground from './LoginVideoBackground';
import { formatBRL, PLAN_PRICING, planTotalCents } from '@/lib/plan-pricing';
import { clearRecovery, getClient, getRecovery, isEntitled, isValidEmail, notifyAccountChanged, passwordIssue, startCheckout, useAccount, type Subscription } from '@/lib/account';

export type PendingPlan = { planId: string; billing: 'monthly' | 'annual' };
const PENDING_KEY = 'mox.pending-plan.v1';
const PENDING_TTL_MS = 2 * 60 * 60 * 1000; // um plano escolhido há mais de 2 h não vale mais
export const savePendingPlan = (p: PendingPlan) => { try { localStorage.setItem(PENDING_KEY, JSON.stringify({ ...p, at: Date.now() })); } catch { /* storage blocked */ } };
export const clearPendingPlan = () => { try { localStorage.removeItem(PENDING_KEY); } catch { /* storage blocked */ } };
export const readPendingPlan = (): PendingPlan | null => {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as (PendingPlan & { at?: number }) | null;
    const fresh = !!v && typeof v.at === 'number' && Date.now() - v.at < PENDING_TTL_MS;
    return fresh && v && PLAN_PRICING[v.planId] && (v.billing === 'monthly' || v.billing === 'annual') ? { planId: v.planId, billing: v.billing } : null;
  } catch { return null; }
};

type Step = 'loading' | 'email' | 'account' | 'signin' | 'verify' | 'summary' | 'paying' | 'return' | 'forgot' | 'forgot-sent' | 'reset';
const errorText: Record<string, string> = {
  not_configured: 'O pagamento ainda não está ativo neste ambiente.', unauthorized: 'Sua sessão expirou. Entre novamente.',
  origin_not_allowed: 'Este endereço não está liberado para pagamentos.', network: 'Não foi possível abrir o pagamento. Confira sua conexão e tente novamente.',
};

/** Telas de conta do MOX: e-mail → criar conta (ou entrar) → pagamento → confirmação. */
export default function AccountFlow({ initial, onBack }: { initial: 'signup' | 'signin' | 'return' | 'reset'; onBack: () => void }) {
  const account = useAccount();
  const [step, setStep] = useState<Step>('loading');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  // O spinner do começo (como nos grandes serviços) e depois a primeira tela certa.
  useEffect(() => {
    if (account.loading || started.current) return;
    started.current = true;
    const t = setTimeout(() => {
      if (initial === 'reset') setStep('reset');
      else if (initial === 'return') setStep('return');
      else if (initial === 'signup' && account.session && readPendingPlan()) setStep('summary');
      else setStep(initial === 'signin' ? 'signin' : 'email');
    }, 600);
    return () => clearTimeout(t);
  }, [account.loading, account.session, initial]);
  useEffect(() => { document.title = 'Conta | MOX'; }, []);

  const brand = <header className="entry-header"><button type="button" className="brand-wordmark entry-brand-button" onClick={onBack} aria-label="Voltar ao início">mox<span>•</span></button></header>;
  const spinner = (label: string) => <main className="entry entry-loading" aria-busy="true"><span className="entry-spinner" role="status" aria-label={label} /></main>;

  async function createAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const mail = String(f.get('email')).trim(); const confirm = String(f.get('confirm')).trim();
    const password = String(f.get('password')); const first = String(f.get('first')).trim(); const last = String(f.get('last')).trim();
    const problem = !isValidEmail(mail) ? 'Digite um e-mail válido.' : mail.toLowerCase() !== confirm.toLowerCase() ? 'Os e-mails não são iguais.' : passwordIssue(password) ?? (!first || !last ? 'Informe seu nome e sobrenome.' : '');
    if (problem) { setError(problem); return; }
    const c = getClient(); if (!c) return;
    setBusy(true); setError('');
    const { data, error: err } = await c.auth.signUp({ email: mail, password, options: { data: { first_name: first, last_name: last }, emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (err) {
      const code = (err as { code?: string }).code;
      setError(/registered|already/i.test(err.message) ? 'Este e-mail já tem uma conta. Entre para continuar.'
        : code === 'email_address_invalid' ? 'Este e-mail não é aceito. Use outro endereço.'
        : code === 'over_email_send_rate_limit' || /rate limit/i.test(err.message) ? 'Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo.'
        : code === 'weak_password' ? 'Esta senha é fraca demais. Escolha outra.'
        : 'Não foi possível criar a conta agora. Tente novamente.');
      return;
    }
    if (data.user && data.user.identities?.length === 0) { setError('Este e-mail já tem uma conta. Entre para continuar.'); return; }
    setEmail(mail);
    setStep(data.session ? 'summary' : 'verify');
  }

  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const c = getClient(); if (!c) return;
    setBusy(true); setError('');
    const { error: err } = await c.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('password')) });
    setBusy(false);
    if (err) { setError('E-mail ou senha incorretos.'); return; }
    const { data } = await c.from('mox_subscriptions').select('plan_id,billing,expires_at').maybeSingle();
    if (isEntitled(data as Subscription | null)) { notifyAccountChanged(); return; } // já assinante: o app libera sozinho
    if (initial === 'signup' && readPendingPlan()) setStep('summary'); else onBack();
  }

  async function sendRecovery(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const mail = String(new FormData(e.currentTarget).get('email')).trim();
    if (!isValidEmail(mail)) { setError('Digite um e-mail válido.'); return; }
    const c = getClient(); if (!c) return;
    setBusy(true); setError('');
    const { error: err } = await c.auth.resetPasswordForEmail(mail, { redirectTo: window.location.origin });
    setBusy(false);
    const code = (err as { code?: string } | null)?.code;
    if (code === 'over_email_send_rate_limit' || (err && /rate limit/i.test(err.message))) { setError('Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo.'); return; }
    setEmail(mail);
    setStep('forgot-sent'); // resposta igual exista a conta ou não: não revelamos quem tem cadastro
  }

  if (step === 'loading' || (account.loading && step !== 'reset')) return spinner('Carregando');
  if (step === 'reset') return <ResetPassword brand={brand} onDone={() => { clearRecovery(); notifyAccountChanged(); onBack(); }} onRequestNew={() => { clearRecovery(); setError(''); setStep('forgot'); }} />;
  if (step === 'forgot') return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Esqueceu a senha?</h1>
    <p className="entry-sub">Digite o e-mail da sua conta e enviaremos um link para criar uma nova senha.</p>
    <form className="entry-card" noValidate onSubmit={sendRecovery}>
      <label htmlFor="acc-forgot-email">Endereço de e-mail</label>
      <input id="acc-forgot-email" name="email" type="email" autoComplete="username" inputMode="email" data-tv-initial-focus defaultValue={email} />
      {error && <p className="entry-error" role="alert">{error}</p>}
      <button type="submit" className="entry-primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar link'}</button>
    </form>
    <p className="entry-aside"><strong>Lembrou?</strong><span><button type="button" className="entry-inline" onClick={() => { setError(''); setStep('signin'); }}>Entrar</button></span></p>
  </section></main>;
  if (step === 'forgot-sent') return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Confira seu e-mail</h1>
    <p className="entry-sub">Se existir uma conta com <strong>{email}</strong>, enviamos um link para criar uma nova senha. Olhe também a caixa de spam.</p>
    <button type="button" className="entry-primary" onClick={() => { setError(''); setStep('signin'); }}>Voltar para entrar</button>
    <button type="button" className="entry-link entry-skip" onClick={() => { setError(''); setStep('forgot'); }}>Enviar de novo</button>
  </section></main>;
  if (step === 'summary') return <Summary brand={brand} onBack={onBack} onConfirm={() => setStep('paying')} />;
  if (step === 'paying') return <Paying brand={brand} token={account.session?.access_token} onBack={onBack} />;
  if (step === 'return') return <Returning brand={brand} onBack={onBack} />;
  if (step === 'verify') return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Confirme seu e-mail</h1>
    <p className="entry-sub">Enviamos um link para <strong>{email}</strong>. Abra o e-mail, confirme e depois entre para fazer o pagamento.</p>
    <button type="button" className="entry-primary" onClick={() => { setError(''); setStep('signin'); }}>Já confirmei, entrar</button>
  </section></main>;

  if (step === 'email') return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Qual é o seu e-mail?</h1>
    <p className="entry-sub">Vamos usar para criar a sua conta MOX.</p>
    <form className="entry-card" noValidate onSubmit={e => { e.preventDefault(); if (!isValidEmail(email)) { setError('Digite um e-mail válido.'); return; } setError(''); setStep('account'); }}>
      <label htmlFor="acc-email-first">Endereço de e-mail</label>
      <input id="acc-email-first" data-tv-initial-focus type="email" autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} />
      {error && <p className="entry-error" role="alert">{error}</p>}
      <button type="submit" className="entry-primary">Continuar</button>
    </form>
    <p className="entry-aside"><strong>Já tem conta?</strong><span><button type="button" className="entry-inline" onClick={() => { setError(''); setStep('signin'); }}>Entrar</button></span></p>
  </section></main>;

  if (step === 'account') return <main className="entry">{brand}<section className="entry-stage entry-stage-account" aria-labelledby="entry-title">
    <h1 id="entry-title">Crie sua conta</h1>
    <p className="entry-sub">Você usará essas informações para assistir nos seus dispositivos favoritos.</p>
    <form className="entry-card entry-card-account" noValidate onSubmit={createAccount}>
      <div className="entry-field"><label htmlFor="acc-email">Endereço de e-mail</label>
        <input id="acc-email" name="email" type="email" autoComplete="email" defaultValue={email} /></div>
      <div className="entry-field"><label htmlFor="acc-confirm">Confirmar endereço de e-mail</label>
        <input id="acc-confirm" name="confirm" type="email" autoComplete="off" /></div>
      <div className="entry-field entry-span"><label htmlFor="acc-password">Senha</label>
        <input id="acc-password" name="password" type="password" autoComplete="new-password" aria-describedby="acc-password-hint" />
        <p id="acc-password-hint" className="entry-fine">A senha precisa ter pelo menos 10 caracteres, com no máximo 4 caracteres repetidos em sequência.</p></div>
      <div className="entry-field"><label htmlFor="acc-first">Nome</label>
        <input id="acc-first" name="first" autoComplete="given-name" /></div>
      <div className="entry-field"><label htmlFor="acc-last">Sobrenome</label>
        <input id="acc-last" name="last" autoComplete="family-name" /></div>
      <p className="entry-fine entry-span">Ao selecionar “Criar conta”, você confirma que tem 18 anos ou mais e concorda com os <Link to="/termos" target="_blank">Termos de Uso</Link> e com a <Link to="/privacidade" target="_blank">Política de Privacidade</Link> do MOX. Se uma criança for usar a conta, crie para ela um perfil Kids.</p>
      {error && <p className="entry-error entry-span" role="alert">{error}</p>}
      <button type="submit" className="entry-primary entry-span" disabled={busy}>{busy ? 'Criando conta…' : 'Criar conta'}</button>
    </form>
  </section></main>;

  return <main className="entry entry-with-video"><LoginVideoBackground />{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Entre</h1>
    <p className="entry-sub">Use o e-mail e a senha da sua conta MOX.</p>
    <form className="entry-card" noValidate onSubmit={signIn}>
      <label htmlFor="acc-signin-email">Endereço de e-mail</label>
      <input id="acc-signin-email" name="email" type="email" autoComplete="username" data-tv-initial-focus defaultValue={email} />
      <label htmlFor="acc-signin-password">Senha</label>
      <input id="acc-signin-password" name="password" type="password" autoComplete="current-password" />
      <button type="button" className="entry-inline entry-forgot" onClick={() => { setError(''); setStep('forgot'); }}>Esqueci minha senha</button>
      {error && <p className="entry-error" role="alert">{error}</p>}
      <button type="submit" className="entry-primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
    <p className="entry-aside"><strong>Ainda não tem conta?</strong><span><button type="button" className="entry-inline" onClick={() => { setError(''); setStep('email'); }}>Criar conta</button></span></p>
  </section></main>;
}

function ResetPassword({ brand, onDone, onRequestNew }: { brand: React.ReactNode; onDone: () => void; onRequestNew: () => void }) {
  const link = useRef(getRecovery());
  const [state, setState] = useState<'checking' | 'ready' | 'expired' | 'done'>(link.current && 'accessToken' in link.current ? 'checking' : 'expired');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const l = link.current; const c = getClient();
    if (!l || !('accessToken' in l) || !c) return;
    let alive = true;
    c.auth.setSession({ access_token: l.accessToken, refresh_token: l.refreshToken }).then(({ error: err }) => { if (alive) setState(err ? 'expired' : 'ready'); });
    return () => { alive = false; };
  }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password')); const again = String(f.get('again'));
    const problem = passwordIssue(password) ?? (password !== again ? 'As senhas não são iguais.' : '');
    if (problem) { setError(problem); return; }
    const c = getClient(); if (!c) return;
    setBusy(true); setError('');
    const { error: err } = await c.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      const code = (err as { code?: string }).code;
      setError(code === 'same_password' ? 'A nova senha precisa ser diferente da anterior.' : code === 'weak_password' ? 'Esta senha é fraca demais. Escolha outra.' : 'Não foi possível salvar a senha agora. Peça um novo link e tente de novo.');
      return;
    }
    setState('done');
  }
  if (state === 'checking') return <main className="entry entry-loading" aria-busy="true"><span className="entry-spinner" role="status" aria-label="Validando link" /></main>;
  if (state === 'expired') return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Este link não vale mais</h1>
    <p className="entry-sub">O link para criar a nova senha expirou ou já foi usado. Peça um novo.</p>
    <button type="button" className="entry-primary" onClick={onRequestNew}>Pedir novo link</button>
  </section></main>;
  if (state === 'done') return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Senha atualizada</h1>
    <p className="entry-sub">Pronto! Você já está logado com a nova senha.</p>
    <button type="button" className="entry-primary" onClick={onDone}>Continuar</button>
  </section></main>;
  return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Crie uma nova senha</h1>
    <p className="entry-sub">Escolha uma senha que você ainda não usou aqui.</p>
    <form className="entry-card" noValidate onSubmit={save}>
      <label htmlFor="acc-new-password">Nova senha</label>
      <input id="acc-new-password" name="password" type="password" autoComplete="new-password" data-tv-initial-focus aria-describedby="acc-new-hint" />
      <p id="acc-new-hint" className="entry-fine">A senha precisa ter pelo menos 10 caracteres, com no máximo 4 caracteres repetidos em sequência.</p>
      <label htmlFor="acc-new-again">Confirmar nova senha</label>
      <input id="acc-new-again" name="again" type="password" autoComplete="new-password" />
      {error && <p className="entry-error" role="alert">{error}</p>}
      <button type="submit" className="entry-primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
    </form>
  </section></main>;
}

function Summary({ brand, onBack, onConfirm }: { brand: React.ReactNode; onBack: () => void; onConfirm: () => void }) {
  const pending = readPendingPlan();
  useEffect(() => { if (!pending) onBack(); }, [pending, onBack]);
  if (!pending) return null;
  const total = planTotalCents(pending.planId, pending.billing);
  const annual = pending.billing === 'annual';
  return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Confira seu plano</h1>
    <p className="entry-sub">Falta só o pagamento. É este o valor que será cobrado.</p>
    <div className="entry-card entry-summary">
      <p className="entry-summary-plan">{PLAN_PRICING[pending.planId].name}</p>
      <p className="entry-summary-billing">{annual ? 'Anual parcelado' : 'Mensal'}</p>
      <p className="entry-summary-total" aria-label="Total a pagar"><strong>{formatBRL(total)}</strong> <span>{annual ? 'por 12 meses' : 'por mês'}</span></p>
      {annual && <p className="entry-fine">Equivale a {formatBRL(Math.round(total / 12))} por mês, cobrado de uma vez e parcelável no cartão.</p>}
      <p className="entry-fine">Pagamento único pela InfinitePay (Pix ou cartão). O acesso vale por {annual ? '12 meses' : '1 mês'} e não renova sozinho.</p>
      <button type="button" className="entry-primary" onClick={onConfirm}>Ir para o pagamento</button>
      <button type="button" className="entry-link entry-skip" onClick={onBack}>Trocar plano</button>
    </div>
  </section></main>;
}

function Paying({ brand, token, onBack }: { brand: React.ReactNode; token?: string; onBack: () => void }) {
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const pending = readPendingPlan();
    if (!pending || !token) { setError(!token ? 'unauthorized' : 'network'); return; }
    let alive = true;
    setError('');
    startCheckout(pending.planId, pending.billing, token).then(r => {
      if (!alive) return;
      if (r.url) { clearPendingPlan(); window.location.assign(r.url); } else setError(r.error ?? 'provider_error');
    });
    return () => { alive = false; };
  }, [token, attempt]);
  if (!error) return <main className="entry entry-loading" aria-busy="true"><span className="entry-spinner" role="status" aria-label="Abrindo pagamento" /></main>;
  return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Falta só o pagamento</h1>
    <p className="entry-error" role="alert">{errorText[error] ?? 'Não foi possível abrir o pagamento agora. Tente novamente em instantes.'}</p>
    <button type="button" className="entry-primary" onClick={() => setAttempt(n => n + 1)}>Tentar de novo</button>
    <button type="button" className="entry-link entry-skip" onClick={onBack}>Escolher outro plano</button>
  </section></main>;
}

function Returning({ brand, onBack }: { brand: React.ReactNode; onBack: () => void }) {
  const [tries, setTries] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) return;
    const c = getClient(); if (!c) return;
    let alive = true;
    const tick = async () => {
      const { data } = await c.from('mox_subscriptions').select('plan_id,billing,expires_at').maybeSingle();
      if (!alive) return;
      if (isEntitled(data as Subscription | null)) { setDone(true); notifyAccountChanged(); history.replaceState(null, '', '/'); return; }
      setTries(n => n + 1);
    };
    const t = setTimeout(tick, tries === 0 ? 800 : 3000);
    return () => { alive = false; clearTimeout(t); };
  }, [tries, done]);
  if (tries < 20) return <main className="entry entry-loading" aria-busy="true"><span className="entry-spinner" role="status" aria-label="Confirmando pagamento" /></main>;
  return <main className="entry">{brand}<section className="entry-stage" aria-labelledby="entry-title">
    <h1 id="entry-title">Ainda estamos confirmando</h1>
    <p className="entry-sub">O pagamento pode levar alguns instantes (Pix costuma ser rápido). Assim que for confirmado, o MOX libera sozinho.</p>
    <button type="button" className="entry-primary" onClick={() => setTries(0)}>Verificar de novo</button>
    <button type="button" className="entry-link entry-skip" onClick={onBack}>Voltar ao início</button>
  </section></main>;
}
