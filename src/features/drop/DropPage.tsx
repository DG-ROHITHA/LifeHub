import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import Peer, { type DataConnection } from 'peerjs';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Hand,
  Link as LinkIcon,
  RotateCcw,
  Send,
  Share2,
  Upload,
  Wifi,
} from 'lucide-react';
import { formatBytes, sanitizeFileName } from '../../core/validation/fileValidation';
import { createId } from '../../core/utils/id';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  DROP_CHUNK_SIZE,
  DROP_MAX_FILE_BYTES,
  validateIncomingMeta,
  type DropControlMessage,
  type DropFileMeta,
} from './dropProtocol';
import { AirGestureCamera } from './AirGestureCamera';
import { MotionGestureTrigger } from './MotionGestureTrigger';
import styles from './DropPage.module.css';

type DropMode = 'send' | 'receive';

interface ReceivedItem {
  id: string;
  name: string;
  size: number;
  url: string;
}

const PEER_PREFIX = 'lifehub-pin-';
const PUBLIC_URL_KEY = 'lifehub.drop.publicUrl';

function readStoredPublicUrl(): string {
  try {
    const saved = window.localStorage.getItem(PUBLIC_URL_KEY);
    if (saved) return saved;
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && window.location.hostname !== 'localhost') {
    return window.location.origin;
  }
  return '';
}

