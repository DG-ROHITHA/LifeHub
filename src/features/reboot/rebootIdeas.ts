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

export interface RebootResource {
  label: string;
  url: string;
  note: string;
}

export type RebootInAppAction = 'sketch' | 'journal' | 'puzzle';

export interface RebootIdea {
  id: string;
  category: RebootCategory;
  title: string;
  hook: string;
  steps: string[];
  minutes: number;
  resources: RebootResource[];
  inAppAction?: {
    tab: RebootInAppAction;
    label: string;
  };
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
  // --- LEARNING ---
  {
    id: 'learn-wiki-rabbit-hole',
    category: 'Learning',
    title: 'Take a 10-Minute Wikipedia Curiosity Detour',
    hook: 'Way more satisfying than endless feeds — follow one weird fact until you actually learn something new.',
    steps: [
      'Open a random Wikipedia article below.',
      'Click 2–3 blue links that genuinely spark your curiosity.',
      'Save one cool takeaway in your local Journal.',
    ],
    minutes: 10,
    resources: [
      {
        label: 'Random Wikipedia Article',
        url: 'https://en.wikipedia.org/wiki/Special:Random',
        note: 'One completely random topic every click',
      },
      {
        label: 'NASA Astronomy Picture of the Day',
        url: 'https://apod.nasa.gov/apod/astropix.html',
        note: 'A new breathtaking space photo + short explanation daily',
      },
    ],
    inAppAction: { tab: 'journal', label: 'Write your takeaway' },
  },
  {
    id: 'learn-free-short-story',
    category: 'Learning',
    title: 'Read One Classic Short Story (Free & Ad-Free)',
    hook: 'Instead of scrolling hot takes, read a story that has delighted people for over a hundred years.',
    steps: [
      'Pick a beautifully formatted public-domain book from Standard Ebooks.',
      'Read just the opening chapter or one short story.',
      'Stop as soon as your timer ends — or keep going if hooked!',
    ],
    minutes: 15,
    resources: [
      {
        label: 'Standard Ebooks (Free & Beautiful)',
        url: 'https://standardebooks.org/ebooks',
        note: 'Legally free, clean typography, zero ads',
      },
      {
        label: 'Project Gutenberg Top 100',
        url: 'https://www.gutenberg.org/browse/scores/top',
        note: 'Most popular free classic books right now',
      },
    ],
  },
  {
    id: 'learn-museum-walk',
    category: 'Learning',
    title: 'Explore One Famous Painting Up Close',
    hook: 'Zoom into real brushstrokes from museums around the world without leaving your chair.',
    steps: [
      'Open Google Arts & Culture below.',
      'Pick any artwork whose colors catch your eye.',
      'Zoom in and notice 3 tiny details you would miss at a glance.',
    ],
    minutes: 10,
    resources: [
      {
        label: 'Google Arts & Culture',
        url: 'https://artsandculture.google.com/explore',
        note: 'Free high-res museum collections & stories',
      },
      {
        label: 'Open Culture Free Courses',
        url: 'https://www.openculture.com/freeonlinecourses',
        note: 'Huge index of free university mini-lectures',
      },
    ],
  },

  // --- SKETCHING ---
  {
    id: 'sketch-blind-contour',
    category: 'Sketching',
    title: 'Try a "No-Peeking" Mug Sketch',
    hook: 'The goal is funny, wobbly, relaxed lines — zero pressure to look like a real artist.',
    steps: [
      'Put a mug, plant, or pair of glasses in front of you.',
      'Open the Sketch Pad right here and draw without looking at the screen.',
      'Look down and laugh at the result — try a second one in terracotta!',
    ],
    minutes: 5,
    resources: [
      {
        label: 'Drawabox (Free Beginner Lessons)',
        url: 'https://drawabox.com/lesson/0',
        note: 'Friendly step-by-step free drawing fundamentals',
      },
      {
        label: 'Line of Action (Free Reference Timer)',
        url: 'https://line-of-action.com/',
        note: 'Free timed photo prompts for sketching animals & objects',
      },
    ],
    inAppAction: { tab: 'sketch', label: 'Open Sketch Pad' },
  },
  {
    id: 'sketch-cozy-palette',
    category: 'Sketching',
    title: 'Doodle a Cozy Window View in 3 Colors',
    hook: 'Restricting yourself to just 3 warm colors makes any simple doodle look intentional and calm.',
    steps: [
      'Open the built-in Sketch Pad and pick sage, honey, and espresso.',
      'Block out just the big shapes outside your window (sky, roof, tree).',
      'Save your sketch as a PNG if you like it!',
    ],
    minutes: 15,
    resources: [
      {
        label: 'Quick, Draw! by Google',
        url: 'https://quickdraw.withgoogle.com/',
        note: 'Playful 20-second doodle prompts',
      },
    ],
    inAppAction: { tab: 'sketch', label: 'Start Drawing' },
  },

