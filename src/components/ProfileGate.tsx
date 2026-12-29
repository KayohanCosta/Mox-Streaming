import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Baby, Check, ChevronLeft, ChevronRight, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import TvTextInput from './TvTextInput';
import { AVATARS, avatarArt } from './avatars';
import { COLLECTION_AVATARS, collectionAvatar, type AvatarGroup } from './avatar-collections';
import WelcomeLanding, { markWelcomeSeen, welcomeSeen } from './WelcomeLanding';
import { accountsEnabled, getRecovery, useAccount } from '@/lib/account';
import AccountFlow from './AccountFlow';
import { useProfileCloud } from '@/lib/profile-cloud';
import ProfileVideoBackground from './ProfileVideoBackground';
import { activeProfileId, clearPinFailures, createPin, getProfiles, isValidPin, kidsPathAllowed, pinLockSeconds, PROFILE_COLORS, PROFILE_EVENT, registerPinFailure, removeProfile, selectProfile, updateProfiles, verifyPin, type Profile } from '@/lib/profiles';

export function ProfileAvatar({ profile, small = false }: { profile: Profile; small?: boolean }) {
  const picture = collectionAvatar(profile.avatar);
  const original = avatarArt(profile.avatar);
  const imageStyle = picture ? {
    '--avatar-sheet': `url("${picture.sheet.replace(/\.webp$/, '.jpg')}")`,
    '--avatar-webp': `url("${picture.sheet}")`,
    backgroundPosition: `${picture.x}% ${picture.y}%`,
  } as React.CSSProperties : undefined;
  return <span className={`profile-avatar${small ? ' profile-avatar-small' : ''}`} style={{ '--profile-color': PROFILE_COLORS[profile.color] } as React.CSSProperties} aria-hidden="true">
    <span className="profile-avatar-shape"/>
    {picture ? <span className={`profile-avatar-image${picture.group !== 'netflix' ? ' has-webp' : ''}`} style={imageStyle}/> : original ? <svg className="profile-avatar-art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">{original.art}</svg> : <span className="profile-initial">{Array.from(profile.name.trim())[0]?.toLocaleUpperCase('pt-BR')}</span>}
  </span>;
}

type GalleryGroup = 'mox' | AvatarGroup;
const PAGE_SIZE = 36;
const ALL_CATEGORIES = 'Todos';
const GALLERY_GROUPS: { id: GalleryGroup; label: string }[] = [
  { id: 'mox', label: 'MOX' }, { id: 'netflix', label: 'Netflix' }, { id: 'disney', label: 'Disney+' }, { id: 'hbo', label: 'HBO Max' },
];

function AvatarGallery({ profile, onChange }: { profile: Profile; onChange: (id?: string) => void }) {
  const selected = collectionAvatar(profile.avatar);
  const [group, setGroup] = useState<GalleryGroup>(selected?.group ?? 'mox');
  const [category, setCategory] = useState(selected?.category ?? ALL_CATEGORIES);
  const [page, setPage] = useState(() => selected ? Math.floor(COLLECTION_AVATARS.filter(a => a.group === selected.group && a.category === selected.category).findIndex(a => a.id === selected.id) / PAGE_SIZE) : 0);
  const groupAvatars = COLLECTION_AVATARS.filter(a => a.group === group);
  const categories = [ALL_CATEGORIES, ...new Set(groupAvatars.map(a => a.category))];
  const items = group === 'mox' ? AVATARS : groupAvatars.filter(a => category === ALL_CATEGORIES || a.category === category);
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pageItems = items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  function changeGroup(next: GalleryGroup) {
    setGroup(next);
    setCategory(COLLECTION_AVATARS.find(a => a.group === next)?.category ?? ALL_CATEGORIES);
    setPage(0);
  }
  return <section id="profile-avatar-picker" className="profile-avatar-gallery" aria-label="Escolher avatar">
    <div className="profile-avatar-gallery-groups" role="group" aria-label="Coleções de avatares">
      {GALLERY_GROUPS.map(g => <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => changeGroup(g.id)}>{g.label}</button>)}
    </div>
    {group !== 'mox' && <div className="profile-avatar-gallery-categories" role="group" aria-label="Categorias de avatares">
      {categories.map(name => <button key={name} type="button" aria-pressed={category === name} onClick={() => { setCategory(name); setPage(0); }}>{name}</button>)}
    </div>}
    {group !== 'mox' && <p className="profile-avatar-gallery-count" aria-live="polite">{items.length} {items.length === 1 ? 'avatar' : 'avatares'}</p>}
    <div className="profile-avatar-picker" role="radiogroup" aria-label={group === 'mox' ? 'Avatar MOX' : category}>
      {group === 'mox' && <button type="button" role="radio" aria-checked={!profile.avatar} aria-label="Inicial do nome" className="profile-avatar-choice" onClick={() => onChange(undefined)}><ProfileAvatar profile={{ ...profile, avatar: undefined }} small/></button>}
      {pageItems.map(a => <button key={a.id} type="button" role="radio" aria-checked={profile.avatar === a.id} aria-label={a.label} className="profile-avatar-choice" onClick={() => onChange(a.id)}><ProfileAvatar profile={{ ...profile, avatar: a.id }} small/></button>)}
    </div>
    {totalPages > 1 && <div className="profile-avatar-gallery-pages">
      <button type="button" aria-label="Página anterior de avatares" aria-disabled={page === 0} onClick={() => setPage(n => Math.max(0, n - 1))}><ChevronLeft size={20}/></button>
      <span aria-live="polite">{page + 1} / {totalPages}</span>
      <button type="button" aria-label="Próxima página de avatares" aria-disabled={page >= totalPages - 1} onClick={() => setPage(n => Math.min(totalPages - 1, n + 1))}><ChevronRight size={20}/></button>
    </div>}
  </section>;
}

