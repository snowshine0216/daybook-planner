// Provider registry (the only place that knows provider URLs and key names). Both providers are OpenAI-compatible.
const DASHSCOPE_DEFAULT = 'https://dashscope.aliyuncs.com/compatible-mode/v1';

export const createRegistry = (env) => {
  const dashscope = `${env.DASHSCOPE_BASE_URL ?? DASHSCOPE_DEFAULT}/chat/completions`;
  return {
    'deepseek-flash': { provider: 'deepseek', url: 'https://api.deepseek.com/chat/completions', keyEnv: 'DEEPSEEK_API_KEY', model: 'deepseek-flash', extra: {} },
    'qwen3.8-flash': { provider: 'dashscope', url: dashscope, keyEnv: 'DASHSCOPE_API_KEY', model: 'qwen3.8-flash', extra: {} },
    'qwen-nothink': { provider: 'dashscope', url: dashscope, keyEnv: 'DASHSCOPE_API_KEY', model: 'qwen3.8-flash', extra: { enable_thinking: false } },
  };
};

export const keyStatus = (registry, env) => Object.entries(registry)
  .map(([id, p]) => ({ id, provider: p.provider, model: p.model, keyEnv: p.keyEnv, keyPresent: Boolean(env[p.keyEnv]) }));

export const authHeaders = (key) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' });

// Replay mode never sends a request anywhere, so every provider gets a placeholder key.
export const replayEnv = (registry, env) => ({ ...env, ...Object.fromEntries(Object.values(registry).map((p) => [p.keyEnv, 'replay'])) });
