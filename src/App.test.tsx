import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from './App';
import { db } from './core/db/lifehubDb';
import { LIFEHUB_MODULES } from './core/features/registry';

describe('LifeHub App Shell & Milestone 3', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
    await db.habits.clear();
    await db.habitLogs.clear();
  });

  it('renders the dashboard shell with honest active vs planned counts', () => {
    render(<App />);
    const activeCount = LIFEHUB_MODULES.filter((m) => m.status === 'active').length;
    expect(screen.getByText(/welcome to LifeHub/i)).toBeInTheDocument();
    expect(screen.getByText(`${activeCount} / ${LIFEHUB_MODULES.length}`)).toBeInTheDocument();
  });

  it('navigates to the Module Roadmap and filters by offline support and search', () => {
    render(<App />);
    const modulesLinks = screen.getAllByRole('link', { name: 'Modules' });
    fireEvent.click(modulesLinks[0]);

    expect(screen.getByRole('heading', { name: 'LifeHub Modules' })).toBeInTheDocument();
    expect(
      screen.getByText(`Showing ${LIFEHUB_MODULES.length} of ${LIFEHUB_MODULES.length} modules`),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Works Offline' }));
    const offlineCount = LIFEHUB_MODULES.filter((m) => m.offline === 'offline').length;
    expect(
      screen.getByText(`Showing ${offlineCount} of ${LIFEHUB_MODULES.length} modules`),
    ).toBeInTheDocument();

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

  it('lets the user add and check off a habit stored in IndexedDB', async () => {
    render(<App />);
    const habitsLinks = screen.getAllByRole('link', { name: 'Habits' });
    fireEvent.click(habitsLinks[0]);

    const input = await screen.findByLabelText('Habit name');
    fireEvent.change(input, { target: { value: 'Drink water' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Habit' }));

    expect(await screen.findByText('Drink water')).toBeInTheDocument();
    const checkBtn = screen.getByRole('button', {
      name: /Mark "Drink water" as done for today/i,
    });
    fireEvent.click(checkBtn);

    expect(await screen.findByText(/1-day streak/i)).toBeInTheDocument();
  });

  it('opens QR Code Studio lazily and toggles between Generate and Scan', async () => {
    render(<App />);
    const qrLinks = screen.getAllByRole('link', { name: 'QR' });
    fireEvent.click(qrLinks[0]);

    const scanTab = await screen.findByRole('tab', { name: 'Scan' });
    fireEvent.click(scanTab);
    expect(screen.getByRole('heading', { name: 'Scan a QR Code' })).toBeInTheDocument();
  });

  it('shows a clean not-found page for unknown routes', () => {
    window.history.pushState({}, '', '/does-not-exist');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
