import { useState } from 'react';
import { Bookmark, BookOpen, Newspaper } from 'lucide-react';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { ReadLaterTab } from './ReadLaterTab';
import { BooksTab } from './BooksTab';
import { NewsTab } from './NewsTab';
import styles from './LibraryPage.module.css';

type LibraryTab = 'read-later' | 'books' | 'news';

export function LibraryPage() {
  const [tab, setTab] = useState<LibraryTab>('read-later');

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>Library, Books &amp; News</h2>
          <p className={styles.subtitle}>
            Your calm reading room: distraction-free Read-It-Later with audio narration, legally
            free Project Gutenberg books, and open RSS news feeds.
          </p>
        </div>
        <StatusBadge tone="brand">Local-First</StatusBadge>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Library sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'read-later'}
          className={`${styles.tabBtn} ${tab === 'read-later' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('read-later')}
        >
          <Bookmark size={15} aria-hidden="true" />
          Read Later
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'books'}
          className={`${styles.tabBtn} ${tab === 'books' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('books')}
        >
          <BookOpen size={15} aria-hidden="true" />
          Free Books
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'news'}
          className={`${styles.tabBtn} ${tab === 'news' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('news')}
        >
          <Newspaper size={15} aria-hidden="true" />
          News &amp; Audio
        </button>
      </div>

      {tab === 'read-later' && <ReadLaterTab />}
      {tab === 'books' && <BooksTab />}
      {tab === 'news' && <NewsTab />}
    </div>
  );
}

export default LibraryPage;
