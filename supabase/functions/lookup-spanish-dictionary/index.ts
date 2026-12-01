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
          meaning: { type: "string", description: "Перевод значения на русский язык" },
          example: { type: "string", description: "Пример употребления на испанском языке" },
          exampleTranslation: { type: "string", description: "Перевод примера на русский язык" },
        },
        required: ["meaning", "example", "exampleTranslation"],
        additionalProperties: false,
      },
    },
  },
  required: ["meanings"],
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
          { role: "user", content: `Что значит ${word} в испанском? Давай мне все его значения и примеры употребления.` },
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
    if (!dictionary || !Array.isArray(dictionary.meanings)) {
      throw new Error("Invalid dictionary response");
    }
    return json(dictionary);
  } catch (error) {
    console.error("Dictionary lookup failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "Не удалось загрузить словарную справку. Попробуй ещё раз." }, 500);
  }
});
