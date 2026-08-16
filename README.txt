AI TAKIMIM — GERÇEK AI SÜRÜMÜ

Bu paket Netlify Functions + OpenAI Responses API kullanır.
API anahtarı HTML içine YAZILMAZ. Netlify ortam değişkeninde saklanır.

YAYINLAMA
1. Bu klasörün içeriğini GitHub repo üzerinden Netlify'a deploy etmeniz önerilir.
   (Netlify Drop statik dosyaları yükler; Functions için Git/CLI deploy daha güvenilir yoldur.)
2. Netlify > Site configuration > Environment variables bölümüne:
   Key: OPENAI_API_KEY
   Value: kendi OpenAI API anahtarınız
3. Deploy/redeploy yapın.
4. Sitede problem yazıp "AI TAKIMIMI KUR" deyin.

ÇALIŞMA AKIŞI
- gpt-5.6-luna: Problem Router + Team Builder
- gpt-5.6-luna: Her uzman için bağımsız analiz (paralel)
- Gerektiğinde OpenAI web_search: güncel veri araması
- gpt-5.6-terra: Team Lead sentezi ve Final Brief

GÜVENLİK
- OPENAI_API_KEY hiçbir zaman index.html içine konmamalıdır.
- API kullanımı ücretlidir; OpenAI Platform tarafında harcama limitleri belirlemeniz önerilir.
