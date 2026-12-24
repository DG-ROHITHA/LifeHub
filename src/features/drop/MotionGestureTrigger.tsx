import { useEffect, useState } from 'react';
import { Activity, Square } from 'lucide-react';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './DropPage.module.css';

interface MotionGestureTriggerProps {
  mode: 'grab' | 'drop';
  onTrigger: () => void;
}

const SHAKE_THRESHOLD = 18; // m/s^2 delta above gravity
const COOLDOWN_MS = 2000;

/**
 * Offline, zero-camera Air Gesture using the phone's accelerometer:
 * a crisp flick/shake of the phone triggers Grab (sender) or Drop (receiver).
 */
export function MotionGestureTrigger({ mode, onTrigger }: MotionGestureTriggerProps) {
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let lastTrigger = 0;
    const onMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity ?? event.acceleration;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;
      const magnitude = Math.hypot(x, y, z);

      // Gravity is ~9.8; a crisp wrist flick exceeds ~18
      if (magnitude > SHAKE_THRESHOLD) {
        const now = Date.now();
        if (now - lastTrigger > COOLDOWN_MS) {
          lastTrigger = now;
          onTrigger();
        }
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [enabled, onTrigger]);

  const handleToggle = async () => {
    setError(null);
    if (enabled) {
      setEnabled(false);
      return;
    }

    if (typeof DeviceMotionEvent === 'undefined') {
      setError('Motion sensors are unavailable on this device.');
      return;
    }

    // iOS 13+ requires an explicit user-gesture permission prompt
    const reqPerm = (
      DeviceMotionEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> }
    ).requestPermission;
    if (typeof reqPerm === 'function') {
      try {
        const result = await reqPerm();
        if (result !== 'granted') {
          setError('Motion sensor permission was denied.');
          return;
        }
      } catch {
        setError('Could not access motion sensors.');
        return;
      }
    }

    setEnabled(true);
  };

  return (
    <div className={styles.gestureBox} role="region" aria-label="Motion air gesture">
      <div className={styles.scannerHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Activity size={16} aria-hidden="true" />
          <strong>Wrist-Flick Gesture (No Camera)</strong>
          <StatusBadge tone={enabled ? 'success' : 'neutral'}>
            {enabled ? 'Listening for flick' : 'Off'}
          </StatusBadge>
        </div>

        <button
          type="button"
          className={enabled ? styles.secondaryBtn : styles.primaryBtn}
          onClick={() => void handleToggle()}
        >
          {enabled ? <Square size={14} aria-hidden="true" /> : <Activity size={14} aria-hidden="true" />}
          {enabled ? 'Stop Motion' : 'Enable Wrist Flick'}
        </button>
      </div>

      <p className={styles.hint}>
        {mode === 'grab'
          ? 'Give your phone one crisp flick/shake in the air to GRAB the selected file!'
          : 'Give your phone one crisp flick/shake in the air to CATCH & DROP the incoming file!'}
      </p>

      {error && (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
