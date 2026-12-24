import { Component, type ErrorInfo, type ReactNode } from 'react';
import styles from './ErrorBoundary.module.css';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Catches unexpected JavaScript errors inside child components so a single bug
 * shows a friendly recovery message instead of a blank white screen.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('LifeHub caught a rendering error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className={styles.container} role="alert">
          <div className={styles.card}>
            <h1 className={styles.title}>Something went wrong</h1>
            <p className={styles.message}>
              LifeHub ran into an unexpected error. Your local data has not been cleared. Try
              reloading the app.
            </p>
            <button type="button" className={styles.button} onClick={this.handleReload}>
              Reload LifeHub
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
