// Pancha Pakshi (the Tamil five-bird timing, its tables as Drik Panchang prints them) and Gowri panchangam (eight day
// and eight night parts by weekday): the tables.

/** the birds' friends and enemies, by paksha */
export const BIRD_REL: Record<string, Record<string, { friends: string[]; enemies: string[] }>> = {
  shukla: {
    Vulture: { friends: ['Peacock', 'Owl'], enemies: ['Crow', 'Cock'] },
    Owl: { friends: ['Vulture', 'Crow'], enemies: ['Cock', 'Peacock'] },
    Crow: { friends: ['Cock', 'Owl'], enemies: ['Vulture', 'Peacock'] },
    Cock: { friends: ['Owl', 'Peacock'], enemies: ['Vulture', 'Crow'] },
    Peacock: { friends: ['Vulture', 'Cock'], enemies: ['Owl', 'Crow'] },
  },
  krishna: {
    Peacock: { friends: ['Vulture', 'Cock'], enemies: ['Owl', 'Crow'] },
    Cock: { friends: ['Owl', 'Peacock'], enemies: ['Vulture', 'Crow'] },
    Crow: { friends: ['Cock', 'Owl'], enemies: ['Vulture', 'Peacock'] },
    Owl: { friends: ['Vulture', 'Crow'], enemies: ['Cock', 'Peacock'] },
    Vulture: { friends: ['Peacock', 'Owl'], enemies: ['Crow', 'Cock'] },
  },
};

/** one half (day or night) of a paksha: the birds' order in each yama, the cycle of activities and their nominal
 * minutes in a 144-minute yama, and for each weekday (Sun..Sat) the index in the cycle of the first bird's activity
 * in the first yama */
export interface PakshiHalf {
  birds: string[];
  acts: string[];
  mins: number[];
  start: number[];
}
export const PP: Record<string, Record<string, PakshiHalf>> = {
  krishna: {
    day: {
      birds: ['Peacock', 'Crow', 'Vulture', 'Cock', 'Owl'],
      acts: ['Sleeping', 'Ruling', 'Walking', 'Eating', 'Weakest'],
      mins: [12, 18, 36, 48, 30],
      start: [0, 3, 0, 2, 4, 1, 3],
    },
    night: {
      birds: ['Peacock', 'Cock', 'Crow', 'Owl', 'Vulture'],
      acts: ['Sleeping', 'Walking', 'Weakest', 'Ruling', 'Eating'],
      mins: [18, 42, 24, 18, 42],
      start: [0, 3, 0, 1, 2, 4, 3],
    },
  },
  shukla: {
    day: {
      birds: ['Peacock', 'Vulture', 'Owl', 'Crow', 'Cock'],
      acts: ['Weakest', 'Eating', 'Walking', 'Ruling', 'Sleeping'],
      mins: [12, 30, 36, 48, 18],
      start: [0, 4, 0, 4, 3, 2, 1],
    },
    night: {
      birds: ['Peacock', 'Cock', 'Crow', 'Owl', 'Vulture'],
      acts: ['Walking', 'Sleeping', 'Eating', 'Ruling', 'Weakest'],
      mins: [30, 24, 30, 24, 36],
      start: [0, 1, 0, 1, 2, 3, 4],
    },
  },
};

/** key → [name, good or bad, use] */
export const GOWRI_NAMES: Record<string, [string, string, string]> = {
  Uthi: ['Udhayam', 'good', 'beginnings, rising'],
  Amirdha: ['Amirtham', 'good', 'the best: all work'],
  Rogam: ['Rogam', 'bad', 'illness — avoid'],
  Laabam: ['Laabam', 'good', 'gains, profit'],
  Dhanam: ['Dhanam', 'good', 'wealth'],
  Sugam: ['Sugam', 'good', 'comfort, happiness'],
  Soram: ['Sooram', 'bad', 'theft, loss — avoid'],
  Visham: ['Visham', 'bad', 'poison — avoid'],
};
/** by weekday (Sun..Sat), the eight parts of the day and of the night */
export const GOWRI: Record<string, string[][]> = {
  day: [
    ['Uthi', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam', 'Sugam', 'Soram', 'Visham'],
    ['Amirdha', 'Visham', 'Rogam', 'Laabam', 'Dhanam', 'Sugam', 'Soram', 'Uthi'],
    ['Rogam', 'Laabam', 'Dhanam', 'Sugam', 'Soram', 'Uthi', 'Visham', 'Amirdha'],
    ['Laabam', 'Dhanam', 'Sugam', 'Soram', 'Visham', 'Uthi', 'Amirdha', 'Rogam'],
    ['Dhanam', 'Sugam', 'Soram', 'Uthi', 'Amirdha', 'Visham', 'Rogam', 'Laabam'],
    ['Sugam', 'Soram', 'Uthi', 'Visham', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam'],
    ['Soram', 'Uthi', 'Visham', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam', 'Sugam'],
  ],
  night: [
    ['Dhanam', 'Sugam', 'Soram', 'Visham', 'Uthi', 'Amirdha', 'Rogam', 'Laabam'],
    ['Sugam', 'Soram', 'Uthi', 'Amirdha', 'Visham', 'Rogam', 'Laabam', 'Dhanam'],
    ['Soram', 'Uthi', 'Visham', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam', 'Sugam'],
    ['Uthi', 'Amirdha', 'Rogam', 'Laabam', 'Dhanam', 'Sugam', 'Soram', 'Visham'],
    ['Amirdha', 'Visham', 'Rogam', 'Laabam', 'Dhanam', 'Sugam', 'Soram', 'Uthi'],
    ['Rogam', 'Laabam', 'Dhanam', 'Sugam', 'Soram', 'Uthi', 'Visham', 'Amirdha'],
    ['Laabam', 'Dhanam', 'Sugam', 'Soram', 'Uthi', 'Visham', 'Amirdha', 'Rogam'],
  ],
};
