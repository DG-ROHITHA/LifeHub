import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import {
  LIFEHUB_MODULES,
  OFFLINE_LABELS,
  type OfflineCapability,
} from '../../core/features/registry';
import { StatusBadge, type BadgeTone } from '../../shared/components/StatusBadge';
import styles from './RoadmapPage.module.css';

type FilterOption = 'all' | OfflineCapability;

const FILTERS: { value: FilterOption; label: string }[] = [
  { value: 'all', label: 'All Modules' },
  { value: 'offline', label: 'Works Offline' },
  { value: 'hybrid', label: 'Offline + Online' },
  { value: 'online', label: 'Needs Internet (v1)' },
];

const OFFLINE_TONE: Record<OfflineCapability, BadgeTone> = {
  offline: 'brand',
  hybrid: 'info',
  online: 'warning',
};

export function RoadmapPage() {
  const [filter, setFilter] = useState<FilterOption>('all');
  const [query, setQuery] = useState('');

  const filteredModules = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return LIFEHUB_MODULES.filter((mod) => {
      const matchesFilter = filter === 'all' || mod.offline === filter;
      const matchesQuery =
        !normalized ||
        mod.name.toLowerCase().includes(normalized) ||
        mod.description.toLowerCase().includes(normalized) ||
        mod.category.toLowerCase().includes(normalized);
      return matchesFilter && matchesQuery;
    });
  }, [filter, query]);

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <h2 className={styles.heading}>LifeHub Modules</h2>
        <p className={styles.subtitle}>
          Every planned module lives in its own isolated folder inside <code>src/features/</code>.
          We build and verify them one milestone at a time—only modules marked{' '}
          <strong>Active</strong> are interactive right now.
        </p>
      </section>

      <section className={styles.controls} aria-label="Filter modules">
        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search modules by name, category, or keyword..."
            aria-label="Search modules"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className={styles.filterRow} role="group" aria-label="Filter by offline support">
          {FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                className={`${styles.filterChip} ${active ? styles.filterChipActive : ''}`}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <p className={styles.countText}>
          Showing {filteredModules.length} of {LIFEHUB_MODULES.length} modules
        </p>
      </section>

      {filteredModules.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No modules matched your search. Try clearing the search box or switching filters.</p>
        </div>
      ) : (
        <section className={styles.grid} aria-label="Module list">
          {filteredModules.map((mod) => (
            <article
              key={mod.id}
              className={`${styles.card} ${mod.status === 'active' ? styles.cardActive : ''}`}
              style={{ borderTop: `3px solid var(--accent-${mod.accent})` }}
            >
              <div className={styles.cardHeader}>
                <div>
                  <h3 className={styles.cardTitle}>{mod.name}</h3>
                  <div className={styles.cardCategory}>{mod.category}</div>
                </div>
                <StatusBadge tone={mod.status === 'active' ? 'success' : 'neutral'}>
                  {mod.status === 'active' ? 'Active' : 'Planned'}
                </StatusBadge>
              </div>

              <p className={styles.cardDesc}>{mod.description}</p>

              <div className={styles.cardFooter}>
                <StatusBadge tone={OFFLINE_TONE[mod.offline]}>
                  {OFFLINE_LABELS[mod.offline]}
                </StatusBadge>
                {mod.status === 'active' && mod.route ? (
                  <Link to={mod.route} className={styles.openLink}>
                    Open →
                  </Link>
                ) : (
                  <span className={styles.milestoneText}>Milestone {mod.milestone}</span>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
