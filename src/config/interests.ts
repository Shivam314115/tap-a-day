export interface InterestItem {
  id: string;
  label: string;
  description: string;
  iconName: string;
}

export const CANONICAL_INTERESTS: InterestItem[] = [
  {
    id: 'trips',
    label: 'Trips',
    description: 'Travel adventures, road trips, and getaways',
    iconName: 'airplane-outline',
  },
  {
    id: 'love_story',
    label: 'Our love story',
    description: 'Dates, anniversaries, and little sweet moments together',
    iconName: 'heart-outline',
  },
  {
    id: 'family',
    label: 'Family',
    description: 'Gatherings, celebrations, and childhood memories',
    iconName: 'people-outline',
  },
  {
    id: 'my_journey',
    label: 'My journey',
    description: 'Personal reflections, learnings, and transitions',
    iconName: 'compass-outline',
  },
  {
    id: 'daily_life',
    label: 'Daily life',
    description: 'Quiet mornings, cooking, cozy evenings, and routine gems',
    iconName: 'cafe-outline',
  },
  {
    id: 'goals',
    label: 'Goals',
    description: 'Projects, fitness progress, and career leaps',
    iconName: 'flag-outline',
  },
  {
    id: 'friends',
    label: 'Friends',
    description: 'Late nights, inside jokes, and reunions',
    iconName: 'happy-outline',
  },
  {
    id: 'milestones',
    label: 'Milestones',
    description: 'Graduations, new homes, birthdays, and celebrations',
    iconName: 'trophy-outline',
  },
];
