// Coach tab DOM events (T12) → coach actions. Reads fields only.
export const coachHandlers = (coach) => ({
  'coach-apply': (d) => coach.apply(d.chat, d.turn),
  'coach-dismiss': (d) => coach.dismiss(d.chat, d.turn),
  'coach-undo': (d) => coach.undo(d.chat, d.turn),
  'coach-new': () => coach.newChat(),
});

// The message box empties only once the message is on its way; a failed send keeps it in the chat as the user turn.
export const coachForms = (coach) => ({
  'coach-form': (f) => {
    const input = f.elements.namedItem('text');
    const text = input.value;
    if (!text.trim()) return;
    input.value = '';
    coach.send(text, f.elements.namedItem('model').value);
  },
});

export const coachChange = (coach) => (el) => {
  if (el.dataset.coachChat === undefined || !el.value) return false;
  coach.openChat(el.value);
  return true;
};
