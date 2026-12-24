export type RebootCategory =
  | 'Learning'
  | 'Sketching'
  | 'Cooking'
  | 'Walking'
  | 'Exercise'
  | 'Creative'
  | 'Photography'
  | 'Puzzles'
  | 'Journaling';

export interface RebootIdea {
  id: string;
  category: RebootCategory;
  title: string;
  prompt: string;
  minutes: number;
}

export const REBOOT_CATEGORIES: RebootCategory[] = [
  'Learning',
  'Sketching',
  'Cooking',
  'Walking',
  'Exercise',
  'Creative',
  'Photography',
  'Puzzles',
  'Journaling',
];

export const REBOOT_IDEAS: RebootIdea[] = [
  {
    id: 'learn-1',
    category: 'Learning',
    title: 'Teach Yourself One Word or Fact',
    prompt: 'Pick one concept you have been curious about and explain it in three simple sentences.',
    minutes: 10,
  },
  {
    id: 'learn-2',
    category: 'Learning',
    title: 'Read Five Calm Pages',
    prompt: 'Open a book or article you already saved and read without switching tabs.',
    minutes: 15,
  },
  {
    id: 'sketch-1',
    category: 'Sketching',
    title: 'Blind Contour Mug',
    prompt: 'Look at a cup or object nearby and draw it in the Sketch Pad without lifting your pen.',
    minutes: 5,
  },
  {
    id: 'sketch-2',
    category: 'Sketching',
    title: 'Cozy Window View',
    prompt: 'Sketch just the shapes and light outside your window using 2 or 3 warm colors.',
    minutes: 15,
  },
  {
    id: 'cook-1',
    category: 'Cooking',
    title: 'Three-Ingredient Snack',
    prompt: 'Make a simple, comforting snack using three ingredients already in your kitchen.',
    minutes: 10,
  },
  {
    id: 'cook-2',
    category: 'Cooking',
    title: 'Prep a Warm Drink Mindfully',
    prompt: 'Brew tea, coffee, or warm spiced milk slowly without checking your phone.',
    minutes: 5,
  },
  {
    id: 'walk-1',
    category: 'Walking',
    title: 'Color Walk',
    prompt: 'Step outside for a short walk and spot five things that are sage green or warm terracotta.',
    minutes: 15,
  },
  {
    id: 'walk-2',
    category: 'Walking',
    title: 'Leave-the-Phone Stroll',
    prompt: 'Take a gentle walk around the block focusing only on sounds and breeze.',
    minutes: 10,
  },
  {
    id: 'ex-1',
    category: 'Exercise',
    title: 'Shoulder & Neck Unwind',
    prompt: 'Do slow shoulder rolls, gentle side stretches, and 10 deep breaths away from screens.',
    minutes: 5,
  },
  {
    id: 'ex-2',
    category: 'Exercise',
    title: 'Mini Energy Set',
    prompt: 'Try 10 squats, 10 wall or floor push-ups, and a 30-second plank at an easy pace.',
    minutes: 10,
  },
  {
    id: 'create-1',
    category: 'Creative',
    title: 'Six-Word Story',
    prompt: 'Write a tiny complete story in exactly six words inside the Journal tab.',
    minutes: 5,
  },
  {
    id: 'create-2',
    category: 'Creative',
    title: 'Tidy One Tiny Corner',
    prompt: 'Clear and rearrange one small surface (desk corner, shelf, or drawer) to look inviting.',
    minutes: 10,
  },
  {
    id: 'photo-1',
    category: 'Photography',
    title: 'Soft Light Study',
    prompt: 'Find one spot where daylight hits a texture (leaf, fabric, wood) and take a calm photo.',
    minutes: 10,
  },
  {
    id: 'photo-2',
    category: 'Photography',
    title: 'Three Close-Ups',
    prompt: 'Take three macro photos of everyday objects from an angle you never normally notice.',
    minutes: 10,
  },
  {
    id: 'puzzle-1',
    category: 'Puzzles',
    title: 'Play a Round of Memory Match',
    prompt: 'Switch to the Mini Puzzle tab and clear all 6 pairs in as few moves as you can.',
    minutes: 5,
  },
  {
    id: 'journal-1',
    category: 'Journaling',
    title: 'Three Small Gratitudes',
    prompt: 'Open the Journal tab and list three ordinary things that went okay today.',
    minutes: 5,
  },
  {
    id: 'journal-2',
    category: 'Journaling',
    title: 'Brain Dump Reset',
    prompt: 'Write out every circling thought onto a private local note so your mind can rest.',
    minutes: 10,
  },
];

export function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}
