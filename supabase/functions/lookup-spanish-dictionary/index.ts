const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const requestsByIp = new Map<string, { count: number; resetAt: number }>();
const limit = 30;
const windowMs = 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const dictionarySchema = {
  type: "object",
  properties: {
    meanings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          meaning: { type: "string" },
          explanation: { type: "string" },
          example: { type: "string" },
          exampleTranslation: { type: "string" },
        },
        required: ["meaning", "explanation", "example", "exampleTranslation"],
        additionalProperties: false,
      },
    },
    fixedExpressions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          fixedExpression: { type: "string" },
          translation: { type: "string" },
        },
        required: ["fixedExpression", "translation"],
        additionalProperties: false,
      },
    },
    synonyms: {
      type: "array",
      items: {
        type: "object",
        properties: {
          synonym: { type: "string" },
          translation: { type: "string" },
        },
        required: ["synonym", "translation"],
        additionalProperties: false,
      },
    },
  },
  required: ["meanings", "fixedExpressions", "synonyms"],
  additionalProperties: false,
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Используй POST-запрос." }, 405);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now();
  const bucket = requestsByIp.get(ip);
  if (bucket && bucket.resetAt > now && bucket.count >= limit) {
    return json({ error: "Лимит словарных запросов достигнут. Попробуй ещё раз через час." }, 429);
  }
  requestsByIp.set(ip, !bucket || bucket.resetAt <= now
    ? { count: 1, resetAt: now + windowMs }
    : { ...bucket, count: bucket.count + 1 });

  let word: string;
  try {
    const body = await request.json();
    word = typeof body?.word === "string" ? body.word.trim() : "";
  } catch {
    return json({ error: "Не удалось прочитать слово." }, 400);
  }
  if (!word || word.length > 80 || /[\r\n<>]/.test(word)) {
    return json({ error: "Введи испанское слово или выражение длиной до 80 символов." }, 400);
  }

  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!openAiKey) return json({ error: "Словарный сервис не настроен." }, 503);

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openAiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        response_format: {
          type: "json_schema",
          json_schema: { name: "spanish_dictionary", strict: true, schema: dictionarySchema },
        },
        messages: [
          {
            role: "system",
            content: `Ты — испанско-русский словарь современного испанского языка. На вход ты получаешь испанское слово или выражение.

Возвращай JSON со следующими полями:
- meanings — список наиболее распространённых значений в порядке частоты употребления. Каждое значение содержит meaning (перевод на русский), explanation (краткое объяснение значения), example (пример употребления на испанском), exampleTranslation (перевод примера на русский).
- fixedExpressions — список распространённых устойчивых выражений и словосочетаний. Каждый элемент содержит fixedExpression и translation.
- synonyms — список распространённых синонимов. Каждый элемент содержит synonym и translation.

Правила:
- Ориентируйся преимущественно на современный испанский язык Испании.
- Отдавай приоритет распространённым и разговорным значениям.
- Исключай редкие, устаревшие, узкоспециализированные и малораспространённые региональные значения.
- Используй короткие и естественные примеры уровня A1–B1.
- Объясняй значения кратко, понятно и по существу.
- Не дублируй значения.
- Не придумывай синонимы или устойчивые выражения.
- Если подходящих элементов нет, возвращай пустой массив.
- Возвращай строго JSON согласно заданной схеме.
- Не используй Markdown, HTML или дополнительный текст.`,
          },
          { role: "user", content: word },
        ],
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      console.error("Dictionary OpenAI request failed", response.status, result?.error?.type);
      return json({ error: "Не удалось загрузить словарную справку. Попробуй ещё раз." }, 502);
    }
    const choice = result?.choices?.[0];
    if (choice?.message?.refusal || choice?.finish_reason === "length") {
      return json({ error: "Не удалось подготовить словарную справку для этого выделения." }, 502);
    }
    const dictionary = typeof choice?.message?.content === "string"
      ? JSON.parse(choice.message.content)
      : null;
    if (!dictionary || !Array.isArray(dictionary.meanings) || !Array.isArray(dictionary.fixedExpressions) || !Array.isArray(dictionary.synonyms)) {
      throw new Error("Invalid dictionary response");
    }
    return json(dictionary);
  } catch (error) {
    console.error("Dictionary lookup failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "Не удалось загрузить словарную справку. Попробуй ещё раз." }, 500);
  }
});
