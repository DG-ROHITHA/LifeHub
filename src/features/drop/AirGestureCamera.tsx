import { useEffect, useRef, useState } from 'react';
import { CameraOff, Hand } from 'lucide-react';
import { classifyHandGesture, type AirGesture } from './handGesture';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './DropPage.module.css';

interface AirGestureCameraProps {
  /** Which gesture this device is currently watching for. */
  targetGesture: 'grab' | 'drop';
  /** Called once when the target gesture is held briefly. */
  onTrigger: (gesture: 'grab' | 'drop') => void;
}

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export function AirGestureCamera({ targetGesture, onTrigger }: AirGestureCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const lastTriggerRef = useRef<number>(0);
  const onTriggerRef = useRef(onTrigger);
  const targetRef = useRef(targetGesture);

  useEffect(() => {
    onTriggerRef.current = onTrigger;
  }, [onTrigger]);

  useEffect(() => {
    targetRef.current = targetGesture;
  }, [targetGesture]);

  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [detected, setDetected] = useState<AirGesture>('none');
  const [error, setError] = useState<string | null>(null);

  const stopCamera = () => {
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
    holdStartRef.current = null;
    setActive(false);
    setDetected('none');
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    setLoading(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Front camera is unavailable here. Use the Grab / Drop button below instead.');
      setLoading(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false,
      });
      streamRef.current = stream;

      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      const landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL },
        runningMode: 'VIDEO',
        numHands: 1,
      });

      setActive(true);
      setLoading(false);

      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.srcObject = stream;
      await video.play();

      let lastVideoTime = -1;
      const detectLoop = () => {
        const currentVideo = videoRef.current;
        if (!currentVideo || !streamRef.current) return;

        if (
          currentVideo.readyState >= currentVideo.HAVE_ENOUGH_DATA &&
          currentVideo.currentTime !== lastVideoTime
        ) {
          lastVideoTime = currentVideo.currentTime;
          const nowMs = performance.now();
          const result = landmarker.detectForVideo(currentVideo, nowMs);
          const hand = result.landmarks?.[0];
          const gesture: AirGesture = hand ? classifyHandGesture(hand) : 'none';
          setDetected(gesture);

          if (gesture === targetRef.current) {
            if (holdStartRef.current === null) {
              holdStartRef.current = nowMs;
            } else if (nowMs - holdStartRef.current > 450 && nowMs - lastTriggerRef.current > 2000) {
              lastTriggerRef.current = nowMs;
              holdStartRef.current = null;
              onTriggerRef.current(gesture);
            }
          } else {
            holdStartRef.current = null;
          }
        }

        rafRef.current = requestAnimationFrame(detectLoop);
      };

      rafRef.current = requestAnimationFrame(detectLoop);
    } catch {
      stopCamera();
      setLoading(false);
      setError(
        'Could not start Air Gesture camera or load the on-device hand model (needs internet once to cache). You can still use the button right below!',
      );
    }
  };

  return (
    <div className={styles.gestureBox} role="region" aria-label="Air gesture camera">
      <div className={styles.scannerHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Hand size={16} aria-hidden="true" />
          <strong>Air Gesture Trigger</strong>
          <StatusBadge tone={detected === targetGesture ? 'success' : 'neutral'}>
            {active
              ? detected === 'grab'
                ? 'Fist (Grab)'
                : detected === 'drop'
                  ? 'Open Palm (Drop)'
                  : `Show ${targetGesture === 'grab' ? 'closed fist' : 'open palm'}`
              : 'Camera Off'}
          </StatusBadge>
        </div>

        {active ? (
          <button type="button" className={styles.secondaryBtn} onClick={stopCamera}>
            <CameraOff size={14} aria-hidden="true" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={loading}
            onClick={() => void startCamera()}
          >
            <Hand size={14} aria-hidden="true" />
            {loading ? 'Loading model...' : 'Enable Air Gesture'}
          </button>
        )}
      </div>

      <p className={styles.hint}>
        {targetGesture === 'grab'
          ? 'Close your hand into a fist in front of the camera to GRAB the selected file. Video stays 100% on your device.'
          : 'Open your palm wide in front of the camera to CATCH & DROP the incoming file onto this device. Video stays 100% on your device.'}
      </p>

      <div
        className={styles.videoBox}
        style={{ display: active ? 'block' : 'none', maxWidth: '280px' }}
      >
        <video
          ref={videoRef}
          className={styles.video}
          style={{ transform: 'scaleX(-1)' }}
          playsInline
          muted
        />
      </div>

      {error && (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
