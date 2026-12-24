import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import IPTVPlayer from '@/components/IPTVPlayer';
import { accountsEnabled } from '@/lib/account';
import { PlaybackError, requestPlay, sendBeat, stopPlayback } from '@/lib/playback';

const TITLE_ID = 'teste-de-video';
const BEAT_MS = 30_000;

/** Título de demonstração (Big Buck Bunny, CC BY 3.0) servido pelo porteiro de reprodução. */
export default function DemoPlayPage() {
  const navigate = useNavigate();
  const [attribution, setAttribution] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const beating = useRef<ReturnType<typeof setInterval>>();

  const getStreamUrl = useCallback(async (_source: string, _s?: number, _e?: number, _l?: unknown, signal?: AbortSignal) => {
    const grant = await requestPlay(TITLE_ID, signal);
    setAttribution(grant.attribution);
    setBlocked(null);
    return grant.url;
  }, []);

  // Sinal de "estou assistindo" a cada 30 s: segura a tela no limite do plano e corta se a assinatura vencer.
  useEffect(() => {
    if (!accountsEnabled) return;
    beating.current = setInterval(() => { sendBeat().catch(e => { if (e instanceof PlaybackError && e.code === 'subscription_required') setBlocked(e.message); }); }, BEAT_MS);
    const leave = () => { void stopPlayback(); };
    window.addEventListener('pagehide', leave);
    return () => { clearInterval(beating.current); window.removeEventListener('pagehide', leave); void stopPlayback(); };
  }, []);

  useEffect(() => { document.title = 'teste de video | MOX'; }, []);
  const close = () => navigate('/');

  if (!accountsEnabled) return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black px-6 text-center text-white">
    <p className="max-w-md text-lg font-semibold">A reprodução protegida precisa das contas MOX ativas neste ambiente.</p>
    <button type="button" onClick={close} className="rounded-full border border-white/25 px-5 py-2 text-sm">Voltar</button>
  </main>;

  return <main className="fixed inset-0 bg-black">
    {blocked
      ? <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-5 px-6 text-center text-white">
        <p className="max-w-md text-lg font-semibold">{blocked}</p>
        <button type="button" onClick={close} className="rounded-full border border-white/25 px-5 py-2 text-sm">Voltar ao início</button>
      </div>
      : <IPTVPlayer contentTitle="teste de video" source="demo" playbackKey={TITLE_ID} getStreamUrl={getStreamUrl} onClose={close} />}
    {attribution && !blocked && <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-white/45">{attribution}</p>}
  </main>;
}
