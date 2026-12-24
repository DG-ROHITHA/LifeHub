export type OfflineCapability = 'offline' | 'hybrid' | 'online';

export type ModuleStatus = 'active' | 'planned';

export type ModuleCategory =
  | 'Core'
  | 'Everyday'
  | 'Files & Media'
  | 'Learning & News'
  | 'Utilities';

export interface LifeHubModule {
  id: string;
  name: string;
  description: string;
  category: ModuleCategory;
  offline: OfflineCapability;
  milestone: number;
  status: ModuleStatus;
  route?: string;
}

/**
 * Single source of truth for all 13 planned LifeHub modules.
 * Only modules that are genuinely built have `status: 'active'` and a `route`.
 */
export const LIFEHUB_MODULES: LifeHubModule[] = [
  {
    id: 'dashboard',
    name: 'Personal Dashboard',
    description: 'Your calm home screen with daily summaries, live device status, and quick links.',
    category: 'Core',
    offline: 'offline',
    milestone: 1,
    status: 'active',
    route: '/',
  },
  {
    id: 'habits',
    name: 'Habits & Routines',
    description: 'Track daily habits, streaks, and simple routines stored privately on your device.',
    category: 'Everyday',
    offline: 'offline',
    milestone: 3,
    status: 'active',
    route: '/habits',
  },
  {
    id: 'qr-studio',
    name: 'QR Code Studio',
    description: 'Generate and scan QR codes completely locally with no internet required.',
    category: 'Utilities',
    offline: 'offline',
    milestone: 3,
    status: 'active',
    route: '/qr-studio',
  },
  {
    id: 'reboot',
    name: 'LifeHub Reboot',
    description:
      'Enjoyable alternatives to mindless scrolling: sketching, journaling, puzzles, cooking, exercise, and creative challenges.',
    category: 'Everyday',
    offline: 'offline',
    milestone: 4,
    status: 'planned',
  },
  {
    id: 'document-reader',
    name: 'Universal Document Reader',
    description: 'Safely view PDF, DOCX, XLSX, CSV, PPTX (preview), images, and common media files.',
    category: 'Files & Media',
    offline: 'offline',
    milestone: 6,
    status: 'planned',
  },
  {
    id: 'drop',
    name: 'LifeHub Drop',
    description: 'Direct peer-to-peer file transfers over local Wi-Fi using QR-code WebRTC pairing.',
    category: 'Files & Media',
    offline: 'hybrid',
    milestone: 7,
    status: 'planned',
  },
  {
    id: 'media-hub',
    name: 'Media Hub',
    description: 'Play local audio, video, and music, plus save podcast episodes for offline listening.',
    category: 'Files & Media',
    offline: 'hybrid',
    milestone: 8,
    status: 'planned',
  },
  {
    id: 'voice',
    name: 'Voice Recorder & Transcription',
    description: 'Record audio notes offline, with optional transcription when supported.',
    category: 'Utilities',
    offline: 'hybrid',
    milestone: 8,
    status: 'planned',
  },
  {
    id: 'read-later',
    name: 'Read-It-Later Library',
    description: 'Save articles and pasted text for distraction-free offline reading.',
    category: 'Learning & News',
    offline: 'hybrid',
    milestone: 9,
    status: 'planned',
  },
  {
    id: 'books',
    name: 'Books & Learning',
    description: 'Discover legally free public-domain books and read downloaded copies offline.',
    category: 'Learning & News',
    offline: 'hybrid',
    milestone: 9,
    status: 'planned',
  },
  {
    id: 'news',
    name: 'World & Tech News',
    description: 'Follow open RSS feeds with readable articles and optional built-in audio narration.',
    category: 'Learning & News',
    offline: 'hybrid',
    milestone: 9,
    status: 'planned',
  },
  {
    id: 'study',
    name: 'Study & Research Assistant',
    description: 'Local notes, spaced-repetition flashcards, Pomodoro focus timer, and fast search.',
    category: 'Learning & News',
    offline: 'offline',
    milestone: 10,
    status: 'planned',
  },
  {
    id: 'translation',
    name: 'Translation Hub',
    description: 'Practical text translation with clear notes on free-tier and offline options.',
    category: 'Utilities',
    offline: 'online',
    milestone: 10,
    status: 'planned',
  },
];

export const OFFLINE_LABELS: Record<OfflineCapability, string> = {
  offline: 'Works Offline',
  hybrid: 'Offline + Online',
  online: 'Needs Internet (v1)',
};
