// A goal card's notes (T11): learnings, questions and thoughts linked to the goal, its pursuits or their tasks.
import { esc } from '../lib/html.js';
import { notesForGoal } from '../lib/notebook.js';
import { formatShort } from '../lib/format.js';
import { kindBadge } from './thoughts.js';

const SHOWN = 5;
const row = (n) => `<li data-note-id="${esc(n.id)}">${kindBadge(n)} <small class="muted">${esc(formatShort(n.date))}</small> ${esc(n.text)}</li>`;

export const goalNotes = (goal, notes, data) => {
  const mine = notesForGoal(notes, goal, data);
  if (!mine.length) return '';
  const more = mine.length > SHOWN ? `<li><button type="button" class="link" data-action="note-goal" data-link="goal:${esc(goal.id)}">All ${mine.length} in Notebook</button></li>` : '';
  return `<details class="gc-notes" open><summary>Notes (${mine.length})</summary><ul>${mine.slice(0, SHOWN).map(row).join('')}${more}</ul></details>`;
};
