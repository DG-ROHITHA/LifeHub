import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Hand,
  Link as LinkIcon,
  RotateCcw,
  ScanLine,
  Send,
  Upload,
  Wifi,
} from 'lucide-react';
import { formatBytes, sanitizeFileName } from '../../core/validation/fileValidation';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  decodeSignalPayload,
  DROP_CHUNK_SIZE,
  DROP_MAX_FILE_BYTES,
  encodeSignalPayload,
  validateIncomingMeta,
  type DropControlMessage,
  type DropFileMeta,
} from './dropProtocol';
import {
  buildDropJoinUrl,
  fetchLocalSignalInfo,
  generateRoomCode,
  isValidRoomCode,
  pollRoomSignals,
  postRoomSignal,
} from './localSignalClient';
import { QrScannerPanel } from './QrScannerPanel';
import { AirGestureCamera } from './AirGestureCamera';
import styles from './DropPage.module.css';

type DropMode = 'send' | 'receive';

interface ReceivedItem {
  id: string;
  name: string;
  size: number;
  url: string;
}

async function waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>((resolve) => {
    const timeout = window.setTimeout(resolve, 2500);
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timeout);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onChange);
  });
}

export function DropPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRoom = searchParams.get('room') ?? '';
  const hasAutoRoom = isValidRoomCode(initialRoom);

  const [mode, setMode] = useState<DropMode>(hasAutoRoom ? 'receive' : 'send');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string>(
    hasAutoRoom ? `Joining room ${initialRoom}...` : 'Ready on local Wi-Fi',
  );
  const [progress, setProgress] = useState<number>(0);
  const [copied, setCopied] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrTooLarge, setQrTooLarge] = useState(false);

  // Quick Wi-Fi Room state
  const [roomCode, setRoomCode] = useState(hasAutoRoom ? initialRoom.toUpperCase() : '');
  const [joinUrl, setJoinUrl] = useState('');
  const [lanWarning, setLanWarning] = useState<string | null>(null);
  const [relayAvailable, setRelayAvailable] = useState<boolean | null>(null);

  // WebRTC refs
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const peerIdRef = useRef<string>(crypto.randomUUID());
  const pollTimerRef = useRef<number | null>(null);
  const autoJoinAttemptedRef = useRef(false);

  // Sender state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [grabbed, setGrabbed] = useState(false);
  const [offerCode, setOfferCode] = useState('');
  const [answerInput, setAnswerInput] = useState('');

  // Receiver state
  const [offerInput, setOfferInput] = useState('');
  const [answerCode, setAnswerCode] = useState('');
  const [incomingGrab, setIncomingGrab] = useState<{ name: string; size: number } | null>(null);
  const [receivedFiles, setReceivedFiles] = useState<ReceivedItem[]>([]);

  const selectedFileRef = useRef<File | null>(null);
  useEffect(() => {
    selectedFileRef.current = selectedFile;
  }, [selectedFile]);

  const incomingMetaRef = useRef<DropFileMeta | null>(null);
  const incomingChunksRef = useRef<ArrayBuffer[]>([]);
  const incomingBytesRef = useRef<number>(0);
  const receivedUrlsRef = useRef<string[]>([]);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const cleanupConnection = () => {
    stopPolling();
    channelRef.current?.close();
    channelRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    setConnected(false);
  };

  useEffect(() => {
    const urls = receivedUrlsRef.current;
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      channelRef.current?.close();
      channelRef.current = null;
      pcRef.current?.close();
      pcRef.current = null;
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  // Check once whether the local Wi-Fi signaling endpoint is running
  useEffect(() => {
    let cancelled = false;
    fetchLocalSignalInfo().then((info) => {
      if (!cancelled) {
        setRelayAvailable(info.available);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Render whichever QR code is active: short joinUrl takes priority (always tiny & scannable!)
  const activeQrContent = joinUrl || (mode === 'send' ? offerCode : answerCode);

  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !activeQrContent) {
      return;
    }

    let cancelled = false;
    QRCode.toCanvas(
      canvas,
      activeQrContent,
      {
        width: joinUrl ? 220 : 210,
        margin: 2,
        errorCorrectionLevel: joinUrl ? 'M' : 'L',
        color: { dark: '#2f2620', light: '#ffffff' },
      },
      (err) => {
        if (cancelled) return;
        setQrTooLarge(Boolean(err));
      },
    );

    return () => {
      cancelled = true;
    };
  }, [activeQrContent, joinUrl]);

  const sendFileInChunks = useCallback(async (file: File) => {
    const channel = channelRef.current;
    if (!channel || channel.readyState !== 'open') {
      setError('Devices are not connected yet.');
      return;
    }

    setError(null);
    setProgress(0);

    const meta: DropFileMeta = {
      type: 'meta',
      name: sanitizeFileName(file.name),
      size: file.size,
      mime: file.type || 'application/octet-stream',
    };
    channel.send(JSON.stringify(meta));
    setStatusText(`Sending "${meta.name}"...`);

    let offset = 0;
    while (offset < file.size) {
      if (channel.bufferedAmount > DROP_CHUNK_SIZE * 16) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      const slice = file.slice(offset, offset + DROP_CHUNK_SIZE);
      const buffer = await slice.arrayBuffer();
      channel.send(buffer);
      offset += buffer.byteLength;
      setProgress(Math.min(100, Math.round((offset / file.size) * 100)));
    }

    channel.send(JSON.stringify({ type: 'done' } satisfies DropControlMessage));
    setGrabbed(false);
    setStatusText(`Sent "${meta.name}" — ready for another!`);
  }, []);

  const attachChannelHandlers = useCallback(
    (channel: RTCDataChannel) => {
      channel.binaryType = 'arraybuffer';
      channelRef.current = channel;

      channel.onopen = () => {
        stopPolling();
        setConnected(true);
        setScannerOpen(false);
        setStatusText('Connected! Ready for Air Grab & Drop.');
      };

      channel.onclose = () => {
        setConnected(false);
        setStatusText('Disconnected. Start a new link to transfer.');
      };

      channel.onmessage = (msgEvent) => {
        if (typeof msgEvent.data === 'string') {
          try {
            const parsed = JSON.parse(msgEvent.data) as DropControlMessage;

            if (parsed.type === 'grab') {
              setIncomingGrab({
                name: sanitizeFileName(parsed.name),
                size: parsed.size,
              });
              setStatusText(`"${sanitizeFileName(parsed.name)}" is grabbed! Ready to catch.`);
              return;
            }

            if (parsed.type === 'drop') {
              const fileToSend = selectedFileRef.current;
              if (fileToSend) {
                void sendFileInChunks(fileToSend);
              }
              return;
            }

            if (parsed.type === 'meta') {
              const meta = validateIncomingMeta(parsed);
              incomingMetaRef.current = meta;
              incomingChunksRef.current = [];
              incomingBytesRef.current = 0;
              setIncomingGrab(null);
              setStatusText(`Receiving "${meta.name}"...`);
              return;
            }

            if (parsed.type === 'done' && incomingMetaRef.current) {
              const meta = incomingMetaRef.current;
              const blob = new Blob(incomingChunksRef.current, { type: meta.mime });
              const url = URL.createObjectURL(blob);
              receivedUrlsRef.current.push(url);
              setReceivedFiles((prev) => [
                { id: crypto.randomUUID(), name: meta.name, size: meta.size, url },
                ...prev,
              ]);
              setProgress(100);
              setStatusText(`Received "${meta.name}"! Ready for another.`);
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Invalid control message received.');
          }
          return;
        }

        if (msgEvent.data instanceof ArrayBuffer && incomingMetaRef.current) {
          incomingChunksRef.current.push(msgEvent.data);
          incomingBytesRef.current += msgEvent.data.byteLength;
          const pct = Math.min(
            100,
            Math.round((incomingBytesRef.current / incomingMetaRef.current.size) * 100),
          );
          setProgress(pct);
        }
      };
    },
    [sendFileInChunks],
  );

  const resetAll = (clearQuery = true) => {
    cleanupConnection();
    setError(null);
    setProgress(0);
    setGrabbed(false);
    setIncomingGrab(null);
    setScannerOpen(false);
    setLanWarning(null);
    setQrTooLarge(false);
    setStatusText('Ready on local Wi-Fi');
    setRoomCode('');
    setJoinUrl('');
    setOfferCode('');
    setAnswerInput('');
    setOfferInput('');
    setAnswerCode('');
    setSelectedFile(null);
    incomingMetaRef.current = null;
    incomingChunksRef.current = [];
    incomingBytesRef.current = 0;
    if (clearQuery && searchParams.has('room')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setError('Clipboard blocked—select and copy manually.');
    }
  };

  // --- QUICK WI-FI ROOM FLOW (Tiny scannable QR link!) ---
  const handleStartQuickShare = async () => {
    if (typeof RTCPeerConnection === 'undefined') {
      setError('WebRTC is not supported in this browser.');
      return;
    }

    cleanupConnection();
    setError(null);
    setLanWarning(null);
    setProgress(0);
    setStatusText('Preparing mobile QR link...');

    try {
      const info = await fetchLocalSignalInfo();
      setRelayAvailable(info.available);
      if (!info.available) {
        setError(
          'Local Wi-Fi pairing relay is only available when running via "npm run dev" (or once hosted). Use Manual Code below instead.',
        );
        setShowManual(true);
        return;
      }

      const nextRoom = generateRoomCode(6);
      const url = buildDropJoinUrl(nextRoom, {
        origin: window.location.origin,
        lanIp: info.lanIp,
        port: info.port,
      });

      if (!info.lanIp && window.location.hostname === 'localhost') {
        setLanWarning(
          'Could not detect your Wi-Fi IP automatically. Check your PC IPv4 address (ipconfig) and share it with your phone.',
        );
      }

      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;
      const channel = pc.createDataChannel('lifehub-drop', { ordered: true });
      attachChannelHandlers(channel);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);

      if (!pc.localDescription?.sdp) {
        throw new Error('Could not create connection offer.');
      }

      const posted = await postRoomSignal(nextRoom, peerIdRef.current, {
        kind: 'offer',
        sdp: pc.localDescription.sdp,
      });
      if (!posted) {
        throw new Error('Could not reach local pairing relay.');
      }

      setRoomCode(nextRoom);
      setJoinUrl(url);
      setStatusText('Scan the QR with your phone camera!');

      let cursor = 0;
      let answerApplied = false;
      pollTimerRef.current = window.setInterval(() => {
        void (async () => {
          if (answerApplied || !pcRef.current) return;
          const messages = await pollRoomSignals(nextRoom, peerIdRef.current, cursor);
          for (const msg of messages) {
            cursor = Math.max(cursor, msg.id);
            const p = msg.payload as { kind?: string; sdp?: string } | undefined;
            if (p?.kind === 'answer' && typeof p.sdp === 'string' && pcRef.current) {
              answerApplied = true;
              await pcRef.current.setRemoteDescription({ type: 'answer', sdp: p.sdp });
              setStatusText('Phone found! Connecting...');
            }
          }
        })();
      }, 800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start Quick Wi-Fi QR sharing.');
      setStatusText('Ready on local Wi-Fi');
    }
  };

  const handleJoinQuickRoom = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!isValidRoomCode(code)) {
        setError('Enter a valid 6-character room code.');
        return;
      }
      if (typeof RTCPeerConnection === 'undefined') {
        setError('WebRTC is not supported in this browser.');
        return;
      }

      cleanupConnection();
      setError(null);
      setRoomCode(code);
      setStatusText(`Looking for sender in room ${code}...`);

      let cursor = 0;
      let offerHandled = false;

      const tryPoll = async () => {
        if (offerHandled) return;
        const messages = await pollRoomSignals(code, peerIdRef.current, cursor);
        for (const msg of messages) {
          cursor = Math.max(cursor, msg.id);
          const p = msg.payload as { kind?: string; sdp?: string } | undefined;
          if (p?.kind === 'offer' && typeof p.sdp === 'string' && !offerHandled) {
            offerHandled = true;
            try {
              const pc = new RTCPeerConnection({ iceServers: [] });
              pcRef.current = pc;
              pc.ondatachannel = (event) => {
                attachChannelHandlers(event.channel);
              };
              await pc.setRemoteDescription({ type: 'offer', sdp: p.sdp });
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await waitForIceGathering(pc);

              if (!pc.localDescription?.sdp) {
                throw new Error('Could not create answer.');
              }

              await postRoomSignal(code, peerIdRef.current, {
                kind: 'answer',
                sdp: pc.localDescription.sdp,
              });
              setStatusText('Connecting to sender...');
            } catch {
              setError('Could not connect to the sender. Make sure both devices are on the same Wi-Fi.');
            }
          }
        }
      };

      await tryPoll();
      pollTimerRef.current = window.setInterval(() => {
        void tryPoll();
      }, 800);
    },
    [attachChannelHandlers],
  );

  // Automatically join when opened via a scanned `?room=XXXXXX` QR link!
  useEffect(() => {
    if (hasAutoRoom && !autoJoinAttemptedRef.current) {
      autoJoinAttemptedRef.current = true;
      void handleJoinQuickRoom(initialRoom);
    }
  }, [hasAutoRoom, initialRoom, handleJoinQuickRoom]);

  // --- MANUAL FALLBACK FLOW ---
  const handleCreateManualOffer = async () => {
    cleanupConnection();
    setJoinUrl('');
    setError(null);
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;
      const channel = pc.createDataChannel('lifehub-drop', { ordered: true });
      attachChannelHandlers(channel);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);
      if (!pc.localDescription?.sdp) throw new Error('Could not generate offer.');
      setOfferCode(encodeSignalPayload('offer', pc.localDescription.sdp));
      setStatusText('Share this manual offer code with the receiver.');
    } catch {
      setError('Could not create manual offer.');
    }
  };

  const handleAcceptManualAnswer = async (raw: string = answerInput) => {
    if (!pcRef.current) return;
    setError(null);
    try {
      const decoded = decodeSignalPayload(raw, 'answer');
      await pcRef.current.setRemoteDescription({ type: 'answer', sdp: decoded.sdp });
      setStatusText('Connecting...');
      setScannerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid answer code.');
    }
  };

  const handleCreateManualAnswer = async (raw: string = offerInput) => {
    cleanupConnection();
    setJoinUrl('');
    setError(null);
    try {
      const decoded = decodeSignalPayload(raw, 'offer');
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;
      pc.ondatachannel = (event) => attachChannelHandlers(event.channel);
      await pc.setRemoteDescription({ type: 'offer', sdp: decoded.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc);
      if (!pc.localDescription?.sdp) throw new Error('Could not create answer.');
      setAnswerCode(encodeSignalPayload('answer', pc.localDescription.sdp));
      setScannerOpen(false);
      setStatusText('Send this answer code back to the sender.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid offer code.');
    }
  };

  const handleFilePick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    setGrabbed(false);
    if (file.size === 0) {
      setError('Cannot send an empty 0-byte file.');
      return;
    }
    if (file.size > DROP_MAX_FILE_BYTES) {
      setError(`File is too large (${formatBytes(file.size)}). Max is ${formatBytes(DROP_MAX_FILE_BYTES)}.`);
      return;
    }
    setSelectedFile(file);
  };

  const handleGrabFile = useCallback(() => {
    const file = selectedFileRef.current;
    const channel = channelRef.current;
    if (!file || !channel || channel.readyState !== 'open') return;
    channel.send(
      JSON.stringify({
        type: 'grab',
        name: sanitizeFileName(file.name),
        size: file.size,
      } satisfies DropControlMessage),
    );
    setGrabbed(true);
    setStatusText(`Grabbed "${sanitizeFileName(file.name)}"! Catch it on the other phone.`);
  }, []);

  const handleCatchDrop = useCallback(() => {
    const channel = channelRef.current;
    if (!channel || channel.readyState !== 'open') return;
    channel.send(JSON.stringify({ type: 'drop' } satisfies DropControlMessage));
    setStatusText('Receiving file...');
  }, []);

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>LifeHub Drop · Wi-Fi QR &amp; Air Grab</h2>
          <p className={styles.subtitle}>
            Any phone on the same Wi-Fi can scan the short QR link with its{' '}
            <strong>normal Camera app</strong> — no app install needed! Files stream directly
            between devices via WebRTC.
          </p>
        </div>
        <StatusBadge tone={connected ? 'success' : 'info'}>{statusText}</StatusBadge>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Drop mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'send'}
          className={`${styles.tabBtn} ${mode === 'send' ? styles.tabBtnActive : ''}`}
          onClick={() => {
            resetAll();
            setMode('send');
          }}
        >
          <Send size={15} aria-hidden="true" />
          Send
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'receive'}
          className={`${styles.tabBtn} ${mode === 'receive' ? styles.tabBtnActive : ''}`}
          onClick={() => {
            resetAll();
            setMode('receive');
          }}
        >
          <Download size={15} aria-hidden="true" />
          Receive
        </button>
      </div>

      {error && (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {error}
        </p>
      )}

      {mode === 'send' ? (
        <section className={styles.card} aria-label="Send file">
          {!connected ? (
            <>
              <span className={styles.stepBadge}>
                <Wifi size={15} aria-hidden="true" />
                Quick Wi-Fi QR (Works with any normal phone camera!)
              </span>
              <p className={styles.hint}>
                Generates a tiny, crisp link QR pointing to your PC&apos;s Wi-Fi address. The other
                person just scans it with their phone camera and connects automatically in ~1 second.
              </p>

              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => void handleStartQuickShare()}
                >
                  <Wifi size={15} aria-hidden="true" />
                  Create Mobile QR Link
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowManual((prev) => !prev)}
                >
                  {showManual ? 'Hide Manual Code' : 'Manual Code (No Relay)'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => resetAll()}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {relayAvailable === false && (
                <p className={styles.hint}>
                  Note: Quick Wi-Fi relay is detected automatically when running{' '}
                  <code>npm run dev</code> on your PC.
                </p>
              )}

              {lanWarning && (
                <p className={`${styles.alert} ${styles.alertError}`}>{lanWarning}</p>
              )}

              {joinUrl && (
                <div className={styles.qrWrap}>
                  <div className={styles.qrBox}>
                    <canvas ref={qrCanvasRef} aria-label="Mobile Wi-Fi join QR code" />
                  </div>
                  <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <strong>Room Code: {roomCode}</strong>
                    <span className={styles.hint}>
                      Point your phone&apos;s <strong>normal Camera app</strong> at this QR code and
                      tap the link that pops up! (Make sure your phone is on the same Wi-Fi.)
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', wordBreak: 'break-all' }}>
                      <LinkIcon size={14} aria-hidden="true" />
                      <span>{joinUrl}</span>
                    </div>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => void handleCopy(joinUrl, 'url')}
                    >
                      {copied === 'url' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                      {copied === 'url' ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>
              )}

              {showManual && (
                <div className={styles.scannerPanel}>
                  <strong>Manual WebRTC Code (Zero Relay)</strong>
                  <div className={styles.buttonRow}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleCreateManualOffer()}
                    >
                      Create Manual Offer
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => setScannerOpen((open) => !open)}
                    >
                      <ScanLine size={15} aria-hidden="true" />
                      {scannerOpen ? 'Hide Scanner' : 'Scan Answer QR'}
                    </button>
                  </div>

                  {offerCode && !joinUrl && (
                    <>
                      {qrTooLarge ? (
                        <p className={styles.hint}>
                          This raw WebRTC code is too large for one QR code — please use{' '}
                          <strong>Copy Offer Code</strong> instead (or use the Quick Wi-Fi QR above!).
                        </p>
                      ) : (
                        <div className={styles.qrBox} style={{ alignSelf: 'flex-start' }}>
                          <canvas ref={qrCanvasRef} aria-label="Manual offer QR code" />
                        </div>
                      )}
                      <textarea readOnly className={styles.textarea} value={offerCode} aria-label="Offer code" />
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => void handleCopy(offerCode, 'offer')}
                      >
                        {copied === 'offer' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                        {copied === 'offer' ? 'Copied' : 'Copy Offer Code'}
                      </button>
                    </>
                  )}

                  {scannerOpen && (
                    <QrScannerPanel
                      title="Scan Receiver Answer QR"
                      onScan={(text) => {
                        setAnswerInput(text);
                        void handleAcceptManualAnswer(text);
                      }}
                      onClose={() => setScannerOpen(false)}
                    />
                  )}

                  <textarea
                    className={styles.textarea}
                    placeholder="Paste receiver answer code..."
                    value={answerInput}
                    onChange={(event) => setAnswerInput(event.target.value)}
                  />
                  <div>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={!answerInput.trim()}
                      onClick={() => void handleAcceptManualAnswer()}
                    >
                      Connect
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected! Send as many files as you like</span>
                <button type="button" className={styles.secondaryBtn} onClick={() => resetAll()}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Disconnect
                </button>
              </div>

              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={15} aria-hidden="true" />
                  {selectedFile
                    ? `${selectedFile.name} (${formatBytes(selectedFile.size)})`
                    : 'Choose Image or Document'}
                </button>

                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={!selectedFile}
                  onClick={handleGrabFile}
                >
                  <Hand size={15} aria-hidden="true" />
                  {grabbed ? 'Grabbed! Waiting for Drop...' : 'Grab File'}
                </button>

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={!selectedFile}
                  onClick={() => selectedFile && void sendFileInChunks(selectedFile)}
                >
                  <Send size={15} aria-hidden="true" />
                  Send Immediately
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                className={styles.hiddenInput}
                aria-label="Choose file to send"
                onChange={handleFilePick}
              />

              {selectedFile && !grabbed && window.isSecureContext && (
                <AirGestureCamera targetGesture="grab" onTrigger={handleGrabFile} />
              )}

              {selectedFile && !grabbed && !window.isSecureContext && (
                <p className={styles.hint}>
                  Tip: Hand-gesture camera requires HTTPS (or the Android APK). Over local Wi-Fi
                  HTTP, use <strong>Grab File</strong> or <strong>Send Immediately</strong> above!
                </p>
              )}

              {grabbed && (
                <div className={styles.grabBanner} role="status">
                  <strong>Grabbed &ldquo;{selectedFile?.name}&rdquo;!</strong>
                  <p className={styles.hint}>
                    Tap <strong>Catch &amp; Drop Now</strong> (or open your hand) on the receiving
                    phone to send it across.
                  </p>
                </div>
              )}

              {progress > 0 && (
                <div className={styles.progressTrack} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className={styles.progressFill} style={{ width: `${progress}%` }} />
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <section className={styles.card} aria-label="Receive file">
          {!connected ? (
            <>
              <span className={styles.stepBadge}>
                <Wifi size={15} aria-hidden="true" />
                Join by Room Code (or just scan the sender&apos;s QR!)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="text"
                  maxLength={12}
                  placeholder="Enter 6-letter room code"
                  value={roomCode}
                  onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
                  style={{
                    padding: '0.6rem 0.85rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border-strong)',
                    backgroundColor: 'var(--color-bg)',
                    fontFamily: 'var(--font-mono)',
                    letterSpacing: '0.1em',
                  }}
                />
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => void handleJoinQuickRoom(roomCode)}
                >
                  Join &amp; Receive
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowManual((prev) => !prev)}
                >
                  {showManual ? 'Hide Manual Code' : 'Manual Code'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => resetAll()}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {showManual && (
                <div className={styles.scannerPanel}>
                  <strong>Manual WebRTC Code</strong>
                  <textarea
                    className={styles.textarea}
                    placeholder="Paste sender offer code..."
                    value={offerInput}
                    onChange={(event) => setOfferInput(event.target.value)}
                  />
                  <div>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={!offerInput.trim()}
                      onClick={() => void handleCreateManualAnswer()}
                    >
                      Generate Answer Code
                    </button>
                  </div>
                  {answerCode && !joinUrl && (
                    <>
                      <textarea readOnly className={styles.textarea} value={answerCode} aria-label="Answer code" />
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => void handleCopy(answerCode, 'answer')}
                      >
                        {copied === 'answer' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                        {copied === 'answer' ? 'Copied' : 'Copy Answer Code'}
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected! Ready to receive files</span>
                <button type="button" className={styles.secondaryBtn} onClick={() => resetAll()}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Disconnect
                </button>
              </div>

              {incomingGrab && (
                <div className={styles.grabBanner} role="status">
                  <strong>
                    Incoming grab: &ldquo;{incomingGrab.name}&rdquo; ({formatBytes(incomingGrab.size)})
                  </strong>
                  <p className={styles.hint}>
                    Tap below (or open your hand if on HTTPS/APK) to catch &amp; receive it!
                  </p>
                  <div>
                    <button type="button" className={styles.primaryBtn} onClick={handleCatchDrop}>
                      <Hand size={15} aria-hidden="true" />
                      Catch &amp; Drop Now
                    </button>
                  </div>
                </div>
              )}

              {window.isSecureContext && (
                <AirGestureCamera
                  targetGesture="drop"
                  onTrigger={() => {
                    if (incomingGrab) handleCatchDrop();
                  }}
                />
              )}

              {progress > 0 && (
                <div className={styles.progressTrack} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className={styles.progressFill} style={{ width: `${progress}%` }} />
                </div>
              )}

              {receivedFiles.length > 0 && (
                <div className={styles.receivedList}>
                  <strong>Received this session ({receivedFiles.length})</strong>
                  {receivedFiles.map((item) => (
                    <div key={item.id} className={styles.receivedItem}>
                      <span>
                        <strong>{item.name}</strong> ({formatBytes(item.size)})
                      </span>
                      <a href={item.url} download={item.name} className={styles.primaryBtn}>
                        <Download size={15} aria-hidden="true" />
                        Save File
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default DropPage;