function generatePin4(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function DropPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPin = (searchParams.get('pin') ?? '').replace(/\D/g, '').slice(0, 4);
  const hasAutoPin = initialPin.length === 4;

  const [mode, setMode] = useState<DropMode>(hasAutoPin ? 'receive' : 'send');
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string>(
    hasAutoPin ? `Joining PIN ${initialPin}...` : 'Ready to pair',
  );
  const [progress, setProgress] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [publicBaseUrl, setPublicBaseUrl] = useState<string>(readStoredPublicUrl);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const autoJoinedRef = useRef(false);

  // PeerJS refs
  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pairing & Transfer state
  const [pinCode, setPinCode] = useState('');
  const [targetPin, setTargetPin] = useState(hasAutoPin ? initialPin : '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [grabbed, setGrabbed] = useState(false);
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

  const destroyPeer = useCallback(() => {
    connRef.current?.close();
    connRef.current = null;
    peerRef.current?.destroy();
    peerRef.current = null;
    setConnected(false);
    setConnecting(false);
  }, []);

  useEffect(() => {
    const urls = receivedUrlsRef.current;
    return () => {
      connRef.current?.close();
      peerRef.current?.destroy();
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const sendFileInChunks = useCallback(async (file: File) => {
    const conn = connRef.current;
    if (!conn || !conn.open) {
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
    conn.send(JSON.stringify(meta));
    setStatusText(`Sending "${meta.name}"...`);

    let offset = 0;
    while (offset < file.size) {
      const dc = (conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
      if (dc && dc.bufferedAmount > DROP_CHUNK_SIZE * 16) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      const slice = file.slice(offset, offset + DROP_CHUNK_SIZE);
      const buffer = await slice.arrayBuffer();
      conn.send(buffer);
      offset += buffer.byteLength;
      setProgress(Math.min(100, Math.round((offset / file.size) * 100)));
    }

    conn.send(JSON.stringify({ type: 'done' } satisfies DropControlMessage));
    setGrabbed(false);
    setStatusText(`Sent "${meta.name}" — ready for another!`);
  }, []);

  const attachConnection = useCallback(
    (conn: DataConnection) => {
      connRef.current = conn;

      conn.on('open', () => {
        setConnected(true);
        setConnecting(false);
        setStatusText('Connected! Ready for Air Grab & Drop.');
      });

      conn.on('close', () => {
        setConnected(false);
        setConnecting(false);
        setStatusText('Disconnected. Tap Reset to pair again.');
      });

      conn.on('error', () => {
        setError('Peer connection interrupted. Try pairing again.');
        setConnecting(false);
      });

      conn.on('data', (raw: unknown) => {
        if (typeof raw === 'string') {
          try {
            const parsed = JSON.parse(raw) as DropControlMessage;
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
                { id: createId(), name: meta.name, size: meta.size, url },
                ...prev,
              ]);
              setProgress(100);
              setStatusText(`Received "${meta.name}"!`);
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Invalid message received.');
          }
          return;
        }

        let buffer: ArrayBuffer | null = null;
        if (raw instanceof ArrayBuffer) {
          buffer = raw;
        } else if (ArrayBuffer.isView(raw)) {
          buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
        }

        if (buffer && incomingMetaRef.current) {
          incomingChunksRef.current.push(buffer);
          incomingBytesRef.current += buffer.byteLength;
          const pct = Math.min(
            100,
            Math.round((incomingBytesRef.current / incomingMetaRef.current.size) * 100),
          );
          setProgress(pct);
        }
      });
    },
    [sendFileInChunks],
  );

  const cleanBase = publicBaseUrl.trim().replace(/\/+$/, '');
  const shareableUrl =
    pinCode && /^https?:\/\//i.test(cleanBase) ? `${cleanBase}/drop?pin=${pinCode}` : '';

  useEffect(() => {
    if (!shareableUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareableUrl, {
      width: 240,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [shareableUrl]);

  const resetAll = (clearQuery = true) => {
    destroyPeer();
    setError(null);
    setProgress(0);
    setGrabbed(false);
    setIncomingGrab(null);
    setPinCode('');
    setQrDataUrl('');
    setTargetPin('');
    setSelectedFile(null);
    setStatusText('Ready to pair');
    incomingMetaRef.current = null;
    incomingChunksRef.current = [];
    incomingBytesRef.current = 0;
    if (clearQuery && searchParams.has('pin')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleStartSender = () => {
    destroyPeer();
    setError(null);
    setConnecting(true);
    const nextPin = generatePin4();
    setStatusText('Opening pairing room...');

    const peer = new Peer(`${PEER_PREFIX}${nextPin}`, {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    peerRef.current = peer;

    peer.on('open', () => {
      setPinCode(nextPin);
      setConnecting(false);
      setStatusText(`PIN ${nextPin} ready — waiting for receiver`);
    });

    peer.on('connection', (conn) => {
      attachConnection(conn);
    });

    peer.on('error', (err) => {
      setConnecting(false);
      setError(`Could not open pairing room (${err.type}). Check your internet connection.`);
      setStatusText('Ready to pair');
    });
  };

  const handleConnectReceiver = useCallback(
    (rawPin: string = targetPin) => {
      const cleanPin = rawPin.replace(/\D/g, '').slice(0, 4);
      if (cleanPin.length !== 4) {
        setError('Enter the 4-digit PIN shown on the sending phone.');
        return;
      }

      destroyPeer();
      setError(null);
      setConnecting(true);
      setTargetPin(cleanPin);
      setStatusText(`Connecting to PIN ${cleanPin}...`);

      const peer = new Peer({
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
      peerRef.current = peer;

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${cleanPin}`, { reliable: true });
        attachConnection(conn);
      });

      peer.on('error', (err) => {
        setConnecting(false);
        setError(`Could not connect (${err.type}). Check the 4-digit PIN and try again.`);
        setStatusText('Ready to pair');
      });
    },
    [attachConnection, destroyPeer, targetPin],
  );

  useEffect(() => {
    if (hasAutoPin && !autoJoinedRef.current) {
      autoJoinedRef.current = true;
      handleConnectReceiver(initialPin);
    }
  }, [hasAutoPin, initialPin, handleConnectReceiver]);

  const handleSavePublicUrl = (value: string) => {
    setPublicBaseUrl(value);
    try {
      window.localStorage.setItem(PUBLIC_URL_KEY, value.trim());
    } catch {
      // Ignore storage errors
    }
  };

  const handleShareLink = async () => {
    if (!shareableUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'LifeHub Drop',
          text: 'Tap to receive my file directly:',
          url: shareableUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareableUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not share link.');
    }
  };

  const handleCopyPin = async () => {
    if (!pinCode) return;
    try {
      await navigator.clipboard.writeText(pinCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard blocked—read the 4-digit PIN directly.');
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
    const conn = connRef.current;
    if (!file || !conn || !conn.open) return;
    conn.send(
      JSON.stringify({
        type: 'grab',
        name: sanitizeFileName(file.name),
        size: file.size,
      } satisfies DropControlMessage),
    );
    setGrabbed(true);
    setStatusText(`Grabbed "${sanitizeFileName(file.name)}"! Flick or open palm on the other phone.`);
  }, []);

  const handleCatchDrop = useCallback(() => {
    const conn = connRef.current;
    if (!conn || !conn.open) return;
    conn.send(JSON.stringify({ type: 'drop' } satisfies DropControlMessage));
    setStatusText('Catching file...');
  }, []);

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>LifeHub Drop</h2>
          <p className={styles.subtitle}>
            Pair two phones in 2 seconds with a <strong>4-digit PIN</strong> (no QR scanner needed!),
            then use <strong>Wrist Flick</strong> or <strong>Camera Hand Gestures</strong> to Grab &amp;
            Drop files directly phone-to-phone.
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
                Step 1 · Generate a 4-Digit Pairing PIN
              </span>
              <p className={styles.hint}>
                Files transfer directly between devices — nothing is ever stored on any server.
              </p>

              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={connecting}
                  onClick={handleStartSender}
                >
                  <Wifi size={15} aria-hidden="true" />
                  {connecting ? 'Preparing...' : 'Start Sharing'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => resetAll()}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {pinCode && (
                <div
                  style={{
                    padding: 'var(--space-5)',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--color-bg)',
                    border: '1px solid var(--color-border-strong)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.65rem',
                    textAlign: 'center',
                  }}
                >
                  <span className={styles.hint}>
                    On the receiving phone, open <strong>LifeHub → Drop → Receive</strong> and enter:
                  </span>
                  <div
                    style={{
                      fontSize: '2.75rem',
                      fontWeight: 800,
                      fontFamily: 'var(--font-mono)',
                      letterSpacing: '0.28em',
                      color: 'var(--color-brand)',
                    }}
                  >
                    {pinCode}
                  </div>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => void handleCopyPin()}
                  >
                    {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    {copied ? 'Copied PIN' : 'Copy PIN'}
                  </button>

                  {shareableUrl && qrDataUrl ? (
                    <div
                      style={{
                        marginTop: '0.5rem',
                        paddingTop: '0.75rem',
                        borderTop: '1px dashed var(--color-border-strong)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.5rem',
                      }}
                    >
                      <span className={styles.hint}>
                        <strong>Friend has no app?</strong> Scan with their normal Camera / Google Lens:
                      </span>
                      <div className={styles.qrBox}>
                        <img
                          src={qrDataUrl}
                          alt="Scan with phone camera to receive"
                          style={{ width: '210px', height: '210px', display: 'block' }}
                        />
                      </div>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        onClick={() => void handleShareLink()}
                      >
                        <Share2 size={15} aria-hidden="true" />
                        Share Receive Link
                      </button>
                    </div>
                  ) : (
                    <div
                      style={{
                        marginTop: '0.5rem',
                        paddingTop: '0.75rem',
                        borderTop: '1px dashed var(--color-border-strong)',
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.35rem',
                        textAlign: 'left',
                      }}
                    >
                      <span className={styles.hint} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <LinkIcon size={13} aria-hidden="true" />
                        Optional: Paste your hosted LifeHub HTTPS URL once to generate a normal-camera QR link:
                      </span>
                      <input
                        type="url"
                        placeholder="https://your-lifehub.pages.dev"
                        value={publicBaseUrl}
                        onChange={(e) => handleSavePublicUrl(e.target.value)}
                        style={{
                          padding: '0.5rem 0.7rem',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--color-border)',
                          backgroundColor: 'var(--color-surface)',
                          fontSize: '0.84rem',
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected! Pick any file to Grab &amp; Drop</span>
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
                  {grabbed ? 'Grabbed! Waiting for Drop...' : 'Air Grab'}
                </button>

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={!selectedFile}
                  onClick={() => selectedFile && void sendFileInChunks(selectedFile)}
                >
                  <Send size={15} aria-hidden="true" />
                  Send Now
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                className={styles.hiddenInput}
                aria-label="Choose file to send"
                onChange={handleFilePick}
              />

              {selectedFile && !grabbed && (
                <>
                  <MotionGestureTrigger mode="grab" onTrigger={handleGrabFile} />
                  {window.isSecureContext && (
                    <AirGestureCamera targetGesture="grab" onTrigger={handleGrabFile} />
                  )}
                </>
              )}

              {grabbed && (
                <div className={styles.grabBanner} role="status">
                  <strong>Grabbed &ldquo;{selectedFile?.name}&rdquo;!</strong>
                  <p className={styles.hint}>
                    Flick or open your palm on the receiving phone (or tap Catch &amp; Drop Now) to send!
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
                Enter the 4-Digit PIN from the Sending Phone
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="4-digit PIN"
                  value={targetPin}
                  onChange={(e) => setTargetPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  style={{
                    padding: '0.7rem 0.9rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border-strong)',
                    backgroundColor: 'var(--color-bg)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '1.35rem',
                    fontWeight: 700,
                    letterSpacing: '0.24em',
                    width: '150px',
                    textAlign: 'center',
                  }}
                />
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={connecting || targetPin.length !== 4}
                  onClick={() => handleConnectReceiver(targetPin)}
                >
                  {connecting ? 'Connecting...' : 'Connect'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => resetAll()}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected! Ready to receive</span>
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
                    Flick your phone, open your palm, or tap below to catch &amp; save it!
                  </p>
                  <div>
                    <button type="button" className={styles.primaryBtn} onClick={handleCatchDrop}>
                      <Hand size={15} aria-hidden="true" />
                      Catch &amp; Drop Now
                    </button>
                  </div>
                </div>
              )}

              <MotionGestureTrigger
                mode="drop"
                onTrigger={() => {
                  if (incomingGrab) handleCatchDrop();
                }}
              />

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
