// Free, keyless public APIs Nova can use: Open-Meteo weather, Wikipedia,
// mcsrvstat.us Minecraft server status, and DuckDuckGo instant answers.
const UA = { "User-Agent": "NovaAI/1.0 (https://lovable.app)" };

async function getJson(url: string) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`Lookup failed (${res.status}).`);
  return res.json();
}

const WEATHER_CODES: Record<number, string> = {
  0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 80: "Rain showers", 81: "Rain showers", 82: "Violent showers",
  95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};

export async function weather(city: string) {
  const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city)}`);
  const place = geo.results?.[0];
  if (!place) throw new Error(`Couldn't find a place called "${city}".`);
  const w = await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=3&timezone=auto`,
  );
  const c = w.current;
  return {
    place: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
    now: {
      temperatureC: c.temperature_2m, feelsLikeC: c.apparent_temperature, humidity: c.relative_humidity_2m,
      windKmh: c.wind_speed_10m, condition: WEATHER_CODES[c.weather_code] ?? "Unknown",
    },
    forecast: (w.daily.time as string[]).map((d, i) => ({
      date: d, maxC: w.daily.temperature_2m_max[i], minC: w.daily.temperature_2m_min[i],
      condition: WEATHER_CODES[w.daily.weather_code[i]] ?? "Unknown",
    })),
  };
}

export async function wikipedia(topic: string) {
  const s = await getJson(`https://en.wikipedia.org/w/api.php?action=opensearch&limit=1&format=json&search=${encodeURIComponent(topic)}`);
  const title = s?.[1]?.[0];
  if (!title) throw new Error(`No Wikipedia article found for "${topic}".`);
  const sum = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  return { title: sum.title, summary: sum.extract, url: sum.content_urls?.desktop?.page, image: sum.thumbnail?.source ?? null };
}

export async function minecraftServer(address: string, edition: "bedrock" | "java" = "bedrock") {
  const clean = address.trim().replace(/[^a-zA-Z0-9.:-]/g, "");
  if (!clean) throw new Error("Enter a server address.");
  const d = await getJson(`https://api.mcsrvstat.us/${edition === "bedrock" ? "bedrock/" : ""}3/${clean}`);
  return {
    address: clean, edition, online: Boolean(d.online), version: d.version ?? null,
    players: d.players ? { online: d.players.online, max: d.players.max } : null,
    motd: d.motd?.clean?.join(" ") ?? null,
  };
}

export async function webSearch(query: string) {
  const d = await getJson(`https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=${encodeURIComponent(query)}`);
  type Topic = { Text?: string; FirstURL?: string; Topics?: Topic[] };
  const flat = (t: Topic[]): Topic[] => t.flatMap((x) => (x.Topics ? flat(x.Topics) : [x]));
  const results = flat(d.RelatedTopics ?? []).filter((t) => t.Text && t.FirstURL).slice(0, 6)
    .map((t) => ({ title: t.Text!.split(" - ")[0], snippet: t.Text!, url: t.FirstURL! }));
  const answer = d.AbstractText || d.Answer || d.Definition || "";
  if (!answer && results.length === 0) {
    const wiki = await wikipedia(query).catch(() => null);
    if (wiki) return { answer: wiki.summary, source: wiki.url, results: [] };
  }
  return { answer, source: d.AbstractURL || null, results };
}

export async function currency(query: string) {
  const m = query.toUpperCase().match(/([\d.]+)?\s*([A-Z]{3})\s*(?:TO|IN|->)?\s*([A-Z]{3})/);
  if (!m) throw new Error('Use a format like "100 USD to BDT".');
  const amount = Number(m[1] || 1);
  const from = m[2] ?? "", to = m[3] ?? "";
  const d = await getJson(`https://open.er-api.com/v6/latest/${from}`);
  const rate = d.rates?.[to];
  if (!rate) throw new Error(`Unknown currency ${to}.`);
  return { amount, from, to, rate, result: +(amount * rate).toFixed(4), updated: d.time_last_update_utc };
}

