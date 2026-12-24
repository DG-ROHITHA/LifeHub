import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from './App';
import { db } from './core/db/lifehubDb';
import { LIFEHUB_MODULES } from './core/features/registry';

describe('LifeHub App Shell & Milestone 4', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
    await Promise.all([
      db.habits.clear(),
      db.habitLogs.clear(),
      db.routines.clear(),
      db.routineLogs.clear(),
      db.tasks.clear(),
      db.plans.clear(),
      db.journalEntries.clear(),
    ]);
  });

  it('renders the dashboard shell with honest active vs planned counts', () => {
    render(<App />);
    const activeCount = LIFEHUB_MODULES.filter((m) => m.status === 'active').length;
    expect(screen.getByText(/welcome to LifeHub/i)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`${activeCount} / ${LIFEHUB_MODULES.length} modules active`, 'i')),
    ).toBeInTheDocument();
  });

  it('navigates to the Module Roadmap and filters by offline support and search', () => {
    render(<App />);
    const roadmapCard = screen.getByRole('link', { name: /Module Roadmap/i });
    fireEvent.click(roadmapCard);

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

  it('lets the user add habits, routines, and tasks inside the Planner', async () => {
    render(<App />);
    const plannerLinks = screen.getAllByRole('link', { name: 'Planner' });
    fireEvent.click(plannerLinks[0]);

    // Habits tab
    await screen.findByText('No habits yet');
    const habitInput = screen.getByLabelText('Habit name');
    fireEvent.change(habitInput, { target: { value: 'Drink water' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Habit' }));
    expect(await screen.findByText('Drink water', {}, { timeout: 3000 })).toBeInTheDocument();

    // Routines tab
    fireEvent.click(screen.getByRole('tab', { name: 'Routines' }));
    fireEvent.change(screen.getByLabelText('Routine name'), {
      target: { value: 'Cozy Morning' },
    });
    fireEvent.change(screen.getByLabelText(/Starter steps/i), {
      target: { value: 'Brew tea, Stretch' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Routine' }));
    expect(await screen.findByText('Cozy Morning')).toBeInTheDocument();
    expect(screen.getByText('Brew tea')).toBeInTheDocument();

    // Tasks tab
    fireEvent.click(screen.getByRole('tab', { name: 'Tasks' }));
    fireEvent.change(screen.getByLabelText('What needs doing?'), {
      target: { value: 'Water plants' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Task' }));
    expect(await screen.findByText('Water plants')).toBeInTheDocument();
  });

  it('opens LifeHub Reboot lazily and lets the user save a private journal entry', async () => {
    render(<App />);
    const rebootLinks = screen.getAllByRole('link', { name: 'Reboot' });
    fireEvent.click(rebootLinks[0]);

    const journalTab = await screen.findByRole('tab', { name: 'Journal' });
    fireEvent.click(journalTab);

    fireEvent.change(screen.getByLabelText('Your thoughts'), {
      target: { value: 'Took a calm walk without my phone.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Entry' }));
    expect(await screen.findByText('Took a calm walk without my phone.')).toBeInTheDocument();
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
