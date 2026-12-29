import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import VideoPlayer from '@/components/VideoPlayer';
import { accountsEnabled } from '@/lib/account';
import { getDemoProgress, saveDemoProgress } from '@/lib/demo-progress';
import { PlaybackError, requestPlay, sendBeat, stopPlayback } from '@/lib/playback';

const TITLES: Record<string, string> = { 'teste-de-video': 'teste de video', 'teste-mp4': 'teste de video (MP4 simples)' };
const BEAT_MS = 30_000;

/** Título de demonstração (Big Buck Bunny, CC BY 3.0) servido pelo porteiro de reprodução. */
export default function DemoPlayPage() {
  const navigate = useNavigate();
  const titleId = useParams().titleId ?? '';
  const known = Object.prototype.hasOwnProperty.call(TITLES, titleId);
  const [attribution, setAttribution] = useState<string | null>(null);
  const [rating, setRating] = useState<string | undefined>();
  const [startAt] = useState(() => { const p = getDemoProgress(titleId); return p && !p.completed ? p.currentTime : 0; });
  const [blocked, setBlocked] = useState<string | null>(null);
  const beating = useRef<ReturnType<typeof setInterval>>();

  const getStreamUrl = useCallback(async (_source: string, _s?: number, _e?: number, _l?: unknown, signal?: AbortSignal) => {
    const grant = await requestPlay(titleId, signal);
    setAttribution(grant.attribution);
    setRating(grant.rating);
    setBlocked(null);
    return grant.url;
  }, [titleId]);

  // Sinal de "estou assistindo" a cada 30 s: segura a tela no limite do plano e corta se a assinatura vencer.
  useEffect(() => {
    if (!accountsEnabled || !known) return;
    beating.current = setInterval(() => { sendBeat().catch(e => { if (e instanceof PlaybackError && e.code === 'subscription_required') setBlocked(e.message); }); }, BEAT_MS);
    const leave = () => { void stopPlayback(); };
    window.addEventListener('pagehide', leave);
    return () => { clearInterval(beating.current); window.removeEventListener('pagehide', leave); void stopPlayback(); };
  }, []);

  useEffect(() => { document.title = `${TITLES[titleId] ?? 'Demonstração'} | MOX`; }, [titleId]);
  const close = () => navigate('/');

  if (!accountsEnabled) return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black px-6 text-center text-white">
    <p className="max-w-md text-lg font-semibold">{known ? 'A reprodução protegida precisa das contas MOX ativas neste ambiente.' : 'Este vídeo de demonstração não existe.'}</p>
    <button type="button" onClick={close} className="rounded-full border border-white/25 px-5 py-2 text-sm">Voltar</button>
  </main>;

  return <main className="fixed inset-0 bg-black">
    {blocked
      ? <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-5 px-6 text-center text-white">
        <p className="max-w-md text-lg font-semibold">{blocked}</p>
        <button type="button" onClick={close} className="rounded-full border border-white/25 px-5 py-2 text-sm">Voltar ao início</button>
      </div>
      : <VideoPlayer contentTitle={TITLES[titleId]} source="demo" playbackKey={titleId} audioOptions={[]} getStreamUrl={getStreamUrl} certification={rating} credit={attribution} initialTime={startAt}
        onProgress={p => saveDemoProgress(titleId, { currentTime: p.currentTime, duration: p.duration, completed: p.completed })} onClose={close} />}
  </main>;
}