  // --- COOKING ---
  {
    id: 'cook-fridge-surprise',
    category: 'Cooking',
    title: 'What Can I Make With What Is Already in My Fridge?',
    hook: 'Skip ordering out — punch in 3 ingredients you already have and discover a real recipe.',
    steps: [
      'Peek in your kitchen and grab 2–3 random ingredients.',
      'Open SuperCook or Budget Bytes below for instant cozy ideas.',
      'Make a tiny snack or warm bowl and eat it away from screens.',
    ],
    minutes: 15,
    resources: [
      {
        label: 'SuperCook (Search by Fridge Ingredients)',
        url: 'https://www.supercook.com/',
        note: 'Matches free recipes to whatever you already own',
      },
      {
        label: 'Budget Bytes Quick Meals',
        url: 'https://www.budgetbytes.com/category/recipes/quick/',
        note: 'Simple step-by-step photos with affordable ingredients',
      },
    ],
  },
  {
    id: 'cook-comfort-drink',
    category: 'Cooking',
    title: 'Try a Café-Style Drink at Home',
    hook: 'Turning a plain 5-minute break into a tiny tea/coffee ritual instantly resets your mood.',
    steps: [
      'Warm milk or water on the stove (or kettle).',
      'Try adding a pinch of cinnamon, cardamom, ginger, or vanilla.',
      'Sip it by a window with zero phone scrolling.',
    ],
    minutes: 7,
    resources: [
      {
        label: 'BBC Good Food Warm Drinks',
        url: 'https://www.bbcgoodfood.com/recipes/collection/hot-drink-recipes',
        note: 'Chai, spiced cocoa, iced matcha & cozy drinks',
      },
    ],
  },

  // --- WALKING ---
  {
    id: 'walk-color-hunt',
    category: 'Walking',
    title: 'Take a "One-Color" Mini Walk',
    hook: 'Giving your brain a tiny game makes a boring 10-minute walk feel weirdly refreshing.',
    steps: [
      'Pick one color today (e.g., yellow, terracotta, or deep green).',
      'Walk for 10 minutes and silently spot 5 objects of that color.',
      'Optional: snap one photo of your favorite find.',
    ],
    minutes: 12,
    resources: [
      {
        label: 'AllTrails Nearby Walks',
        url: 'https://www.alltrails.com/',
        note: 'Find calm parks and short walking loops near you',
      },
    ],
  },

  // --- EXERCISE ---
  {
    id: 'exercise-desk-reset',
    category: 'Exercise',
    title: 'Follow a 5-Minute Neck & Back Unwind',
    hook: 'If you have been hunched over a phone or laptop, this feels like a literal superpower.',
    steps: [
      'Stand up and step two paces back from your chair.',
      'Try 5 slow shoulder rolls, gentle side stretches, and a chest opener.',
      'Finish with 5 deep box-breaths (4s in, 4s hold, 4s out, 4s hold).',
    ],
    minutes: 5,
    resources: [
      {
        label: 'DAREBEE (100% Free, No-Ad Workouts)',
        url: 'https://darebee.com/workouts.html',
        note: 'Visual illustrated bodyweight & stretch cards',
      },
      {
        label: 'NHS 10-Minute Desk Stretches',
        url: 'https://www.nhs.uk/live-well/exercise/flexibility-exercises/',
        note: 'Safe, beginner-friendly guided stretches',
      },
    ],
  },

