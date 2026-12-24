import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, Upload, X } from 'lucide-react';
import { FILE_PRESETS, validateFile } from '../../core/validation/fileValidation';
import styles from './DropPage.module.css';

interface QrScannerPanelProps {
  title: string;
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export function QrScannerPanel({ title, onScan, onClose }: QrScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const releaseTracks = () => {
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

  useEffect(() => {
    return () => {
      releaseTracks();
    };
  }, []);

  const stopCamera = () => {
    releaseTracks();
    setCameraActive(false);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Camera unavailable here. Use "Scan Screenshot" instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.srcObject = stream;
      await video.play();

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;
      const detector = BarcodeDetectorCtor
        ? new BarcodeDetectorCtor({ formats: ['qr_code'] })
        : null;

      const scanFrame = () => {
        const currentVideo = videoRef.current;
        const canvas = canvasRef.current;
        if (!currentVideo || !canvas || !streamRef.current) return;

        if (currentVideo.readyState >= currentVideo.HAVE_ENOUGH_DATA) {
          if (detector) {
            void detector
              .detect(currentVideo)
              .then((codes) => {
                const value = codes[0]?.rawValue;
                if (value && streamRef.current) {
                  stopCamera();
                  onScan(value);
                } else if (streamRef.current) {
                  rafRef.current = requestAnimationFrame(scanFrame);
                }
              })
              .catch(() => {
                if (streamRef.current) rafRef.current = requestAnimationFrame(scanFrame);
              });
            return;
          }

          canvas.width = currentVideo.videoWidth;
          canvas.height = currentVideo.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(currentVideo, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'attemptBoth',
            });
            if (decoded) {
              stopCamera();
              onScan(decoded.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      stopCamera();
      setError('Camera permission denied or unavailable. Try "Scan Screenshot" instead.');
    }
  };

  const handleImagePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    stopCamera();

    const check = validateFile(file, FILE_PRESETS.images);
    if (!check.valid) {
      setError(check.error ?? 'Invalid image file.');
      return;
    }

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not load image.'));
        el.src = url;
      });
      const canvas = canvasRef.current ?? document.createElement('canvas');
      const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!decoded) {
        setError('No QR code detected in that image. Try pasting the text code instead.');
        return;
      }
      onScan(decoded.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scan image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className={styles.scannerPanel} role="region" aria-label={title}>
      <div className={styles.scannerHeader}>
        <strong>{title}</strong>
        <button
          type="button"
          className={styles.secondaryBtn}
          style={{ padding: '0.35rem 0.65rem' }}
          onClick={() => {
            stopCamera();
            onClose();
          }}
        >
          <X size={14} aria-hidden="true" />
          Close
        </button>
      </div>

      <div className={styles.buttonRow}>
        {cameraActive ? (
          <button type="button" className={styles.secondaryBtn} onClick={stopCamera}>
            <CameraOff size={15} aria-hidden="true" />
            Stop Camera
          </button>
        ) : (
          <button type="button" className={styles.primaryBtn} onClick={() => void startCamera()}>
            <Camera size={15} aria-hidden="true" />
            Use Camera
          </button>
        )}

        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={15} aria-hidden="true" />
          Scan Screenshot
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className={styles.hiddenInput}
          onChange={(event) => void handleImagePick(event)}
        />
      </div>

      <canvas ref={canvasRef} style={{ display: 'none' }} aria-hidden="true" />

      {cameraActive && (
        <div className={styles.videoBox}>
          <video ref={videoRef} className={styles.video} playsInline muted />
        </div>
      )}

      {error && (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
