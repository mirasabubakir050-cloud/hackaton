# EcoAlmaty

Тёмный футуристичный веб-прототип: карта Алматы (Esri спутник + OSM улицы), реальные зелёные зоны из OpenStreetMap, качество воздуха, аналитика, ИИ-помощник (Gemini / OpenAI / Claude / Groq / OpenRouter), RU / KZ / EN.

## Структура
```
index.html        фронтенд (Leaflet + Chart.js через CDN)
api/chat.js       ИИ: адаптеры провайдеров, ключи только из env
api/stations.js   станции OpenAQ (нужен OPENAQ_API_KEY)
vercel.json  package.json  .env.example  .gitignore
```

## Локальный запуск
`npm i -g vercel` → создайте `.env.local` по образцу `.env.example` → `vercel dev` → http://localhost:3000.
(Просто открыв index.html, вы увидите карту и данные, но `/api/*` работать не будет.)

## Публикация на GitHub
```
git init && git add . && git commit -m "EcoAlmaty"
git branch -M main
git remote add origin https://github.com/<user>/ecoalmaty.git
git push -u origin main
```

## Развёртывание на Vercel через GitHub
1. vercel.com → **Add New → Project** → Import репозиторий `ecoalmaty`.
2. Framework Preset: **Other**; Build Command и Output Directory — пусто; Root Directory — корень.
3. **Settings → Environment Variables**: добавьте ключи (см. ниже) для Production/Preview.
4. **Deploy**. После добавления/изменения переменных сделайте **Redeploy** — иначе функции их не увидят.
5. Проверка: `https://<проект>.vercel.app/api/chat` вернёт JSON, где у настроенных провайдеров `enabled: true`.

## Подключение ИИ
Задайте любые из: `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`. Модель по умолчанию можно сменить через `<PROVIDER>_MODEL` или полем «Модель» в чате. Провайдеры без ключа в списке помечены ✗; без ключей чат честно сообщает, что ИИ не подключён. Ответ ИИ идёт на выбранном языке интерфейса и получает текущие данные как контекст.

## Источники данных
- Воздух и погода: Open-Meteo (Air Quality API на основе CAMS — **модельные** значения, не показания датчиков) и Open-Meteo Forecast.
- Станции: OpenAQ v3 (нужен бесплатный ключ). Без ключа слой датчиков пуст, интерфейс сообщает об этом.
- Зелёные зоны: OpenStreetMap через Overpass API (leisure=park/garden, landuse=forest/recreation_ground, natural=wood).
- Поиск: Nominatim. Подложки: Esri World Imagery, OpenStreetMap.
- Районы Алматы на слое загрязнения — точки приблизительно по центрам районов, не границы.

## Известные ограничения
- Публичные серверы Overpass/Nominatim/OSM-тайлов имеют лимиты; для высокой нагрузки нужен свой прокси/тайл-сервис.
- `/api/chat` не имеет rate limiting: добавьте его (например, Vercel Firewall / Upstash) перед публичным запуском.
- Имена моделей по умолчанию и формат ответа OpenAQ могут меняться — проверьте при первом деплое.
- Исторические данные — 5 суток модели CAMS; длинной истории измерений в проекте нет.
