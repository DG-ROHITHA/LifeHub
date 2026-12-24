import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from './App';
import { LIFEHUB_MODULES } from './core/features/registry';

describe('LifeHub Milestone 1 App Shell', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('renders the dashboard shell with honest active vs planned counts', () => {
    render(<App />);
    expect(screen.getByText(/welcome to LifeHub/i)).toBeInTheDocument();
    expect(screen.getByText(`1 / ${LIFEHUB_MODULES.length}`)).toBeInTheDocument();
  });

  it('navigates to the Module Roadmap and filters by offline support and search', () => {
    render(<App />);
    const modulesLinks = screen.getAllByRole('link', { name: 'Modules' });
    fireEvent.click(modulesLinks[0]);

    expect(screen.getByRole('heading', { name: 'LifeHub Modules' })).toBeInTheDocument();
    expect(screen.getByText(`Showing ${LIFEHUB_MODULES.length} of ${LIFEHUB_MODULES.length} modules`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Works Offline' }));
    const offlineCount = LIFEHUB_MODULES.filter((m) => m.offline === 'offline').length;
    expect(screen.getByText(`Showing ${offlineCount} of ${LIFEHUB_MODULES.length} modules`)).toBeInTheDocument();

    const searchInput = screen.getByRole('searchbox', { name: 'Search modules' });
    fireEvent.change(searchInput, { target: { value: 'QR' } });
    expect(screen.getByText('QR Code Studio')).toBeInTheDocument();
    expect(screen.getByText(`Showing 1 of ${LIFEHUB_MODULES.length} modules`)).toBeInTheDocument();
  });

  it('switches theme preference in Settings and persists it to localStorage', () => {
    render(<App />);
    const settingsLinks = screen.getAllByRole('link', { name: 'Settings' });
    fireEvent.click(settingsLinks[0]);

    const darkButton = screen.getByRole('button', { name: 'Dark' });
    fireEvent.click(darkButton);

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('lifehub.theme')).toBe('dark');
  });

  it('shows a clean not-found page for unknown routes', () => {
    window.history.pushState({}, '', '/does-not-exist');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
