// Example week, generated only when the person clicks "Load example week".
import { addDays, startOfWeek, fromKey } from './dates.js';
import { newItem } from './model.js';
import { newNote } from './notes.js';

const TASKS = [
  [0, 8, 'growth', 'Plan the week and pick 3 priorities', true],
  [0, 9, 'work', 'Deep work: draft the evaluation report', true, 0, null, 3],
  [0, 18, 'health', '30-minute run', true],
  [1, 10, 'work', 'Review open pull requests', true],
  [1, 13, 'life', 'Lunch away from the desk', true],
  [2, 9, 'work', 'Prototype the prompt-routing idea', false, 1, 'Ran out of time', 2],
  [2, 14, 'work', '1:1 with manager', false],
  [2, 20, 'growth', 'Read one paper on retrieval evals', false, 1, 'Low energy'],
  [3, 7, 'health', 'Gym: strength session', false],
  [3, 19, 'life', 'Call parents', false],
  [4, 11, 'work', 'Write the design doc outline', false],
  [4, 17, 'growth', 'Weekly review', false],
  [5, null, 'life', 'Grocery run', false],
  [6, 10, 'health', 'Long walk, no phone', false, 0, null, 2],
];
const INBOX = [['growth', 'Write a blog post on agent skills'], ['life', 'Book dentist appointment']];
const NOTES = [
  [0, 21, 3, 'Morning felt scattered until I wrote down the 3 priorities. Do that first every day. #focus'],
  [1, 22, 2, 'Deferred the paper again. I keep scheduling reading at night when I am tired. Try mornings? #energy #learning'],
  [2, 12, 4, 'Prompt-routing idea: route by task type before model choice. Sketch it tomorrow. #ideas'],
];

const stamp = (key, hour) => { const d = fromKey(key); d.setHours(hour); return d.toISOString(); };

const toItem = (mon, today, now, makeId) => ([day, slot, category, title, done, deferDays, reason, hours]) => {
  const date = addDays(mon, day);
  const item = newItem({ title, date, slot, hours, category, sample: true }, now, makeId('item'));
  const isDone = done && date <= today;
  const defers = deferDays
    ? [{ at: now, fromDate: addDays(date, -deferDays), fromSlot: slot, toDate: date, reason }]
    : [];
  return { ...item, status: isDone ? 'done' : 'open', doneAt: isDone ? now : null, defers };
};

export const exampleData = (today, now, makeId) => {
  const mon = startOfWeek(today);
  const items = [
    ...TASKS.map(toItem(mon, today, now, makeId)),
    ...INBOX.map(([category, title]) => newItem({ title, category, sample: true }, now, makeId('item'))),
  ];
  const notes = NOTES
    .map(([day, hour, mood, text]) => ({ date: addDays(mon, day), hour, mood, text }))
    .filter((n) => n.date <= today)
    .map((n) => ({ ...newNote(n, stamp(n.date, n.hour), makeId('note')), sample: true }));
  return { items, notes };
};
