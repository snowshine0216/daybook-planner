// Contextual Chinese reflection prompts & critical-knowledge question bank (R7).
// Pure local bank: never saved into user answers, never sent to AI.
export const DEEP_STAGES = Object.freeze([
  {
    id: 'facts',
    title: '还原事实',
    prompt: '旁观者能看到什么？表面问题背后，真正需要解决的是什么？',
  },
  {
    id: 'feelings',
    title: '看见当时的自己',
    prompt: '身体有什么反应？我想反驳、退缩，还是急着给答案？当时想达到什么目标？哪些压力或遗漏影响了判断？',
  },
  {
    id: 'gap',
    title: '找到差距',
    prompt: '哪个事实与原先的假设冲突？只改变一个条件，哪个最可能改变结果？以前、书里或别的领域有类似例子吗？背后有什么共通规律？',
  },
  {
    id: 'revisedAssumption',
    title: '校正假设',
    prompt: '现在我认为，在什么条件下，什么做法更可能有效？下一次看见什么结果，才算有帮助？把具体动作写回「下一次」。',
  },
]);

export const TIP_GROUPS = Object.freeze([
  {
    id: 'judge',
    label: '判断问题',
    tips: [
      { id: 'golden-circle', name: '黄金思维圈', text: '先说为什么要做，再想怎么做，最后决定做什么。' },
      { id: 'pareto', name: '二八法则', text: '只能做好一个环节，哪个最影响结果？' },
    ],
  },
  {
    id: 'react',
    label: '观察反应',
    tips: [
      { id: 'green-light', name: '绿灯思维', text: '先把自己和观点分开。对方的意见里，哪一点值得试？' },
      { id: 'slow-fast', name: '以慢为快', text: '哪一步其实没想明白，值得慢下来？' },
    ],
  },
  {
    id: 'revise',
    label: '修正判断',
    tips: [
      { id: 'probability', name: '概率', text: '哪条新证据改变了你的把握？' },
      { id: 'systems', name: '系统思考', text: '谁的反应又影响了你？什么后果要过几天才看得到？' },
      { id: 'margin', name: '安全空间', text: '如果判断错了，给自己留什么余地？' },
    ],
  },
  {
    id: 'action',
    label: '把信息变成行动',
    tips: [
      { id: 'critical', name: '临界知识', text: '这个规律还适用于哪里？读完以后，哪一个动作会改变？' },
      { id: 'teach', name: '以教为学', text: '讲给朋友听，哪一句讲不清？带着这个问题回去读。' },
    ],
  },
  {
    id: 'practice',
    label: '练习和积累',
    tips: [
      { id: 'deliberate', name: '刻意练习', text: '换个场景，怎样再练一次？' },
      { id: 'compound', name: '复利', text: '今天留下什么，能让明天更容易？' },
      { id: 'evolution', name: '演化与试错', text: '能先做哪个小实验？根据什么决定保留还是调整？' },
    ],
  },
]);

/** @param {string} groupId @param {number} [index] */
export const tipFor = (groupId, index = 0) => {
  const group = TIP_GROUPS.find((g) => g.id === groupId) ?? TIP_GROUPS[0];
  const i = ((Number(index) || 0) % group.tips.length + group.tips.length) % group.tips.length;
  return { groupId: group.id, groupLabel: group.label, index: i, count: group.tips.length, ...group.tips[i] };
};