export async function dictionary(word: string) {
  const d = await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
  const e = d?.[0];
  return {
    word: e?.word, phonetic: e?.phonetic ?? null,
    meanings: (e?.meanings ?? []).slice(0, 3).map((x: { partOfSpeech: string; definitions: { definition: string }[] }) => ({
      partOfSpeech: x.partOfSpeech, definitions: x.definitions.slice(0, 2).map((y) => y.definition),
    })),
  };
}

export async function country(name: string) {
  const d = await getJson(`https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fields=name,capital,population,region,currencies,languages,flag,timezones`);
  const c = d?.[0];
  return { name: c?.name?.common, official: c?.name?.official, capital: c?.capital, population: c?.population, region: c?.region, currencies: c?.currencies, languages: c?.languages, flag: c?.flag, timezones: c?.timezones };
}

export async function crypto(coin: string) {
  const id = coin.trim().toLowerCase().replace(/\s+/g, "-");
  const d = await getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=usd,bdt&include_24hr_change=true`);
  if (!d[id]) throw new Error(`Unknown coin "${coin}" (use names like bitcoin, ethereum).`);
  return { coin: id, ...d[id] };
}

export async function worldTime(timezone: string) {
  const tz = timezone.trim() || "Asia/Dhaka";
  const now = new Date();
  try {
    return { timezone: tz, time: now.toLocaleString("en-US", { timeZone: tz, dateStyle: "full", timeStyle: "long" }) };
  } catch {
    throw new Error('Use an IANA timezone like "Asia/Dhaka" or "Europe/London".');
  }
}

export async function joke() {
  const d = await getJson("https://official-joke-api.appspot.com/random_joke");
  return { setup: d.setup, punchline: d.punchline };
}

export async function quran(ref: string) {
  const r = ref.trim().replace(/\s+/g, "") || "1:1";
  const d = await getJson(`https://api.alquran.cloud/v1/ayah/${encodeURIComponent(r)}/editions/quran-uthmani,bn.bengali,en.asad`);
  const [ar, bn, en] = d.data ?? [];
  return { reference: r, surah: ar?.surah?.englishName, arabic: ar?.text, bangla: bn?.text, english: en?.text };
}

export async function prayerTimes(city: string) {
  const d = await getJson(`https://api.aladhan.com/v1/timingsByAddress?address=${encodeURIComponent(city || "Dhaka")}`);
  return { city, date: d.data?.date?.readable, timings: d.data?.timings };
}

export type FreeTool = "weather" | "wikipedia" | "minecraft-server" | "search";

export const CHAT_TOOLS = {
  weather: { desc: "Current weather and 3-day forecast for a city", arg: "city name", run: weather },
  wikipedia: { desc: "Wikipedia summary of a topic", arg: "topic", run: wikipedia },
  web_search: { desc: "Instant web answer for a query", arg: "search query", run: webSearch },
  minecraft_server: { desc: "Status of a Minecraft Bedrock server", arg: "server address", run: (q: string) => minecraftServer(q) },
  currency: { desc: "Live currency conversion", arg: 'e.g. "100 USD to BDT"', run: currency },
  dictionary: { desc: "English word definitions", arg: "word", run: dictionary },
  country: { desc: "Facts about a country", arg: "country name", run: country },
  crypto_price: { desc: "Live cryptocurrency price in USD and BDT", arg: "coin name e.g. bitcoin", run: crypto },
  world_time: { desc: "Current date/time in a timezone", arg: 'IANA timezone e.g. "Asia/Dhaka"', run: worldTime },
  joke: { desc: "A random joke", arg: "anything", run: () => joke() },
  quran_ayah: { desc: "A Quran verse in Arabic, Bangla and English", arg: 'surah:ayah e.g. "2:255"', run: quran },
  prayer_times: { desc: "Islamic prayer times today for a city", arg: "city name", run: prayerTimes },
} as const;

export async function runFreeTool(tool: FreeTool, query: string, edition?: "bedrock" | "java") {
  const q = query.trim().slice(0, 200);
  if (!q) throw new Error("Please enter something to look up.");
  if (tool === "weather") return weather(q);
  if (tool === "wikipedia") return wikipedia(q);
  if (tool === "minecraft-server") return minecraftServer(q, edition);
  return webSearch(q);
}
