import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Hand,
  RotateCcw,
  ScanLine,
  Send,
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

const PEER_PREFIX = 'lifehub-drop-';

function generatePinCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return String(num);
}

function parseScannedPin(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/(\d{6})/);
  return match ? match[1] : trimmed.replace(/\D/g, '').slice(0, 6);
}

export function DropPage() {
  const [mode, setMode] = useState<DropMode>('send');
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string>('Ready to pair');
  const [progress, setProgress] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  // PeerJS refs
  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pairing & Transfer state
  const [pinCode, setPinCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [targetPin, setTargetPin] = useState('');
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

  // Draw crisp, high-contrast PNG QR image for the 6-digit PIN
  useEffect(() => {
    if (!pinCode) {
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(pinCode, {
      width: 260,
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
  }, [pinCode]);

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
        setScannerOpen(false);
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

  const resetAll = () => {
    destroyPeer();
    setError(null);
    setProgress(0);
    setGrabbed(false);
    setIncomingGrab(null);
    setScannerOpen(false);
    setPinCode('');
    setQrDataUrl('');
    setTargetPin('');
    setSelectedFile(null);
    setStatusText('Ready to pair');
    incomingMetaRef.current = null;
    incomingChunksRef.current = [];
    incomingBytesRef.current = 0;
  };

  const handleStartSender = () => {
    destroyPeer();
    setError(null);
    setConnecting(true);
    const nextPin = generatePinCode();
    setStatusText('Creating pairing QR...');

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
      setStatusText(`Waiting for receiver (PIN ${nextPin})...`);
    });

    peer.on('connection', (conn) => {
      attachConnection(conn);
    });

    peer.on('error', (err) => {
      setConnecting(false);
      setError(`Could not open pairing session (${err.type}). Check your internet connection.`);
      setStatusText('Ready to pair');
    });
  };

  const handleConnectReceiver = (rawPin: string = targetPin) => {
    const cleanPin = parseScannedPin(rawPin);
    if (cleanPin.length !== 6) {
      setError('Enter or scan a valid 6-digit pairing code.');
      return;
    }

    destroyPeer();
    setError(null);
    setConnecting(true);
    setTargetPin(cleanPin);
    setStatusText(`Connecting to ${cleanPin}...`);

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
      setError(`Could not connect (${err.type}). Check the 6-digit code and try again.`);
      setStatusText('Ready to pair');
    });
  };

  const handleCopyPin = async () => {
    if (!pinCode) return;
    try {
      await navigator.clipboard.writeText(pinCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard blocked—read the 6-digit PIN directly.');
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
    setStatusText(`Grabbed "${sanitizeFileName(file.name)}"! Catch it on the other phone.`);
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
            Pair two phones with a tiny 6-digit code or QR scan (works right from the Android APK
            with zero PC setup!), then <strong>Air Grab &amp; Drop</strong> files directly peer-to-peer.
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
                Step 1 · Create a 6-Digit Pairing Code &amp; QR
              </span>
              <p className={styles.hint}>
                Generates a tiny, instant-scan QR code and 6-digit PIN. Your files transfer directly
                phone-to-phone — nothing is ever uploaded to a cloud drive.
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
                <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {pinCode && (
                <div className={styles.qrWrap}>
                  <div className={styles.qrBox}>
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt={`Pairing QR for ${pinCode}`}
                        style={{
                          width: '220px',
                          height: '220px',
                          display: 'block',
                          imageRendering: 'pixelated',
                        }}
                      />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: '200px', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <span className={styles.hint}>
                      On the other phone, open <strong>LifeHub → Drop → Receive</strong> and tap{' '}
                      <strong>Scan QR</strong> (or type this 6-digit PIN):
                    </span>
                    <div
                      style={{
                        fontSize: '2rem',
                        fontWeight: 700,
                        fontFamily: 'var(--font-mono)',
                        letterSpacing: '0.18em',
                      }}
                    >
                      {pinCode}
                    </div>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => void handleCopyPin()}
                    >
                      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                      {copied ? 'Copied PIN' : 'Copy PIN'}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected! Pick any file to send</span>
                <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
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

              {selectedFile && !grabbed && window.isSecureContext && (
                <AirGestureCamera targetGesture="grab" onTrigger={handleGrabFile} />
              )}

              {grabbed && (
                <div className={styles.grabBanner} role="status">
                  <strong>Grabbed &ldquo;{selectedFile?.name}&rdquo;!</strong>
                  <p className={styles.hint}>
                    Open your palm on the receiving phone (or tap Catch &amp; Drop Now) to send!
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
                Scan Sender&apos;s QR or Enter 6-Digit PIN
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit PIN"
                  value={targetPin}
                  onChange={(e) => setTargetPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  style={{
                    padding: '0.62rem 0.9rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border-strong)',
                    backgroundColor: 'var(--color-bg)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '1.1rem',
                    letterSpacing: '0.16em',
                    width: '150px',
                  }}
                />
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={connecting || targetPin.length !== 6}
                  onClick={() => handleConnectReceiver(targetPin)}
                >
                  {connecting ? 'Connecting...' : 'Connect'}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setScannerOpen((open) => !open)}
                >
                  <ScanLine size={15} aria-hidden="true" />
                  {scannerOpen ? 'Hide Scanner' : 'Scan QR'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {scannerOpen && (
                <QrScannerPanel
                  title="Scan Sender's 6-Digit QR"
                  onScan={(text) => {
                    const pin = parseScannedPin(text);
                    setTargetPin(pin);
                    handleConnectReceiver(pin);
                  }}
                  onClose={() => setScannerOpen(false)}
                />
              )}
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected! Ready to receive</span>
                <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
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
                    Open your palm in front of the camera (or tap below) to catch &amp; save it!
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
