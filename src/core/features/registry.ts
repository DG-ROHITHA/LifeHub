export type OfflineCapability = 'offline' | 'hybrid' | 'online';

export type ModuleStatus = 'active' | 'planned';

export type ModuleAccent = 'sage' | 'terracotta' | 'lavender' | 'honey' | 'sky' | 'rose';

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
  accent: ModuleAccent;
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
    accent: 'sage',
    offline: 'offline',
    milestone: 1,
    status: 'active',
    route: '/',
  },
  {
    id: 'habits',
    name: 'Habits, Routines & Planner',
    description:
      'Daily habits with streaks, step-by-step routines, prioritized tasks, and milestone plans stored offline.',
    category: 'Everyday',
    accent: 'sage',
    offline: 'offline',
    milestone: 3,
    status: 'active',
    route: '/habits',
  },
  {
    id: 'curiosity',
    name: 'Curiosity Lab',
    description: 'Live trivia quizzes, random recipes, museum art, and offline cozy focus sounds.',
    category: 'Everyday',
    accent: 'sky',
    offline: 'hybrid',
    milestone: 3,
    status: 'active',
    route: '/curiosity',
  },
  {
    id: 'reboot',
    name: 'LifeHub Reboot',
    description:
      'Enjoyable alternatives to mindless scrolling: idea deck, focus timer, sketch pad, private journal, and memory puzzle.',
    category: 'Everyday',
    accent: 'terracotta',
    offline: 'offline',
    milestone: 4,
    status: 'active',
    route: '/reboot',
  },
  {
    id: 'document-reader',
    name: 'Universal Document Reader',
    description: 'Safely view PDF, DOCX, XLSX, CSV, TXT/MD, images, audio, and video locally.',
    category: 'Files & Media',
    accent: 'honey',
    offline: 'offline',
    milestone: 6,
    status: 'active',
    route: '/reader',
  },
  {
    id: 'drop',
    name: 'LifeHub Drop',
    description: 'Direct peer-to-peer file transfers over local Wi-Fi using QR-code WebRTC pairing.',
    category: 'Files & Media',
    accent: 'sky',
    offline: 'hybrid',
    milestone: 7,
    status: 'active',
    route: '/drop',
  },
  {
    id: 'media-hub',
    name: 'Media Hub',
    description: 'Play local audio, video, and music, plus save podcast episodes for offline listening.',
    category: 'Files & Media',
    accent: 'rose',
    offline: 'hybrid',
    milestone: 8,
    status: 'planned',
  },
  {
    id: 'voice',
    name: 'Voice Recorder & Transcription',
    description: 'Record audio notes offline, with optional transcription when supported.',
    category: 'Utilities',
    accent: 'rose',
    offline: 'hybrid',
    milestone: 8,
    status: 'planned',
  },
  {
    id: 'read-later',
    name: 'Read-It-Later Library',
    description: 'Save articles and pasted text for distraction-free offline reading and TTS audio.',
    category: 'Learning & News',
    accent: 'lavender',
    offline: 'hybrid',
    milestone: 9,
    status: 'active',
    route: '/library',
  },
  {
    id: 'books',
    name: 'Books & Learning',
    description: 'Discover legally free Project Gutenberg books and keep your saved bookshelf offline.',
    category: 'Learning & News',
    accent: 'honey',
    offline: 'hybrid',
    milestone: 9,
    status: 'active',
    route: '/library',
  },
  {
    id: 'news',
    name: 'World & Tech News',
    description: 'Follow open RSS feeds with readable summaries and optional built-in audio narration.',
    category: 'Learning & News',
    accent: 'terracotta',
    offline: 'hybrid',
    milestone: 9,
    status: 'active',
    route: '/library',
  },
  {
    id: 'study',
    name: 'Study & Research Assistant',
    description: 'Local notes, spaced-repetition flashcards, Pomodoro focus timer, and fast search.',
    category: 'Learning & News',
    accent: 'lavender',
    offline: 'offline',
    milestone: 10,
    status: 'planned',
  },
  {
    id: 'translation',
    name: 'Translation Hub',
    description: 'Practical text translation with clear notes on free-tier and offline options.',
    category: 'Utilities',
    accent: 'sky',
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
