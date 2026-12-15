// Week focus and month goals.
import { isoWeek, monthKey, pad } from './dates.js';

export const goalKey = (period, key) => {
  if (period === 'month') return monthKey(key);
  const { year, week } = isoWeek(key);
  return `${year}-W${pad(week)}`;
};

export const newGoal = ({ period, key, title }, now, id) => ({
  id, period, key, title: String(title).trim(), done: false, createdAt: now, updatedAt: now,
});

export const toggleGoal = (goal, now) => ({ ...goal, done: !goal.done, updatedAt: now });

export const goalsFor = (goals, period, dateKey) => {
  const key = goalKey(period, dateKey);
  return goals
    .filter((g) => g.period === period && g.key === key)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
};
