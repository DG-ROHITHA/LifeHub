import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, RotateCcw, Send, Upload } from 'lucide-react';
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
import styles from './DropPage.module.css';

type DropMode = 'send' | 'receive';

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
  const [error, setError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string>('Ready on local Wi-Fi');
  const [progress, setProgress] = useState<number>(0);
  const [copied, setCopied] = useState(false);

  // WebRTC refs
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sender state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [offerCode, setOfferCode] = useState('');
  const [answerInput, setAnswerInput] = useState('');

  // Receiver state
  const [offerInput, setOfferInput] = useState('');
  const [answerCode, setAnswerCode] = useState('');
  const [receivedFile, setReceivedFile] = useState<{
    name: string;
    size: number;
    url: string;
  } | null>(null);

  const incomingMetaRef = useRef<DropFileMeta | null>(null);
  const incomingChunksRef = useRef<ArrayBuffer[]>([]);
  const incomingBytesRef = useRef<number>(0);

  const cleanupConnection = () => {
    channelRef.current?.close();
    channelRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupConnection();
      if (receivedFile?.url) {
        URL.revokeObjectURL(receivedFile.url);
      }
    };
  }, [receivedFile]);

  const activeQrCode = mode === 'send' ? offerCode : answerCode;

  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !activeQrCode) return;
    QRCode.toCanvas(canvas, activeQrCode, { width: 200, margin: 2 }).catch(() => {
      // Ignore QR draw errors if payload is large; copy-paste still works
    });
  }, [activeQrCode]);

  const resetAll = () => {
    cleanupConnection();
    setError(null);
    setProgress(0);
    setStatusText('Ready on local Wi-Fi');
    setOfferCode('');
    setAnswerInput('');
    setOfferInput('');
    setAnswerCode('');
    setSelectedFile(null);
    incomingMetaRef.current = null;
    incomingChunksRef.current = [];
    incomingBytesRef.current = 0;
    if (receivedFile?.url) {
      URL.revokeObjectURL(receivedFile.url);
    }
    setReceivedFile(null);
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

  const sendFileInChunks = async (channel: RTCDataChannel, file: File) => {
    const meta: DropFileMeta = {
      type: 'meta',
      name: sanitizeFileName(file.name),
      size: file.size,
      mime: file.type || 'application/octet-stream',
    };
    channel.send(JSON.stringify(meta));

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
    setStatusText(`Sent "${meta.name}" (${formatBytes(meta.size)})`);
  };

  const handleCreateOffer = async () => {
    if (!selectedFile) return;
    if (typeof RTCPeerConnection === 'undefined') {
      setError('WebRTC is not supported in this browser.');
      return;
    }

    cleanupConnection();
    setError(null);
    setProgress(0);
    setStatusText('Creating local pairing code...');

    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;

      const channel = pc.createDataChannel('lifehub-drop', { ordered: true });
      channel.binaryType = 'arraybuffer';
      channelRef.current = channel;

      channel.onopen = () => {
        setStatusText('Connected! Sending file...');
        void sendFileInChunks(channel, selectedFile);
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);

      if (!pc.localDescription?.sdp) {
        throw new Error('Could not generate local offer.');
      }
      setOfferCode(encodeSignalPayload('offer', pc.localDescription.sdp));
      setStatusText('Waiting for receiver answer code...');
    } catch {
      setError('Could not start peer-to-peer session.');
      setStatusText('Ready on local Wi-Fi');
    }
  };

  const handleAcceptAnswer = async () => {
    const pc = pcRef.current;
    if (!pc) return;
    setError(null);
    try {
      const decoded = decodeSignalPayload(answerInput, 'answer');
      await pc.setRemoteDescription({ type: 'answer', sdp: decoded.sdp });
      setStatusText('Connecting...');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid answer code.');
    }
  };

  const handleCreateAnswer = async () => {
    if (typeof RTCPeerConnection === 'undefined') {
      setError('WebRTC is not supported in this browser.');
      return;
    }

    cleanupConnection();
    setError(null);
    setProgress(0);
    incomingMetaRef.current = null;
    incomingChunksRef.current = [];
    incomingBytesRef.current = 0;

    try {
      const decoded = decodeSignalPayload(offerInput, 'offer');
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;

      pc.ondatachannel = (event) => {
        const channel = event.channel;
        channel.binaryType = 'arraybuffer';
        channelRef.current = channel;

        channel.onmessage = (msgEvent) => {
          if (typeof msgEvent.data === 'string') {
            try {
              const parsed = JSON.parse(msgEvent.data) as DropControlMessage;
              if (parsed.type === 'meta') {
                const meta = validateIncomingMeta(parsed);
                incomingMetaRef.current = meta;
                incomingChunksRef.current = [];
                incomingBytesRef.current = 0;
                setStatusText(`Receiving "${meta.name}"...`);
              } else if (parsed.type === 'done' && incomingMetaRef.current) {
                const meta = incomingMetaRef.current;
                const blob = new Blob(incomingChunksRef.current, { type: meta.mime });
                const url = URL.createObjectURL(blob);
                setReceivedFile({ name: meta.name, size: meta.size, url });
                setProgress(100);
                setStatusText(`Received "${meta.name}"!`);
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Invalid transfer control message.');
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
      };

      await pc.setRemoteDescription({ type: 'offer', sdp: decoded.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc);

      if (!pc.localDescription?.sdp) {
        throw new Error('Could not generate answer.');
      }
      setAnswerCode(encodeSignalPayload('answer', pc.localDescription.sdp));
      setStatusText('Send this answer code back to the sender.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process offer code.');
    }
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>LifeHub Drop</h2>
          <p className={styles.subtitle}>
            Send files directly between two devices on the same Wi-Fi or hotspot using WebRTC—zero
            servers, zero cloud uploads, and 16 KB chunked streaming.
          </p>
        </div>
        <StatusBadge tone="info">{statusText}</StatusBadge>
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
          Send File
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
          Receive File
        </button>
      </div>

      {error && (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {error}
        </p>
      )}

      {mode === 'send' ? (
        <section className={styles.card} aria-label="Send file">
          <span className={styles.stepBadge}>Step 1 · Pick a file (up to 250 MB)</span>
          <div className={styles.buttonRow}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} aria-hidden="true" />
              {selectedFile ? `${selectedFile.name} (${formatBytes(selectedFile.size)})` : 'Choose File'}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={!selectedFile}
              onClick={() => void handleCreateOffer()}
            >
              Create Pairing Code
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
              <RotateCcw size={15} aria-hidden="true" />
              Reset
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            className={styles.hiddenInput}
            aria-label="Choose file to send"
            onChange={handleFilePick}
          />

          {offerCode && (
            <>
              <span className={styles.stepBadge}>Step 2 · Share this Offer with the Receiver</span>
              <div className={styles.qrWrap}>
                <div className={styles.qrBox}>
                  <canvas ref={qrCanvasRef} aria-label="Offer QR code" />
                </div>
                <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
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

              <span className={styles.stepBadge}>Step 3 · Paste the Receiver&apos;s Answer Code</span>
              <textarea
                className={styles.textarea}
                placeholder="Paste the answer code from the receiving device..."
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
                  Connect &amp; Send
                </button>
              </div>
            </>
          )}

          {progress > 0 && (
            <div className={styles.progressTrack} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <div className={styles.progressFill} style={{ width: `${progress}%` }} />
            </div>
          )}
        </section>
      ) : (
        <section className={styles.card} aria-label="Receive file">
          <span className={styles.stepBadge}>Step 1 · Paste the Sender&apos;s Offer Code</span>
          <textarea
            className={styles.textarea}
            placeholder="Paste the offer code from the sending device..."
            value={offerInput}
            onChange={(event) => setOfferInput(event.target.value)}
          />
          <div className={styles.buttonRow}>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={!offerInput.trim()}
              onClick={() => void handleCreateAnswer()}
            >
              Generate Answer Code
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={resetAll}>
              <RotateCcw size={15} aria-hidden="true" />
              Reset
            </button>
          </div>

          {answerCode && (
            <>
              <span className={styles.stepBadge}>Step 2 · Share this Answer back to the Sender</span>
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

          {progress > 0 && (
            <div className={styles.progressTrack} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <div className={styles.progressFill} style={{ width: `${progress}%` }} />
            </div>
          )}

          {receivedFile && (
            <div className={`${styles.alert} ${styles.alertSuccess}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span>
                Ready: <strong>{receivedFile.name}</strong> ({formatBytes(receivedFile.size)})
              </span>
              <a
                href={receivedFile.url}
                download={receivedFile.name}
                className={styles.primaryBtn}
              >
                <Download size={15} aria-hidden="true" />
                Save File
              </a>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default DropPage;
