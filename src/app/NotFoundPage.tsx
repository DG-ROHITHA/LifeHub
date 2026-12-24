import { Link } from 'react-router-dom';
import styles from './NotFoundPage.module.css';

export function NotFoundPage() {
  return (
    <section className={styles.card}>
      <h2 className={styles.title}>Page not found</h2>
      <p className={styles.text}>
        That route does not exist yet in LifeHub. Use the navigation bar or head back to your
        dashboard.
      </p>
      <Link to="/" className={styles.button}>
        Back to Home
      </Link>
    </section>
  );
}
