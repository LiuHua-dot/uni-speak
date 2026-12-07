/* OpenAI 兼容的对话接口。Key 只存在这台浏览器里，请求直接从浏览器发出去。 */

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface Provider {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  hint?: string;
}

export const PROVIDERS: Provider[] = [
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hint: '便宜，中文好，适合口语陪练' },
  { id: 'zhipu', name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', hint: 'glm-4-flash 有免费额度' },
  { id: 'moonshot', name: '月之暗面 Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { id: 'dashscope', name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'custom', name: '自定义（OpenAI 兼容）', baseUrl: '', model: '' },
];

const STORE_KEY = 'unispeak.ai.v1';

export function loadAiConfig(): AiConfig | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AiConfig;
    if (!parsed?.baseUrl || !parsed?.apiKey || !parsed?.model) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAiConfig(config: AiConfig | null): void {
  if (!config) {
    localStorage.removeItem(STORE_KEY);
    return;
  }
  localStorage.setItem(STORE_KEY, JSON.stringify(config));
}

export function aiReady(): boolean {
  return loadAiConfig() !== null;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function endpoint(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

function explain(status: number, body: string): string {
  if (status === 401 || status === 403) return 'API Key 不对，或者没有这个模型的权限';
  if (status === 429) return '请求太频繁，等几秒再试';
  if (status === 404) return '接口地址不对，检查是不是漏了 /v1';
  if (status >= 500) return '服务商那边出错了，稍后再试';
  const brief = body.replace(/\s+/g, ' ').slice(0, 120);
  return brief || `请求失败（${status}）`;
}

export async function chat(
  messages: ChatMessage[],
  options: { json?: boolean; temperature?: number; maxTokens?: number; signal?: AbortSignal } = {},
): Promise<string> {
  const config = loadAiConfig();
  if (!config) throw new Error('还没配置 AI');

  let response: Response;
  try {
    response = await fetch(endpoint(config.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 700,
        stream: false,
        ...(options.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new Error('连不上 AI 服务：网络不通，或者服务商不允许浏览器直接调用（跨域）');
  }

  const text = await response.text();
  if (!response.ok) throw new Error(explain(response.status, text));

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('服务商返回的不是 JSON，检查接口地址');
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('返回里没有内容，换一个模型试试');
  return content;
}

export async function chatJson<T>(messages: ChatMessage[], options = {}): Promise<T> {
  const raw = await chat(messages, { ...options, json: true });
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error('AI 返回的格式看不懂，再试一次');
  }
}

export async function testConnection(): Promise<string> {
  const reply = await chat(
    [
      { role: 'system', content: '你是一个连通性测试助手，只回答一个词。' },
      { role: 'user', content: '请回复：OK' },
    ],
    { maxTokens: 10, temperature: 0 },
  );
  return reply.trim().slice(0, 40);
}
