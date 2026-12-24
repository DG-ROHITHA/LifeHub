import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link as LinkIcon,
  QrCode,
  ScanLine,
  ShieldAlert,
  Type,
  Upload,
  Wifi,
} from 'lucide-react';
import { FILE_PRESETS, validateFile } from '../../core/validation/fileValidation';
import { isSafeUrl } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  buildWifiQrPayload,
  inspectDecodedQr,
  MAX_QR_PAYLOAD_LENGTH,
  type DecodedQrInfo,
  type QrMode,
  type WifiSecurity,
} from './qrUtils';
import styles from './QrStudioPage.module.css';

type StudioTab = 'generate' | 'scan';

export function QrStudioPage() {
  const [tab, setTab] = useState<StudioTab>('generate');

  // Generate state
  const [mode, setMode] = useState<QrMode>('text');
  const [textValue, setTextValue] = useState('');
  const [urlValue, setUrlValue] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiSecurity, setWifiSecurity] = useState<WifiSecurity>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderFailed, setRenderFailed] = useState(false);
  const [qrMessage, setQrMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'gen' | 'scan' | null>(null);

  // Scan state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [scanningCamera, setScanningCamera] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<DecodedQrInfo | null>(null);

  const payload = useMemo(() => {
    if (mode === 'text') return textValue.trim();
    if (mode === 'url') return urlValue.trim();
    return buildWifiQrPayload({
      ssid: wifiSsid,
      password: wifiPassword,
      security: wifiSecurity,
      hidden: wifiHidden,
    });
  }, [mode, textValue, urlValue, wifiSsid, wifiPassword, wifiSecurity, wifiHidden]);

  const urlWarning =
    mode === 'url' && urlValue.trim().length > 0 && !isSafeUrl(urlValue.trim())
      ? 'Enter a valid http:// or https:// website URL.'
      : null;

  const lengthWarning =
    payload.length > MAX_QR_PAYLOAD_LENGTH
      ? `Content is too long (${payload.length} chars). Max is ${MAX_QR_PAYLOAD_LENGTH}.`
      : null;

  const canRenderQr = Boolean(payload) && !urlWarning && !lengthWarning;
  const hasQrRendered = canRenderQr && !renderFailed;
  const qrError = lengthWarning ?? (canRenderQr ? qrMessage : null);

  // Render QR code on canvas whenever payload changes
  useEffect(() => {
    if (tab !== 'generate' || !canRenderQr) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    QRCode.toCanvas(
      canvas,
      payload,
      {
        width: 220,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#132026',
          light: '#ffffff',
        },
      },
      (err) => {
        if (cancelled) return;
        if (err) {
          setQrMessage('Could not generate QR code for this content.');
          setRenderFailed(true);
        } else {
          setQrMessage(null);
          setRenderFailed(false);
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [payload, tab, canRenderQr]);

  const releaseCameraTracks = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const stopCamera = () => {
    releaseCameraTracks();
    setScanningCamera(false);
  };

  // Always release the camera hardware tracks when leaving the page
  useEffect(() => {
    return () => {
      releaseCameraTracks();
    };
  }, []);

  const handleTabChange = (nextTab: StudioTab) => {
    if (nextTab !== 'scan') {
      stopCamera();
    }
    setTab(nextTab);
  };

  const handleCopy = async (value: string, key: 'gen' | 'scan') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      if (key === 'scan') {
        setScanError('Clipboard access was blocked. Select and copy the text manually.');
      } else {
        setQrMessage('Clipboard access was blocked by the browser.');
      }
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasQrRendered) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `lifehub-qr-${mode}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    stopCamera();
    setScanError(null);
    setScanResult(null);

    const validation = validateFile(file, FILE_PRESETS.images);
    if (!validation.valid) {
      setScanError(validation.error ?? 'Invalid image file.');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Could not decode this image.'));
        element.src = objectUrl;
      });

      const canvas = scanCanvasRef.current ?? document.createElement('canvas');
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas is unavailable in this browser.');

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });

      if (!decoded) {
        setScanError('No QR code found in that image. Try a clearer, well-lit screenshot or photo.');
        return;
      }

      setScanResult(inspectDecodedQr(decoded.data));
    } catch (error) {
      setScanError(error instanceof Error ? error.message : 'Failed to scan image.');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleStartCamera = async () => {
    setScanError(null);
    setScanResult(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanError('Camera scanning is unavailable here. Use "Upload Image" instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setScanningCamera(true);

      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.srcObject = stream;
      await video.play();

      const scanFrame = () => {
        const currentVideo = videoRef.current;
        const canvas = scanCanvasRef.current;
        if (!currentVideo || !canvas || !streamRef.current) return;

        if (currentVideo.readyState >= currentVideo.HAVE_ENOUGH_DATA) {
          canvas.width = currentVideo.videoWidth;
          canvas.height = currentVideo.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(currentVideo, 0, 0, canvas.width, canvas.height);
            const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(frame.data, frame.width, frame.height, {
              inversionAttempts: 'dontInvert',
            });
            if (decoded) {
              setScanResult(inspectDecodedQr(decoded.data));
              stopCamera();
              return;
            }
          }
        }

        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      stopCamera();
      setScanError(
        'Camera permission was denied or no camera was found. You can still scan using "Upload Image".',
      );
    }
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>QR Code Studio</h2>
          <p className={styles.subtitle}>
            Create and scan QR codes completely locally—nothing you type or scan leaves your device.
          </p>
        </div>
        <StatusBadge tone="brand">100% Offline</StatusBadge>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="QR Studio mode">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'generate'}
          className={`${styles.tabButton} ${tab === 'generate' ? styles.tabButtonActive : ''}`}
          onClick={() => handleTabChange('generate')}
        >
          <QrCode size={16} aria-hidden="true" />
          Generate
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'scan'}
          className={`${styles.tabButton} ${tab === 'scan' ? styles.tabButtonActive : ''}`}
          onClick={() => handleTabChange('scan')}
        >
          <ScanLine size={16} aria-hidden="true" />
          Scan
        </button>
      </div>

      {tab === 'generate' ? (
        <section className={styles.studioGrid} aria-label="QR generator">
          <div className={styles.card}>
            <h3 className={styles.cardTitle}>What should the QR code contain?</h3>

            <div className={styles.modeRow} role="group" aria-label="QR content type">
              <button
                type="button"
                className={`${styles.modeChip} ${mode === 'text' ? styles.modeChipActive : ''}`}
                onClick={() => setMode('text')}
              >
                <Type size={15} aria-hidden="true" />
                Text / Note
              </button>
              <button
                type="button"
                className={`${styles.modeChip} ${mode === 'url' ? styles.modeChipActive : ''}`}
                onClick={() => setMode('url')}
              >
                <LinkIcon size={15} aria-hidden="true" />
                Website Link
              </button>
              <button
                type="button"
                className={`${styles.modeChip} ${mode === 'wifi' ? styles.modeChipActive : ''}`}
                onClick={() => setMode('wifi')}
              >
                <Wifi size={15} aria-hidden="true" />
                Wi-Fi Network
              </button>
            </div>

            {mode === 'text' && (
              <div className={styles.field}>
                <label htmlFor="qr-text" className={styles.label}>
                  Text content
                </label>
                <textarea
                  id="qr-text"
                  className={styles.textarea}
                  placeholder="Type any note, contact info, or message..."
                  value={textValue}
                  onChange={(event) => setTextValue(event.target.value)}
                />
                <span className={styles.hint}>
                  {textValue.length} / {MAX_QR_PAYLOAD_LENGTH} characters
                </span>
              </div>
            )}

            {mode === 'url' && (
              <div className={styles.field}>
                <label htmlFor="qr-url" className={styles.label}>
                  Website URL
                </label>
                <input
                  id="qr-url"
                  type="url"
                  className={styles.input}
                  placeholder="https://example.com"
                  value={urlValue}
                  onChange={(event) => setUrlValue(event.target.value)}
                />
                {urlWarning ? (
                  <span className={`${styles.alert} ${styles.alertWarning}`} role="alert">
                    {urlWarning}
                  </span>
                ) : (
                  <span className={styles.hint}>Use a full link starting with https://</span>
                )}
              </div>
            )}

            {mode === 'wifi' && (
              <>
                <div className={styles.field}>
                  <label htmlFor="wifi-ssid" className={styles.label}>
                    Network name (SSID)
                  </label>
                  <input
                    id="wifi-ssid"
                    type="text"
                    className={styles.input}
                    placeholder="My Home Wi-Fi"
                    value={wifiSsid}
                    onChange={(event) => setWifiSsid(event.target.value)}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="wifi-security" className={styles.label}>
                    Security type
                  </label>
                  <select
                    id="wifi-security"
                    className={styles.select}
                    value={wifiSecurity}
                    onChange={(event) => setWifiSecurity(event.target.value as WifiSecurity)}
                  >
                    <option value="WPA">WPA / WPA2 / WPA3 (most common)</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">Open (no password)</option>
                  </select>
                </div>

                {wifiSecurity !== 'nopass' && (
                  <div className={styles.field}>
                    <label htmlFor="wifi-password" className={styles.label}>
                      Password
                    </label>
                    <input
                      id="wifi-password"
                      type="password"
                      className={styles.input}
                      placeholder="Wi-Fi password"
                      value={wifiPassword}
                      onChange={(event) => setWifiPassword(event.target.value)}
                    />
                  </div>
                )}

                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={wifiHidden}
                    onChange={(event) => setWifiHidden(event.target.checked)}
                  />
                  Hidden network
                </label>

                <span className={styles.hint}>
                  Privacy note: Wi-Fi passwords stay only in memory to draw the QR code and are never
                  saved to storage.
                </span>
              </>
            )}

            {qrError && (
              <p className={`${styles.alert} ${styles.alertError}`} role="alert">
                {qrError}
              </p>
            )}
          </div>

          <div className={styles.previewCard}>
            <div className={styles.qrFrame}>
              <canvas
                ref={canvasRef}
                className={styles.qrCanvas}
                aria-label="Generated QR code"
                style={{ display: hasQrRendered ? 'block' : 'none' }}
              />
              {!hasQrRendered && (
                <p className={styles.qrPlaceholder}>
                  Start typing to generate a crisp, scannable QR code.
                </p>
              )}
            </div>

            <div className={styles.buttonRow}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={!hasQrRendered}
                onClick={handleDownloadPng}
              >
                <Download size={16} aria-hidden="true" />
                Download PNG
              </button>

              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!hasQrRendered}
                onClick={() => void handleCopy(payload, 'gen')}
              >
                {copiedKey === 'gen' ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
                {copiedKey === 'gen' ? 'Copied' : 'Copy text'}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className={styles.card} aria-label="QR scanner">
          <h3 className={styles.cardTitle}>Scan a QR Code</h3>
          <p className={styles.hint}>
            Choose a QR screenshot/photo from your device, or use your camera. Camera permission is
            requested only when you click Start Camera Scan.
          </p>

          <div className={styles.buttonRow} style={{ justifyContent: 'flex-start' }}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} aria-hidden="true" />
              Upload Image
            </button>

            {scanningCamera ? (
              <button type="button" className={styles.secondaryButton} onClick={stopCamera}>
                <CameraOff size={16} aria-hidden="true" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => void handleStartCamera()}
              >
                <Camera size={16} aria-hidden="true" />
                Start Camera Scan
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className={styles.hiddenInput}
              aria-label="Choose QR image to scan"
              onChange={(event) => void handleImageUpload(event)}
            />
          </div>

          <canvas ref={scanCanvasRef} style={{ display: 'none' }} aria-hidden="true" />

          {scanningCamera && (
            <div className={styles.cameraBox}>
              <video ref={videoRef} className={styles.video} playsInline muted />
            </div>
          )}

          {scanError && (
            <p className={`${styles.alert} ${styles.alertError}`} role="alert">
              {scanError}
            </p>
          )}

          {scanResult && (
            <div className={styles.resultBox} role="region" aria-label="Decoded QR result">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <strong>Decoded Result</strong>
                <StatusBadge tone={scanResult.looksUnsafeScheme ? 'warning' : 'success'}>
                  {scanResult.looksUnsafeScheme ? 'Blocked scheme' : 'Plain text'}
                </StatusBadge>
              </div>

              <pre className={styles.resultText}>{scanResult.rawText}</pre>

              {scanResult.looksUnsafeScheme && (
                <p className={`${styles.alert} ${styles.alertWarning}`} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <ShieldAlert size={16} aria-hidden="true" />
                  This QR code uses an unsafe link scheme and will not be opened automatically.
                </p>
              )}

              <div className={styles.buttonRow} style={{ justifyContent: 'flex-start' }}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => void handleCopy(scanResult.rawText, 'scan')}
                >
                  {copiedKey === 'scan' ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                  {copiedKey === 'scan' ? 'Copied' : 'Copy'}
                </button>

                {scanResult.safeLink && (
                  <a
                    href={scanResult.safeLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.primaryButton}
                  >
                    <ExternalLink size={16} aria-hidden="true" />
                    Open link
                  </a>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default QrStudioPage;