  // --- CREATIVE ---
  {
    id: 'creative-six-word-story',
    category: 'Creative',
    title: 'Write a Complete Story in Exactly 6 Words',
    hook: 'Tiny creative constraint = instant fun. Try writing one that is funny, cozy, or mysterious.',
    steps: [
      'Example: "Left phone home. Found the sunset."',
      'Open your private Journal and write 3 six-word stories.',
      'Pick your favorite one to keep!',
    ],
    minutes: 5,
    resources: [
      {
        label: 'Six-Word Memoirs Inspiration',
        url: 'https://www.sixwordmemoirs.com/',
        note: 'See clever tiny stories from other readers',
      },
    ],
    inAppAction: { tab: 'journal', label: 'Open Journal' },
  },
  {
    id: 'creative-ambient-sound',
    category: 'Creative',
    title: 'Build Your Own Rain & Café Soundscape',
    hook: 'Give your ears something peaceful while you read, stretch, or clean one desk corner.',
    steps: [
      'Open A Soft Murmur or MyNoise below.',
      'Mix soft rain, gentle wind, and distant café hum.',
      'Set the timer here for 15 minutes and enjoy quiet focus.',
    ],
    minutes: 15,
    resources: [
      {
        label: 'A Soft Murmur',
        url: 'https://asoftmurmur.com/',
        note: 'Free minimal rain, thunder, wind & coffee shop mixer',
      },
      {
        label: 'myNoise Soundscapes',
        url: 'https://mynoise.net/',
        note: 'Rich customizable cozy ambient backgrounds',
      },
    ],
  },

  // --- PHOTOGRAPHY ---
  {
    id: 'photo-shadow-study',
    category: 'Photography',
    title: 'Hunt for One Interesting Shadow or Texture',
    hook: 'You do not need a fancy camera — great photography is just noticing light differently.',
    steps: [
      'Look for sunlight passing through blinds, leaves, or a glass of water.',
      'Take 3 shots from different angles (high, low, super close).',
      'Keep only your single favorite shot and delete the extras.',
    ],
    minutes: 10,
    resources: [
      {
        label: 'Unsplash Editorial Inspiration',
        url: 'https://unsplash.com/t/textures-patterns',
        note: 'Free mood & texture photo inspiration',
      },
      {
        label: 'Cambridge in Colour Tutorials',
        url: 'https://www.cambridgeincolour.com/tutorials.htm',
        note: 'Simple visual photography tips for beginners',
      },
    ],
  },

  // --- PUZZLES ---
  {
    id: 'puzzle-memory-or-daily',
    category: 'Puzzles',
    title: 'Play One Quick Brain-Teaser (Zero Doomscroll)',
    hook: 'Give your brain one clean, finishable puzzle with a real ending instead of an infinite feed.',
    steps: [
      'Play a calm round of Cozy Memory Match right inside LifeHub, OR',
      'Try one free daily logic/chess puzzle from the links below.',
      'Close the tab once you solve it — instant dopamine win!',
    ],
    minutes: 5,
    resources: [
      {
        label: 'Lichess Daily Chess Puzzle',
        url: 'https://lichess.org/training/daily',
        note: '100% free, open-source, zero ads',
      },
      {
        label: 'Simon Tatham Portable Puzzles',
        url: 'https://www.chiark.greenend.org.uk/~sgtatham/puzzles/',
        note: 'Classic minimalist logic puzzles (free & tiny)',
      },
    ],
    inAppAction: { tab: 'puzzle', label: 'Play Memory Match' },
  },

  // --- JOURNALING ---
  {
    id: 'journal-brain-dump',
    category: 'Journaling',
    title: 'Do a 3-Line "Clear My Head" Check-In',
    hook: 'No aesthetic diary needed — three honest lines instantly lighten mental clutter.',
    steps: [
      'Line 1: What is taking up the most space in my head right now?',
      'Line 2: One tiny thing that actually went okay today.',
      'Line 3: One gentle thing I will do next.',
    ],
    minutes: 5,
    resources: [
      {
        label: '750 Words Philosophy',
        url: 'https://www.reddit.com/r/Journaling/wiki/prompts/',
        note: 'Community journaling prompts when you feel stuck',
      },
    ],
    inAppAction: { tab: 'journal', label: 'Write 3 Lines Now' },
  },
];

export function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

/**
 * Picks a next idea index without repeating the current idea when there are multiple choices.
 */
export function pickNextIdeaId(
  ideas: readonly RebootIdea[],
  currentId: string | null,
  doneIds: ReadonlySet<string>,
): string | null {
  if (ideas.length === 0) return null;
  if (ideas.length === 1) return ideas[0].id;

  const unseen = ideas.filter((i) => !doneIds.has(i.id) && i.id !== currentId);
  const pool = unseen.length > 0 ? unseen : ideas.filter((i) => i.id !== currentId);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return pick ? pick.id : ideas[0].id;
}
