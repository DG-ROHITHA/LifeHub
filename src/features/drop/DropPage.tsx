import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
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
  const [mode, setMode] = useState<DropMode>('send');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string>('Pair once to start');
  const [progress, setProgress] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  // WebRTC refs
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const cleanupConnection = () => {
    channelRef.current?.close();
    channelRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    setConnected(false);
  };

  useEffect(() => {
    const urls = receivedUrlsRef.current;
    return () => {
      cleanupConnection();
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const activeQrCode = mode === 'send' ? offerCode : answerCode;

  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !activeQrCode) return;
    QRCode.toCanvas(canvas, activeQrCode, { width: 200, margin: 2 }).catch(() => {
      // If SDP is too large for a single QR code, copy-paste always works as fallback
    });
  }, [activeQrCode]);

  const sendFileInChunks = useCallback(async (file: File) => {
    const channel = channelRef.current;
    if (!channel || channel.readyState !== 'open') {
      setError('Devices are not connected yet. Pair them first.');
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
        setConnected(true);
        setScannerOpen(false);
        setStatusText('Connected! Ready for Air Grab & Drop.');
      };

      channel.onclose = () => {
        setConnected(false);
        setStatusText('Disconnected. Pair again to transfer.');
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
              setStatusText(`"${sanitizeFileName(parsed.name)}" is grabbed! Open your hand to catch.`);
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
              setStatusText(`Caught "${meta.name}"! Ready for another.`);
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

  const resetAll = () => {
    cleanupConnection();
    setError(null);
    setProgress(0);
    setGrabbed(false);
    setIncomingGrab(null);
    setScannerOpen(false);
    setStatusText('Pair once to start');
    setOfferCode('');
    setAnswerInput('');
    setOfferInput('');
    setAnswerCode('');
    setSelectedFile(null);
    incomingMetaRef.current = null;
    incomingChunksRef.current = [];
    incomingBytesRef.current = 0;
  };

  const handleCopyCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard blocked—select and copy the code manually.');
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

  const handleCreateOffer = async () => {
    if (typeof RTCPeerConnection === 'undefined') {
      setError('WebRTC is not supported in this browser.');
      return;
    }

    cleanupConnection();
    setError(null);
    setProgress(0);
    setStatusText('Creating pairing code...');

    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;

      const channel = pc.createDataChannel('lifehub-drop', { ordered: true });
      attachChannelHandlers(channel);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);

      if (!pc.localDescription?.sdp) {
        throw new Error('Could not generate local offer.');
      }
      setOfferCode(encodeSignalPayload('offer', pc.localDescription.sdp));
      setStatusText('Waiting for receiver to scan & reply...');
    } catch {
      setError('Could not start peer-to-peer session.');
      setStatusText('Pair once to start');
    }
  };

  const handleAcceptAnswer = async (rawAnswer: string = answerInput) => {
    const pc = pcRef.current;
    if (!pc) return;
    setError(null);
    try {
      const decoded = decodeSignalPayload(rawAnswer, 'answer');
      await pc.setRemoteDescription({ type: 'answer', sdp: decoded.sdp });
      setStatusText('Connecting...');
      setScannerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid answer code.');
    }
  };

  const handleCreateAnswer = async (rawOffer: string = offerInput) => {
    if (typeof RTCPeerConnection === 'undefined') {
      setError('WebRTC is not supported in this browser.');
      return;
    }

    cleanupConnection();
    setError(null);
    setProgress(0);

    try {
      const decoded = decodeSignalPayload(rawOffer, 'offer');
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;

      pc.ondatachannel = (event) => {
        attachChannelHandlers(event.channel);
      };

      await pc.setRemoteDescription({ type: 'offer', sdp: decoded.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc);

      if (!pc.localDescription?.sdp) {
        throw new Error('Could not generate answer.');
      }
      setAnswerCode(encodeSignalPayload('answer', pc.localDescription.sdp));
      setScannerOpen(false);
      setStatusText('Show this Answer QR back to the sender.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process offer code.');
    }
  };

  const handleGrabFile = useCallback(() => {
    const file = selectedFileRef.current;
    const channel = channelRef.current;
    if (!file || !channel || channel.readyState !== 'open') return;

    const msg: DropControlMessage = {
      type: 'grab',
      name: sanitizeFileName(file.name),
      size: file.size,
    };
    channel.send(JSON.stringify(msg));
    setGrabbed(true);
    setStatusText(`Grabbed "${msg.name}"! Open your hand on the other phone to drop.`);
  }, []);

  const handleCatchDrop = useCallback(() => {
    const channel = channelRef.current;
    if (!channel || channel.readyState !== 'open') return;
    channel.send(JSON.stringify({ type: 'drop' } satisfies DropControlMessage));
    setStatusText('Catching file...');
  }, []);

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>LifeHub Drop · Air Grab</h2>
          <p className={styles.subtitle}>
            Pair two devices once over local Wi-Fi (no server, no cloud), then{' '}
            <strong>close your fist to Grab</strong> on one phone and{' '}
            <strong>open your palm to Drop</strong> on the other! Send as many files as you like
            while connected.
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
          Send (Grab)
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
          Receive (Drop)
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
              <span className={styles.stepBadge}>Step 1 · Pair once with the receiving device</span>
              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => void handleCreateOffer()}
                >
                  Create Pairing QR
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {offerCode && (
                <>
                  <div className={styles.qrWrap}>
                    <div className={styles.qrBox}>
                      <canvas ref={qrCanvasRef} aria-label="Offer QR code" />
                    </div>
                    <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <span className={styles.hint}>
                        Have the receiver open LifeHub Drop → <strong>Receive</strong> and scan this
                        code (or copy-paste it):
                      </span>
                      <textarea readOnly className={styles.textarea} value={offerCode} aria-label="Offer code" />
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => void handleCopyCode(offerCode)}
                      >
                        {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                        {copied ? 'Copied' : 'Copy Offer Code'}
                      </button>
                    </div>
                  </div>

                  <span className={styles.stepBadge}>Step 2 · Scan or paste the Receiver&apos;s Answer</span>
                  <div className={styles.buttonRow}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => setScannerOpen((open) => !open)}
                    >
                      <ScanLine size={15} aria-hidden="true" />
                      {scannerOpen ? 'Hide Scanner' : 'Scan Answer QR'}
                    </button>
                  </div>

                  {scannerOpen && (
                    <QrScannerPanel
                      title="Scan Receiver Answer QR"
                      onScan={(text) => {
                        setAnswerInput(text);
                        void handleAcceptAnswer(text);
                      }}
                      onClose={() => setScannerOpen(false)}
                    />
                  )}

                  <textarea
                    className={styles.textarea}
                    placeholder="Or paste the answer code here..."
                    value={answerInput}
                    onChange={(event) => setAnswerInput(event.target.value)}
                  />
                  <div>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={!answerInput.trim()}
                      onClick={() => void handleAcceptAnswer()}
                    >
                      Connect Devices
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected · Pick any file &amp; Air Grab!</span>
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
                  {grabbed ? 'Grabbed! Waiting for Drop...' : 'Grab File (Manual)'}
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

              {selectedFile && !grabbed && (
                <AirGestureCamera
                  targetGesture="grab"
                  onTrigger={() => handleGrabFile()}
                />
              )}

              {grabbed && (
                <div className={styles.grabBanner} role="status">
                  <strong>Grabbed &ldquo;{selectedFile?.name}&rdquo;!</strong>
                  <p className={styles.hint}>
                    Now open your palm on the receiving phone (or tap Catch &amp; Save there) to
                    drop the file across.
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
              <span className={styles.stepBadge}>Step 1 · Scan or paste the Sender&apos;s Offer</span>
              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => setScannerOpen((open) => !open)}
                >
                  <ScanLine size={15} aria-hidden="true" />
                  {scannerOpen ? 'Hide Scanner' : 'Scan Offer QR'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Reset
                </button>
              </div>

              {scannerOpen && (
                <QrScannerPanel
                  title="Scan Sender Offer QR"
                  onScan={(text) => {
                    setOfferInput(text);
                    void handleCreateAnswer(text);
                  }}
                  onClose={() => setScannerOpen(false)}
                />
              )}

              <textarea
                className={styles.textarea}
                placeholder="Or paste the offer code from the sending device..."
                value={offerInput}
                onChange={(event) => setOfferInput(event.target.value)}
              />
              <div>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={!offerInput.trim()}
                  onClick={() => void handleCreateAnswer()}
                >
                  Generate Answer QR
                </button>
              </div>

              {answerCode && (
                <>
                  <span className={styles.stepBadge}>Step 2 · Show this Answer QR back to the Sender</span>
                  <div className={styles.qrWrap}>
                    <div className={styles.qrBox}>
                      <canvas ref={qrCanvasRef} aria-label="Answer QR code" />
                    </div>
                    <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <textarea readOnly className={styles.textarea} value={answerCode} aria-label="Answer code" />
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => void handleCopyCode(answerCode)}
                      >
                        {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                        {copied ? 'Copied' : 'Copy Answer Code'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className={styles.scannerHeader}>
                <span className={styles.stepBadge}>Connected · Ready to catch files!</span>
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
                    Open your hand in front of the camera (or tap the button below) to catch &amp;
                    receive it!
                  </p>
                  <div>
                    <button type="button" className={styles.primaryBtn} onClick={handleCatchDrop}>
                      <Hand size={15} aria-hidden="true" />
                      Catch &amp; Drop Now
                    </button>
                  </div>
                </div>
              )}

              <AirGestureCamera
                targetGesture="drop"
                onTrigger={() => {
                  if (incomingGrab) {
                    handleCatchDrop();
                  }
                }}
              />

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
