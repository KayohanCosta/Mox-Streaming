import { useState, useSyncExternalStore } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { getPwaState, installMox, subscribePwa, updateMox } from '@/lib/pwa';

export default function PwaControls() {
  const { installed, prompt, update, online } = useSyncExternalStore(subscribePwa, getPwaState, getPwaState);
  const [help, setHelp] = useState(false);
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const install = async () => { if (prompt) { if (!await installMox()) setHelp(true); } else { setHelp(value => !value); } };
  return <div className="pwa-controls">
    {!installed && <button type="button" aria-expanded={help} onClick={install}><Download size={17} aria-hidden="true"/> Instalar MOX</button>}
    {help && !installed && <p className="pwa-install-help" role="status">{ios ? 'No Safari, abra Compartilhar e toque em Adicionar à Tela de Início.' : 'Abra o menu do navegador e procure Instalar aplicativo ou Adicionar à tela inicial. A instalação exige um navegador compatível e HTTPS (ou localhost).'} </p>}
    {update && <button type="button" onClick={updateMox}><RefreshCw size={17} aria-hidden="true"/> Atualizar MOX</button>}
    {!online && <p role="status">Você está sem conexão. O catálogo e os vídeos precisam de internet.</p>}
  </div>;
}