function PinPrompt({ profile, onCancel, onUnlock }: { profile: Profile; onCancel: () => void; onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(pinLockSeconds);
  const [forgot, setForgot] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!locked) return;
    const timer = setInterval(() => { const left = pinLockSeconds(); setLocked(left); if (!left) setError(''); }, 1000);
    return () => clearInterval(timer);
  }, [locked]);
  const submit = async (value: string) => {
    if (locked || !isValidPin(value)) return;
    if (await verifyPin(profile, value)) { clearPinFailures(); onUnlock(); return; }
    registerPinFailure(); setPin('');
    const left = pinLockSeconds(); setLocked(left);
    setError(left ? `Muitas tentativas. Aguarde ${left}s para tentar de novo.` : 'PIN incorreto. Tente novamente.');
  };
  return <form className="profile-editor profile-pin-prompt" onSubmit={e => { e.preventDefault(); void submit(pin); }}>
    <p className="profile-eyebrow">PERFIL PROTEGIDO</p><h1 id="profiles-title">Digite o PIN</h1>
    <ProfileAvatar profile={profile}/><p className="profile-pin-name">{profile.name}</p>
    <span className="profile-pin-lock" aria-hidden="true"><Lock size={16}/></span>
    <p className="profile-pin-label">Insira o PIN do perfil</p>
    <div className={`profile-pin-boxes${locked ? ' is-locked' : ''}`} role="presentation" onClick={() => inputRef.current?.focus()}>
      {Array.from({ length: 4 }).map((_, i) => (
        <span key={i} className={`profile-pin-box${pin.length === i && !locked ? ' is-active' : ''}${pin.length > i ? ' is-filled' : ''}`} aria-hidden="true">{pin.length > i ? '•' : ''}</span>
      ))}
      <input ref={inputRef} id="profile-pin-entry" aria-label="PIN de 4 dígitos" className="profile-pin-input" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" autoFocus disabled={locked > 0} value={pin}
        onChange={e => { const next = e.target.value.replace(/\D/g, '').slice(0, 4); setPin(next); setError(''); if (next.length === 4) void submit(next); }}/>
    </div>
    <p className="profile-pin-error" role="alert">{locked ? `Muitas tentativas. Aguarde ${locked}s para tentar de novo.` : error}</p>
    <button type="button" className="profile-pin-forgot" onClick={() => setForgot(v => !v)}>Esqueceu o PIN?</button>
    {forgot && <p className="profile-pin-forgot-hint">Peça para quem administra a conta remover o PIN em Editar.</p>}
    <div className="profile-editor-actions"><button type="button" className="profile-secondary" data-tv-back onClick={onCancel}>Cancelar</button><button className="profile-primary" type="submit" disabled={pin.length !== 4 || locked > 0}>Entrar</button></div>
  </form>;
}
export default function ProfileGate({ children }: { children: ReactNode }) {
  const location = useLocation(); const navigate = useNavigate();
  const [profiles, setProfiles] = useState(() => getProfiles());
  const [active, setActive] = useState(activeProfileId);
  const [managing, setManaging] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [unlocking, setUnlocking] = useState<{ profile: Profile; mode: 'watch' | 'edit' } | null>(null);
  const [pinDraft, setPinDraft] = useState('');
  const [pinRemove, setPinRemove] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  const modalOpen = !!editing && !unlocking;
  useEffect(() => {
    const stage = stageRef.current;
    if (!modalOpen || !stage) return;
    stage.setAttribute('inert', ''); stage.setAttribute('aria-hidden', 'true');
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { stage.removeAttribute('inert'); stage.removeAttribute('aria-hidden'); document.body.style.overflow = overflow; };
  }, [modalOpen]);
  useEffect(() => { setPinDraft(''); setPinRemove(false); setPinOpen(false); setAvatarOpen(false); }, [editing?.id]);
  const [deleting, setDeleting] = useState(false);
  const [welcomed, setWelcomed] = useState(welcomeSeen);
  const account = useAccount();
  const cloud = useProfileCloud(account.loading ? null : account.session?.user.id ?? null, accountsEnabled);
  useEffect(() => { if (cloud.error && cloud.ready) toast.warning("Sincronização pendente. Seus dados serão enviados quando a conexão voltar."); }, [cloud.error, cloud.ready]);
  const [recovering, setRecovering] = useState(() => accountsEnabled && !!getRecovery());
  useEffect(() => {
    const refresh = () => { setProfiles(getProfiles()); setActive(activeProfileId()); };
    window.addEventListener(PROFILE_EVENT, refresh); window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(PROFILE_EVENT, refresh); window.removeEventListener('storage', refresh); };
  }, []);
  const choosing = !active || location.pathname === '/profiles';
  const kidsBlocked = !!active && !choosing && profiles.some(p => p.id === active && p.kids) && !kidsPathAllowed(location.pathname);
  useEffect(() => { if (kidsBlocked) navigate('/', { replace: true }); }, [kidsBlocked, navigate]);
  useEffect(() => { if (choosing) document.title = 'Quem está assistindo? | MOX'; }, [choosing]);
  // Link de "esqueci minha senha": abre a tela de nova senha antes de qualquer outra coisa.
  if (recovering) return <AccountFlow initial="reset" onBack={() => setRecovering(false)} />;
  // Com contas ativas, só entra quem está logado e com assinatura válida (páginas legais seguem públicas).
  if (accountsEnabled && account.loading) return <main className="entry entry-loading" aria-busy="true"><span className="entry-spinner" role="status" aria-label="Carregando" /></main>;
  if (accountsEnabled && (!account.session || !account.entitled) && !/^\/(termos|privacidade|contato)\/?$/.test(location.pathname)) return <WelcomeLanding onEnter={() => undefined} returning={new URLSearchParams(location.search).get('pagamento') === 'retorno'} />;
  if (accountsEnabled && account.entitled && !cloud.ready) return <main className="entry entry-loading" aria-busy={!cloud.error}>{cloud.error ? <div role="alert"><p>Não foi possível sincronizar seus perfis.</p><button className="profile-primary" onClick={() => window.dispatchEvent(new Event("online"))}>Tentar novamente</button></div> : <span className="entry-spinner" role="status" aria-label="Sincronizando perfis" />}</main>;
  // Com contas ativas, quem chegou até aqui já está logado e assinante: segue direto para a escolha de perfil.
  if (choosing && !active && !welcomed && !accountsEnabled && location.pathname === '/') return <WelcomeLanding onEnter={() => { markWelcomeSeen(); setWelcomed(true); }} />;
  if (kidsBlocked) return null;
  if (!choosing) return <div key={active}>{children}</div>;
  const choose = (profile: Profile) => {
    if (profile.pin) { setUnlocking({ profile, mode: managing ? 'edit' : 'watch' }); return; }
    open(profile);
  };
  const open = (profile: Profile) => {
    if (managing) { setEditing({ ...profile }); setDeleting(false); return; }
    try { selectProfile(profile.id); if (location.pathname === '/profiles') navigate('/', { replace: true }); }
    catch { toast.error('Permita o armazenamento do navegador para selecionar um perfil.'); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!editing) return;
    try {
      if (pinDraft && !isValidPin(pinDraft)) { toast.error('O PIN deve ter 4 números.'); return; }
      const next: Profile = { ...editing };
      if (pinDraft) next.pin = await createPin(pinDraft); else if (pinRemove) delete next.pin;
      const exists = profiles.some(p => p.id === editing.id);
      updateProfiles(exists ? profiles.map(p => p.id === editing.id ? next : p) : [...profiles, next]);
      setEditing(null);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o perfil.'); }
  };
  const editorModal = editing && <div className="profile-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setEditing(null); }}>
    <form className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title" onSubmit={e => void save(e)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setEditing(null); } }}>
      <button type="button" className="profile-modal-close" aria-label="Fechar" onClick={() => setEditing(null)}><X size={26}/></button>
      <h2 id="profile-modal-title">{profiles.some(p => p.id === editing.id) ? 'Editar perfil' : 'Adicionar um perfil'}</h2>
      <p className="profile-modal-sub">{profiles.some(p => p.id === editing.id) ? 'Atualize o nome, a cor e a proteção deste perfil.' : 'Crie um perfil no MOX para outra pessoa.'}</p>
      <p className="profile-section-label">Identidade</p>
      <div className="profile-modal-identity">
        <button type="button" className="profile-avatar-edit" aria-expanded={avatarOpen} aria-controls="profile-avatar-picker" aria-label="Escolher avatar" onClick={() => setAvatarOpen(!avatarOpen)}><ProfileAvatar profile={editing}/><span className="profile-avatar-edit-badge" aria-hidden="true"><Pencil size={12}/></span></button>
        <div className="profile-modal-fields">
          <div className="profile-name-field"><label htmlFor="profile-name">Nome do perfil</label><TvTextInput id="profile-name" autoFocus autoComplete="off" maxLength={24} required value={editing.name} onValueChange={name => setEditing({ ...editing, name })} placeholder="Como podemos te chamar?"/></div>
        <fieldset className="profile-colors"><legend>Escolha sua cor</legend>{PROFILE_COLORS.map((color, i) => <button type="button" key={color} aria-label={['Roxo', 'Azul', 'Coral', 'Verde', 'Dourado'][i]} aria-pressed={editing.color === i} style={{ background: color }} onClick={() => setEditing({ ...editing, color: i })}>{editing.color === i && <Check size={18}/>}</button>)}</fieldset>
        </div>
      </div>
      {avatarOpen && <AvatarGallery profile={editing} onChange={avatar => setEditing({ ...editing, avatar })}/>}
      <p className="profile-section-label profile-section-label-divided">Preferências</p>
        <div className="profile-options-card">
          <button type="button" role="switch" aria-checked={!!editing.kids} className={`profile-option-row profile-kids-switch${editing.kids ? ' is-on' : ''}`} onClick={() => setEditing({ ...editing, kids: !editing.kids })}>
            <Baby size={20} aria-hidden="true"/><span><strong>Perfil Kids</strong><small>Só filmes, séries e animes infantis (livre ou 10 anos). Sem novelas, TV ao vivo e acervo.</small></span><i aria-hidden="true"/>
          </button>
          <button type="button" className="profile-option-row profile-pin-toggle" aria-expanded={pinOpen} aria-controls="profile-pin-panel" onClick={() => setPinOpen(!pinOpen)}>
            <Lock size={20} aria-hidden="true"/><span><strong>Bloqueio com PIN</strong><small>{pinRemove ? 'O PIN será removido ao salvar.' : pinDraft.length === 4 ? 'Novo PIN pronto para salvar.' : editing.pin ? 'PIN ativo neste perfil.' : 'Opcional. 4 números para abrir este perfil.'}</small></span><ChevronRight size={18} className="profile-pin-chevron" aria-hidden="true"/>
          </button>
          {pinOpen && <div id="profile-pin-panel" className="profile-pin-panel">
            <input id="profile-pin" aria-label="PIN de 4 dígitos" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="new-password" placeholder="4 números" value={pinDraft} onChange={e => { setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4)); setPinRemove(false); }}/>
            {editing.pin && !pinRemove && <button type="button" className="profile-pin-remove" onClick={() => { setPinRemove(true); setPinDraft(''); }}>Remover PIN</button>}
          </div>}
        </div>
      <div className="profile-modal-actions"><button className="profile-modal-save" type="submit" disabled={!editing.name.trim()}>Salvar</button><button type="button" className="profile-modal-cancel profile-modal-cancel-ghost" data-tv-back onClick={() => setEditing(null)}>Cancelar</button></div>
        {profiles.length > 1 && profiles.some(p => p.id === editing.id) && (deleting ? <div className="profile-delete-confirm"><p>{accountsEnabled ? "Excluir este perfil e seu histórico da conta?" : "Excluir este perfil e seu histórico neste navegador?"}</p><button type="button" className="profile-danger" onClick={() => { try { removeProfile(editing.id); setEditing(null); } catch { toast.error('Não foi possível excluir o perfil.'); } }}>Sim, excluir perfil</button><button type="button" className="profile-secondary" onClick={() => setDeleting(false)}>Manter perfil</button></div> : <button type="button" className="profile-delete" onClick={() => setDeleting(true)}><Trash2 size={15}/>Excluir perfil</button>)}
    </form>
  </div>;
  return <main className={`profile-screen profile-with-video${managing ? " profile-managing" : ""}`}>
    <ProfileVideoBackground />
    <header className="profile-header"><span className="brand-wordmark">mox<span>•</span></span>{active && <button className="profile-back" onClick={() => navigate('/')}><ChevronLeft size={18}/>Voltar ao início</button>}</header>
    <section ref={stageRef} className={`profile-stage${unlocking ? "" : " profile-picker-stage"}`} aria-labelledby={unlocking ? undefined : "profiles-title"}>
      {unlocking ? <PinPrompt profile={unlocking.profile} onCancel={() => setUnlocking(null)} onUnlock={() => { const { profile, mode } = unlocking; setUnlocking(null); if (mode === 'edit') { setEditing({ ...profile }); setDeleting(false); } else { try { selectProfile(profile.id); if (location.pathname === '/profiles') navigate('/', { replace: true }); } catch { toast.error('Permita o armazenamento do navegador para selecionar um perfil.'); } } }}/> : <>
        <h1 id="profiles-title">{managing ? 'Gerencie seus perfis' : 'Quem está assistindo?'}</h1>
        <div className="profile-options">{profiles.map(profile => <button key={profile.id} className="profile-option" onClick={() => choose(profile)} aria-label={`${managing ? 'Editar' : 'Assistir como'} ${profile.name}`}>
          <span className="profile-avatar-wrap"><ProfileAvatar profile={profile}/>{managing && <span className="profile-pencil" aria-hidden="true"><Pencil size={20}/></span>}</span><span className="profile-name">{profile.pin && <Lock size={13} className="profile-lock" aria-label="Protegido por PIN"/>}{profile.name}{profile.kids && <em className="profile-kids-pill">Kids</em>}</span>
        </button>)}{profiles.length < 5 && <button className="profile-option profile-add" onClick={() => { setEditing({ id: typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "profile-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10), name: '', color: profiles.length % PROFILE_COLORS.length }); setDeleting(false); }}><span className="profile-avatar-wrap"><span className="profile-avatar profile-avatar-add"><Plus size={38} strokeWidth={1.5} aria-hidden="true"/></span></span><span className="profile-name">Novo perfil</span></button>}</div>
        <button className={`profile-manage ${managing ? 'profile-primary' : 'profile-secondary'}`} aria-label={managing ? "Concluir edição de perfis" : "Editar perfis"} data-tv-back={managing ? "" : undefined} onClick={() => setManaging(!managing)}>{managing ? 'Concluir' : 'Editar'}</button>

      </>}
    </section>{!unlocking && editorModal}{accountsEnabled && <footer className="profile-footer profile-picker-footer"><button type="button" className="profile-signout" onClick={() => void account.signOut()}>Sair da conta</button></footer>}
  </main>;
}
