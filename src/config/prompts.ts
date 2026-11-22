export interface DailyPrompt {
  id: string;
  interestId: string;
  text: string;
}

export const PROMPTS: DailyPrompt[] = [
  // General
  { id: 'gen-1', interestId: 'general', text: 'What is one moment from today you want to hold onto?' },
  { id: 'gen-2', interestId: 'general', text: 'What surprised you or brought an unexpected smile today?' },
  { id: 'gen-3', interestId: 'general', text: 'Describe today in three words.' },
  { id: 'gen-4', interestId: 'general', text: 'Who made your day a little lighter today?' },
  { id: 'gen-5', interestId: 'general', text: 'What made you feel truly present today?' },

  // Trips
  { id: 'trip-1', interestId: 'trips', text: 'Where did your feet take you today?' },
  { id: 'trip-2', interestId: 'trips', text: 'What was the most striking view, scent, or sound today?' },
  { id: 'trip-3', interestId: 'trips', text: 'A taste, a street corner, or a detour worth remembering?' },

  // Love story
  { id: 'love-1', interestId: 'love_story', text: 'What small gesture of love felt meaningful today?' },
  { id: 'love-2', interestId: 'love_story', text: 'What made you laugh or smile together today?' },
  { id: 'love-3', interestId: 'love_story', text: 'A quiet, sweet glance or conversation you shared today?' },

  // Family
  { id: 'fam-1', interestId: 'family', text: 'What felt warm or comforting about family today?' },
  { id: 'fam-2', interestId: 'family', text: 'A story told, a shared meal, or a silly moment with family?' },

  // My journey
  { id: 'jour-1', interestId: 'my_journey', text: 'What did today teach you about yourself?' },
  { id: 'jour-2', interestId: 'my_journey', text: 'How did you show up for yourself today?' },
  { id: 'jour-3', interestId: 'my_journey', text: 'A thought or realization you want your future self to read?' },

  // Daily life
  { id: 'daily-1', interestId: 'daily_life', text: 'What was your favorite cup of coffee, meal, or pause today?' },
  { id: 'daily-2', interestId: 'daily_life', text: 'A cozy corner or simple ordinary routine that felt good?' },
  { id: 'daily-3', interestId: 'daily_life', text: 'The weather, your morning light, or an evening calm?' },

  // Goals
  { id: 'goal-1', interestId: 'goals', text: 'What is one small step you took toward what matters today?' },
  { id: 'goal-2', interestId: 'goals', text: 'What challenged your focus today, and how did you meet it?' },
  { id: 'goal-3', interestId: 'goals', text: 'Celebrate one small win or effort from today.' },

  // Friends
  { id: 'fri-1', interestId: 'friends', text: 'An inside joke, voice note, or catch-up that sparked joy today?' },
  { id: 'fri-2', interestId: 'friends', text: 'What made you grateful for your friendship circle today?' },

  // Milestones
  { id: 'mile-1', interestId: 'milestones', text: 'What mark did today leave on your life’s timeline?' },
  { id: 'mile-2', interestId: 'milestones', text: 'A chapter beginning, ending, or quietly shifting today?' },
];

export function getDailyPrompt(interests: string[] = [], date: Date = new Date()): DailyPrompt {
  const filtered = PROMPTS.filter(
    (p) => p.interestId === 'general' || interests.includes(p.interestId),
  );
  const candidates = filtered.length > 0 ? filtered : PROMPTS;
  const dayOfYear = Math.floor(
    (date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24),
  );
  const index = Math.abs(dayOfYear) % candidates.length;
  return candidates[index];
}
