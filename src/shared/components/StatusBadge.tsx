import type { ReactNode } from 'react';
import styles from './StatusBadge.module.css';

export type BadgeTone = 'success' | 'neutral' | 'info' | 'warning' | 'brand';

interface StatusBadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
}

export function StatusBadge({ children, tone = 'neutral' }: StatusBadgeProps) {
  return <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>;
}
