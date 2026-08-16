const API_URL = "https://api.openai.com/v1/responses";

function extractText(data) {
  if (typeof data.output_text === "string") return data.output_text;
  const chunks = [];
  for (const item of data.output || []) {
    if (item.type === "message") {
      for (const c of item.content || []) {
        if (c.type === "output_text" && c.text) chunks.push(c.text);
      }
    }
  }
  return chunks.join("\n");
}

async function callOpenAI({ model, instructions, input, schema, useWeb = false, reasoning = "low" }) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY tanımlı değil.");

  const body = {
    model,
    reasoning: { effort: reasoning },
    instructions,
    input,
  };

  if (schema) {
    body.text = {
      format: {
        type: "json_schema",
        name: schema.name,
        strict: true,
        schema: schema.schema,
      },
    };
  }

  if (useWeb) {
    body.tools = [{ type: "web_search", search_context_size: "low" }];
    body.tool_choice = "auto";
  }

  const r = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
    },
    body: JSON.stringify(body),
  });

  const data = await r.json();
  if (!r.ok) {
    const msg = data?.error?.message || `OpenAI API hatası (${r.status})`;
    throw new Error(msg);
  }
  const text = extractText(data);
  if (!text) throw new Error("AI boş yanıt döndürdü.");
  return schema ? JSON.parse(text) : text;
}

const routerSchema = {
  name: "ai_team_router",
  schema: {
    type: "object",
    properties: {
      category: { type: "string" },
      decision_type: { type: "string" },
      risk_level: { type: "string" },
      needs_current_information: { type: "boolean" },
      problem_summary: { type: "string" },
      questions: {
        type: "array",
        minItems: 3,
        maxItems: 5,
        items: { type: "string" }
      },
      agents: {
        type: "array",
        minItems: 4,
        maxItems: 5,
        items: {
          type: "object",
          properties: {
            emoji: { type: "string" },
            role: { type: "string" },
            mission: { type: "string" },
            needs_web: { type: "boolean" }
          },
          required: ["emoji", "role", "mission", "needs_web"],
          additionalProperties: false
        }
      }
    },
    required: ["category", "decision_type", "risk_level", "needs_current_information", "problem_summary", "questions", "agents"],
    additionalProperties: false
  }
};

const finalSchema = {
  name: "ai_team_final_brief",
  schema: {
    type: "object",
    properties: {
      verdict: { type: "string" },
      confidence: { type: "integer", minimum: 0, maximum: 100 },
      executive_summary: { type: "string" },
      opportunities: { type: "array", minItems: 2, maxItems: 4, items: { type: "string" } },
      risks: { type: "array", minItems: 2, maxItems: 4, items: { type: "string" } },
      disagreements: { type: "array", minItems: 1, maxItems: 3, items: { type: "string" } },
      next_actions: { type: "array", minItems: 3, maxItems: 4, items: { type: "string" } },
      caveat: { type: "string" }
    },
    required: ["verdict", "confidence", "executive_summary", "opportunities", "risks", "disagreements", "next_actions", "caveat"],
    additionalProperties: false
  }
};

async function buildTeam(problem) {
  return callOpenAI({
    model: "gpt-5.6-luna",
    reasoning: "low",
    schema: routerSchema,
    instructions: `Sen AI Takımım adlı karar destek ürününün Problem Router ve Team Builder katmanısın.
Kullanıcının problemini Türkçe analiz et. Problemi tek bir sektöre sıkıştırma; teknoloji satın alımı, yatırım, kariyer, seyahat, iş fikri, eğitim, ev yaşamı vb. her konu olabilir.
Gerekli ise 3-5 kısa ve cevaplanabilir takip sorusu üret. Soruların cevabı gerçekten final kararı değiştirmeli.
Sonra problem için 4-5 uzman AI rolü tasarla. Roller birbirinden anlamlı şekilde farklı olsun. En az bir rol eleştirel/risk perspektifi taşısın ve son rol sentez/strateji rolü olabilir.
Güncel fiyat, piyasa, mevzuat, ürün, seyahat veya benzeri değişken bilgi gerekiyorsa needs_current_information=true yap. Her uzman için web aramasına ihtiyacı olup olmadığını ayrı işaretle.
Yüksek riskli finans, sağlık ve hukuk konularında sistem karar destek sağlar; profesyonel tavsiye iddiasında bulunmaz.`,
    input: `Kullanıcının problemi:\n${problem}`
  });
}

