/**
 * ANIMA — moteur de langage au format « compatible OpenAI » (Gemini par défaut ; Mistral,
 * Groq, OpenRouter ou un modèle hébergé par AULIA en changeant seulement l'adresse, la clé
 * et le modèle). Même moteur que l'agent du site aulia-holding.com.
 *
 * Variables : ANIMA_LLM_API_KEY, ANIMA_LLM_BASE_URL, ANIMA_LLM_MODEL, ANIMA_LLM_MODELS (renforts),
 *             ANIMA_LLM2_BASE_URL, ANIMA_LLM2_API_KEY, ANIMA_LLM2_MODEL (secours).
 * Si le modèle configuré ne répond pas, des modèles rapides de renfort sont interrogés en
 * parallèle et le premier qui répond est retenu tant qu'il répond.
 */
export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
export type ToolSpec = { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } };
export type ChatResult = { content: string; toolCalls: ToolCall[]; engine: string };

type Engine = { name: string; base: string; key: string; model: string };

const env = (name: string) => {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : undefined;
};
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai';
const GEMINI_RENFORTS = ['gemini-2.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'];

function engines(): Engine[] {
  const list: Engine[] = [];
  const key = env('ANIMA_LLM_API_KEY');
  if (key) list.push({ name: 'principal', base: (env('ANIMA_LLM_BASE_URL') ?? GEMINI).replace(/\/$/, ''), key, model: env('ANIMA_LLM_MODEL') ?? 'gemini-2.5-flash-lite' });
  const key2 = env('ANIMA_LLM2_API_KEY');
  const base2 = env('ANIMA_LLM2_BASE_URL');
  const model2 = env('ANIMA_LLM2_MODEL');
  if (key2 && base2 && model2) list.push({ name: 'secours', base: base2.replace(/\/$/, ''), key: key2, model: model2 });
  return list;
}

export const llmConfigured = () => engines().length > 0;

function candidates(): Engine[] {
  const [main, backup] = engines();
  const out: Engine[] = [];
  if (main) {
    out.push(main);
    if (main.base.includes('generativelanguage')) {
      const extra = (env('ANIMA_LLM_MODELS') ?? '').split(',').map((m) => m.trim()).filter(Boolean);
      for (const model of [...extra, ...GEMINI_RENFORTS]) if (!out.some((e) => e.model === model)) out.push({ ...main, name: 'renfort', model });
    }
  }
  if (backup) out.push(backup);
  return out;
}

async function callOnce(e: Engine, messages: ChatMessage[], tools: ToolSpec[], maxTokens: number, timeoutMs: number): Promise<ChatResult> {
  const res = await fetch(`${e.base}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${e.key}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ model: e.model, messages, ...(tools.length ? { tools, tool_choice: 'auto' } : {}), temperature: 0.2, max_tokens: maxTokens })
  });
  if (!res.ok) throw new Error(`${e.model} : HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[] };
  const msg = data.choices?.[0]?.message ?? {};
  return { content: (msg.content ?? '').trim(), toolCalls: msg.tool_calls ?? [], engine: `${e.name} · ${e.model}` };
}

let elected: Engine | null = null;

export async function chat(messages: ChatMessage[], tools: ToolSpec[], maxTokens = 900, timeoutMs = 20_000): Promise<ChatResult> {
  if (!engines().length) throw new Error('ANIMA : aucun moteur de langage configuré (ANIMA_LLM_API_KEY).');
  if (elected) {
    try {
      return await callOnce(elected, messages, tools, maxTokens, timeoutMs);
    } catch (err) {
      console.error('[ANIMA Flow llm] moteur retenu en échec :', String((err as Error)?.message ?? err).slice(0, 200));
      elected = null;
    }
  }
  try {
    return await Promise.any(
      candidates().map(async (e) => {
        const r = await callOnce(e, messages, tools, maxTokens, timeoutMs);
        if (!elected) elected = e;
        return r;
      })
    );
  } catch (agg) {
    const errs = (agg as AggregateError).errors ?? [agg];
    throw new Error(`aucun moteur n'a répondu : ${errs.map((x) => String((x as Error)?.message ?? x).slice(0, 120)).join(' | ')}`);
  }
}
