import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import ShareBubble from '../modules/share-bubble';
import { saveVideo } from './download';
import { store } from './storage';
import { detectLink } from './links';

// Android only grants clipboard access once the window has focus, slightly after "active".
const FOCUS_DELAY_MS = 400;

export function useDownloader() {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const busyRef = useRef(false); // state updates are async; this blocks double starts in the same tick

  const download = useCallback(async (raw: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setUrl(raw);
    try {
      const r = await saveVideo(raw, setStatus, { quality: store.getSetting('quality') === 'min' ? 'min' : 'max' });
      store.markDownloaded(r.link, r.videoId);
      const what = r.count > 1 ? `${r.count} vídeos salvos` : 'Salvo';
      setStatus(`${what} na galeria via ${r.source} (${(r.bytes / 1048576).toFixed(1)} MB)${r.author ? ` — de @${r.author}` : ''}.`);
      setUrl('');
    } catch (e) {
      console.error('[saver] erro:', e);
      setStatus('');
      setError((e as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  useAutoSources(download, (message, link) => {
    setError('');
    setStatus(message);
    if (link) setUrl(link);
  });

  return { url, setUrl, busy, status, error, download };
}

// Starts downloads without the user pasting: "Compartilhar" menu, the floating bubble and the clipboard on open.
function useAutoSources(download: (link: string) => void, notify: (message: string, link?: string) => void) {
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const lastAutoLink = useRef<string | null>(null);

  useEffect(() => {
    async function checkClipboard(fromBubble: boolean) {
      if (!fromBubble && store.getSetting('autoDownload') === '0') return;
      await new Promise((r) => setTimeout(r, FOCUS_DELAY_MS));
      let link: string;
      try {
        link = detectLink(await Clipboard.getStringAsync()).url;
      } catch {
        if (fromBubble) notifyRef.current('Copie um link do TikTok ou do X e toque na bolha de novo.');
        return;
      }
      if (store.wasDownloaded(link)) {
        if (fromBubble) notifyRef.current('Esse link já foi baixado. Toque em Baixar para salvar de novo.', link);
        return;
      }
      // A failed auto attempt is not retried on every app switch; the user can still tap Baixar.
      if (!fromBubble && lastAutoLink.current === link) return;
      lastAutoLink.current = link;
      console.log('[saver] link da área de transferência:', link, fromBubble ? '(bolha)' : '(ao abrir)');
      download(link);
    }

    function onActive() {
      const shared = ShareBubble?.consumeSharedText();
      if (shared) {
        console.log('[saver] recebido pelo Compartilhar:', shared);
        download(shared);
        return;
      }
      checkClipboard(ShareBubble?.consumeBubbleTap() ?? false);
    }

    onActive();
    const subscriptions = [
      AppState.addEventListener('change', (state) => state === 'active' && onActive()),
      ShareBubble?.addListener('onSharedText', ({ text }) => download(text)),
      // Tap while the app is already in front: AppState won't change, so check here.
      ShareBubble?.addListener('onBubbleTap', () => {
        if (AppState.currentState === 'active' && ShareBubble?.consumeBubbleTap()) checkClipboard(true);
      }),
    ];
    return () => subscriptions.forEach((s) => s?.remove());
  }, [download]);
}
