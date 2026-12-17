// Intake suite specs (T10, SPEC §7): 12 free-text goal lists (EN / 中文, vague, with links). Today is Wed 2026-12-16.
// expect.pursuits: one entry per goal, matched by a title keyword. Graded: kind; effort within ±25% where the text states hours;
// deadline where the text gives one (null where it gives none: never invented); every link verbatim; nothing invented or dropped.
export const TODAY = '2026-12-16';
const E = (match, kind, extra = {}) => ({ match, kind, ...extra });
// Accepted readings (Snow, T10 checkpoint 2026-12-16): "before Christmas" is 12-24 or 12-25; practice-like goals are skill or practice.
const XMAS = ['2026-12-24', '2026-12-25'];
const SKILL = ['skill', 'practice'];

export const SPECS = [
  { id: 'i01-one-book', text: 'Read "Designing Data-Intensive Applications" chapters 1-3 by Dec 31, about 9 hours.',
    expect: [E(['ddia', 'data-intensive', 'designing'], 'book', { effortHours: 9, deadline: '2026-12-31' })] },
  { id: 'i02-two-goals', text: '1. Finish the fast.ai course lesson 1-2 (6h) by 2027-01-10\n2. Run three times a week, 30 minutes each, no deadline',
    expect: [E(['fast.ai', 'fastai', 'lesson'], 'course', { effortHours: 6, deadline: '2027-01-10' }), E(['run'], 'practice', { deadline: null })] },
  { id: 'i03-links', text: 'Watch https://www.youtube.com/watch?v=kCc8FmEb1nY (2h) and read https://dataintensive.net/ chapter 1 (3h) before Christmas.',
    expect: [E(['watch', 'video', 'gpt', 'youtube'], 'video', { effortHours: 2, deadline: XMAS, links: ['https://www.youtube.com/watch?v=kCc8FmEb1nY'] }),
      E(['read', 'chapter', 'ddia', 'dataintensive'], 'book', { effortHours: 3, deadline: XMAS, links: ['https://dataintensive.net/'] })] },
  { id: 'i04-chinese', text: '月底前读完《深入理解计算机系统》第3章，大概6小时。',
    expect: [E(['深入理解计算机系统', '第3章', 'csapp'], 'book', { effortHours: 6, deadline: '2026-12-31' })] },
  { id: 'i05-chinese-two', text: '1. 下周五前做完 SQL 窗口函数练习（4小时）\n2. 每天练字 20 分钟，没有截止日期',
    expect: [E(['sql', '窗口函数'], SKILL, { effortHours: 4, deadline: '2026-12-25' }), E(['练字'], 'practice', { deadline: null })] },
  { id: 'i06-vague', text: 'get better at public speaking', expect: [E(['speak', 'speaking', 'talk'], SKILL, { deadline: null })] },
  { id: 'i07-project', text: 'Build a small RAG demo with an eval harness by 2027-01-31. Repo: https://github.com/example/rag-demo',
    expect: [E(['rag'], 'project', { deadline: '2027-01-31', links: ['https://github.com/example/rag-demo'] })] },
  { id: 'i08-mixed', text: 'This week: 复习 Python asyncio (3h) by Friday; also watch Karpathy makemore part 1 https://youtu.be/PaCmpygFfXo',
    expect: [E(['asyncio'], SKILL, { effortHours: 3, deadline: '2026-12-18' }), E(['makemore', 'karpathy'], 'video', { deadline: null, links: ['https://youtu.be/PaCmpygFfXo'] })] },
  { id: 'i09-three-kinds', text: '- Course: Stanford CS229 lecture 1-2, 4 hours, by Jan 5 2027\n- Book: Atomic Habits, 5 hours\n- Practice guitar 1 hour a day until the end of December',
    expect: [E(['cs229', 'stanford'], 'course', { effortHours: 4, deadline: '2027-01-05' }), E(['atomic habits'], 'book', { effortHours: 5, deadline: null }),
      E(['guitar'], 'practice', { deadline: '2026-12-31' })] },
  { id: 'i10-url-with-query', text: 'Finish the tutorial at https://docs.python.org/3/tutorial/index.html?highlight=class#more (3h) by 2026-12-20',
    expect: [E(['tutorial', 'python'], 'course', { effortHours: 3, deadline: '2026-12-20', links: ['https://docs.python.org/3/tutorial/index.html?highlight=class#more'] })] },
  { id: 'i11-no-links-to-invent', text: 'Learn Rust ownership basics, about 8 hours, by January 15 2027.',
    expect: [E(['rust'], 'skill', { effortHours: 8, deadline: '2027-01-15', links: [] })] },
  { id: 'i12-chinese-links', text: '看完李沐的《动手学深度学习》第2章 https://zh.d2l.ai/chapter_preliminaries/index.html ，大约5小时，1月10日前',
    expect: [E(['动手学深度学习', 'd2l', '第2章'], 'book', { effortHours: 5, deadline: '2027-01-10', links: ['https://zh.d2l.ai/chapter_preliminaries/index.html'] })] },
  { id: 'i13-daily-habits-mix', text: '1. Finish watching https://www.youtube.com/watch?v=7_kbBlaCQ9k by Dec 18th\n2. Every day read 《万万没想到》 30 min\n3. 每日百词斩',
    expect: [
      E(['youtube', '7_kbblacq9k', '视频', 'watch'], 'video', { scheduleType: 'one_off', deadline: '2026-12-18', links: ['https://www.youtube.com/watch?v=7_kbBlaCQ9k'] }),
      E(['万万没想到', 'read', '阅读'], ['book', 'practice'], { scheduleType: 'recurring', cadence: 'daily', sessionMinutes: 30, deadline: null }),
      E(['百词斩'], 'practice', { scheduleType: 'recurring', cadence: 'daily', deadline: null }),
    ] },
  { id: 'i14-weekly-weekdays-habits', text: '1. Weekdays: review flashcards 30 min\n2. Gym 3 times a week, 45 min each\n3. Finish SQL book (4h) by Dec 24',
    expect: [
      E(['flashcard', 'card'], SKILL, { scheduleType: 'recurring', cadence: 'weekdays', sessionMinutes: 30, deadline: null }),
      E(['gym', 'workout'], ['practice', 'other'], { scheduleType: 'recurring', cadence: 'weekly', sessionMinutes: 45, deadline: null }),
      E(['sql'], 'book', { scheduleType: 'one_off', effortHours: 4, deadline: '2026-12-24' }),
    ] },
];