async function runAgent({ problem, answers, architecture, agent }) {
  const contextText = (answers || []).filter(Boolean).map((a, i) => `${i + 1}. ${architecture.questions[i]}\nCevap: ${a}`).join("\n\n") || "Kullanıcı takip sorularına ek bilgi vermedi.";
  const useWeb = Boolean(architecture.needs_current_information && agent.needs_web);
  const today = new Date().toISOString().slice(0, 10);

  return callOpenAI({
    model: "gpt-5.6-luna",
    reasoning: "low",
    useWeb,
    instructions: `Sen AI Takımım içindeki “${agent.role}” uzmanısın. Görevin: ${agent.mission}
Sadece kendi uzman perspektifinden analiz yap ama diğer olası bakış açılarını da görmezden gelme.
Somut, kısa, karar verilebilir içgörüler üret. Varsayımları açıkça belirt. Bilmediğin şeyi uydurma.
${useWeb ? `Bugünün tarihi ${today}. Güncel veri gerektiğinde web_search kullan; güncel rakamların zamana duyarlı olduğunu belirt.` : "Güncel veri gerektiren bir iddiayı doğrulayamıyorsan kesin rakam uydurma."}
Finans, sağlık veya hukuk gibi yüksek riskli konularda kesin profesyonel tavsiye dili kullanma.
Yanıtını Türkçe ver ve yaklaşık 180-300 kelimeyi geçme.`,
    input: `Problem:\n${problem}\n\nKullanıcı bağlamı:\n${contextText}`
  });
}

async function synthesize({ problem, answers, architecture, analyses }) {
  const contextText = (answers || []).filter(Boolean).map((a, i) => `${i + 1}. ${architecture.questions[i]}\nCevap: ${a}`).join("\n\n") || "Ek kullanıcı bağlamı yok.";
  const expertText = analyses.map((x, i) => `### ${i + 1}. ${x.role}\n${x.analysis}`).join("\n\n");

  return callOpenAI({
    model: "gpt-5.6-terra",
    reasoning: "medium",
    schema: finalSchema,
    instructions: `Sen AI Takımım'ın Team Lead'isin. Farklı uzmanların görüşlerini sentezleyerek karar destek Final Brief'i üretirsin.
Uzmanların görüşlerini basitçe ortalama alma. Kanıt kalitesini, varsayımları ve çelişkileri tart.
Verdict kısa, eyleme dönük ve gereksiz kesinlikten uzak olsun. Confidence, sonucun güvenilirliği değil; mevcut bilgilerle takımın sonuca ne kadar yakınsadığını ifade etsin.
Görüş ayrılıklarını saklama. Kullanıcıya 3-4 somut sonraki aksiyon ver.
Yüksek riskli finans, sağlık veya hukuk konularında profesyonel tavsiye yerine karar destek çerçevesi sunduğunu caveat alanında açıkça belirt.
Türkçe yanıt ver.`,
    input: `Problem:\n${problem}\n\nKullanıcı bağlamı:\n${contextText}\n\nTakım mimarisi:\n${JSON.stringify(architecture)}\n\nUzman analizleri:\n${expertText}`
  });
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "POST, OPTIONS" }, body: "" };
  }
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Method not allowed" };

  try {
    const body = JSON.parse(event.body || "{}");
    const action = body.action;
    const problem = String(body.problem || "").trim();
    if (!problem) throw new Error("Problem boş olamaz.");

    if (action === "build") {
      const architecture = await buildTeam(problem);
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ architecture })
      };
    }

    if (action === "analyze") {
      const architecture = body.architecture;
      if (!architecture || !Array.isArray(architecture.agents)) throw new Error("Takım mimarisi eksik.");
      const answers = Array.isArray(body.answers) ? body.answers : [];

      const analyses = await Promise.all(architecture.agents.map(async (agent) => ({
        role: agent.role,
        emoji: agent.emoji,
        analysis: await runAgent({ problem, answers, architecture, agent })
      })));

      const final = await synthesize({ problem, answers, architecture, analyses });
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ analyses, final })
      };
    }

    throw new Error("Geçersiz action.");
  } catch (err) {
    console.error(err);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ error: err.message || "Beklenmeyen hata" })
    };
  }
};
