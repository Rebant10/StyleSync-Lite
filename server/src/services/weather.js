import { config } from "../config.js";

const cache = new Map();
const TTL = 10 * 60 * 1000;
// Demo data from a failed lookup is only kept briefly, so the next request tries the live service again.
const FALLBACK_TTL = 60 * 1000;

const cached = async (key, fn) => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value;
  let ttl = TTL;
  const value = await fn(() => (ttl = FALLBACK_TTL));
  cache.set(key, { at: Date.now(), value, ttl });
  return value;
};

const why = (e) => `${e.message}${e.cause?.code ? ` (${e.cause.code})` : ""}`;

/** fetch with one retry on network errors (not on HTTP errors), which are often a single dropped connection. */
async function fetchRetry(url, ms) {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(ms) });
  } catch {
    await new Promise((r) => setTimeout(r, 400));
    return fetch(url, { signal: AbortSignal.timeout(ms) });
  }
}

// WMO weather interpretation codes → OpenWeather-style condition names.
function wmo(code) {
  if (code === 0) return ["Clear", "clear sky"];
  if (code <= 2) return ["Clouds", "partly cloudy"];
  if (code === 3) return ["Clouds", "overcast"];
  if (code <= 48) return ["Fog", "fog"];
  if (code <= 57) return ["Drizzle", "drizzle"];
  if (code <= 67) return ["Rain", code >= 63 ? "heavy rain" : "rain"];
  if (code <= 77) return ["Snow", "snow"];
  if (code <= 82) return ["Rain", "rain showers"];
  if (code <= 86) return ["Snow", "snow showers"];
  return ["Thunderstorm", "thunderstorm"];
}

// Typical late-October conditions so the demo still works fully offline.
const DEMO_CITIES = {
  lucknow: { temp: 27, condition: "Clear", description: "clear sky", lat: 26.85, lon: 80.95 },
  delhi: { temp: 28, condition: "Haze", description: "haze", lat: 28.61, lon: 77.21 },
  "new delhi": { temp: 28, condition: "Haze", description: "haze", lat: 28.61, lon: 77.21 },
  mumbai: { temp: 31, condition: "Clouds", description: "humid, partly cloudy", lat: 19.08, lon: 72.88 },
  bangalore: { temp: 23, condition: "Clouds", description: "scattered clouds", lat: 12.97, lon: 77.59 },
  bengaluru: { temp: 23, condition: "Clouds", description: "scattered clouds", lat: 12.97, lon: 77.59 },
  hyderabad: { temp: 26, condition: "Clouds", description: "few clouds", lat: 17.39, lon: 78.49 },
  chennai: { temp: 29, condition: "Rain", description: "light rain", lat: 13.08, lon: 80.27 },
  kolkata: { temp: 29, condition: "Clouds", description: "humid", lat: 22.57, lon: 88.36 },
  pune: { temp: 25, condition: "Clear", description: "clear sky", lat: 18.52, lon: 73.86 },
  jaipur: { temp: 29, condition: "Clear", description: "sunny", lat: 26.91, lon: 75.79 },
  shimla: { temp: 12, condition: "Clouds", description: "cool and cloudy", lat: 31.1, lon: 77.17 },
  london: { temp: 11, condition: "Rain", description: "light drizzle", lat: 51.51, lon: -0.13 },
  paris: { temp: 13, condition: "Clouds", description: "overcast", lat: 48.86, lon: 2.35 },
  "new york": { temp: 14, condition: "Clear", description: "clear sky", lat: 40.71, lon: -74.01 },
  tokyo: { temp: 18, condition: "Clouds", description: "broken clouds", lat: 35.68, lon: 139.69 },
  sydney: { temp: 21, condition: "Clear", description: "sunny", lat: -33.87, lon: 151.21 },
  dubai: { temp: 33, condition: "Clear", description: "hot and sunny", lat: 25.2, lon: 55.27 },
};

export const DEMO_CITY_NAMES = Object.keys(DEMO_CITIES).filter((c) => !["bengaluru", "new delhi"].includes(c)).map((c) => c.replace(/\b\w/g, (m) => m.toUpperCase()));

const title = (s) => String(s).trim().replace(/\b\w/g, (m) => m.toUpperCase());

function demoWeather(city) {
  const key = String(city).trim().toLowerCase();
  const d = DEMO_CITIES[key];
  if (!d) return null;
  return { city: title(city), temp: d.temp, feelsLike: d.temp + 1, condition: d.condition, description: d.description, humidity: 60, wind: 8, isDay: true, source: "demo" };
}

function demoForecast(city, days = 7) {
  const base = demoWeather(city) || { temp: 26, condition: "Clear", description: "clear sky" };
  const pattern = [0, 1, -1, 2, 0, -2, 1];
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.now() + i * 86400000);
    return {
      date: date.toISOString().slice(0, 10),
      max: base.temp + 3 + pattern[i % 7],
      min: base.temp - 6 + pattern[i % 7],
      temp: base.temp + pattern[i % 7],
      condition: i === 3 && base.condition === "Clear" ? "Clouds" : base.condition,
      description: base.description,
      rainChance: base.condition === "Rain" ? 70 : 10,
    };
  });
}

async function geocode(city) {
  return cached(`geo:${city.toLowerCase()}`, async () => {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
    const res = await fetchRetry(url, 6000);
    if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
    const data = await res.json();
    const hit = data.results?.[0];
    if (!hit) return null;
    return { name: hit.name, country: hit.country_code, lat: hit.latitude, lon: hit.longitude, timezone: hit.timezone };
  });
}

async function openMeteo(city) {
  const place = await geocode(city);
  if (!place) return { notFound: true };
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timezone=auto`;
  const res = await fetchRetry(url, 7000);
  if (!res.ok) throw new Error(`Open-Meteo failed (${res.status})`);
  const data = await res.json();
  const [condition, description] = wmo(data.current.weather_code);
  const current = {
    city: place.name,
    country: place.country,
    temp: Math.round(data.current.temperature_2m * 10) / 10,
    feelsLike: Math.round(data.current.apparent_temperature * 10) / 10,
    humidity: data.current.relative_humidity_2m,
    wind: data.current.wind_speed_10m,
    isDay: data.current.is_day === 1,
    condition,
    description,
    source: "open-meteo",
  };
  const forecast = data.daily.time.map((date, i) => {
    const [c, d] = wmo(data.daily.weather_code[i]);
    const max = data.daily.temperature_2m_max[i];
    const min = data.daily.temperature_2m_min[i];
    return { date, max: Math.round(max), min: Math.round(min), temp: Math.round(min + (max - min) * 0.65), condition: c, description: d, rainChance: data.daily.precipitation_probability_max?.[i] ?? null };
  });
  return { current, forecast };
}

async function openWeather(city) {
  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=metric&appid=${config.openWeatherKey}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (res.status === 404) return { notFound: true };
  if (!res.ok) throw new Error(`OpenWeather failed (${res.status})`);
  const d = await res.json();
  return {
    city: d.name,
    country: d.sys?.country,
    temp: d.main.temp,
    feelsLike: d.main.feels_like,
    humidity: d.main.humidity,
    wind: d.wind?.speed,
    isDay: d.weather?.[0]?.icon?.endsWith("d"),
    condition: d.weather[0].main,
    description: d.weather[0].description,
    source: "openweather",
  };
}

export class CityNotFoundError extends Error {
  constructor(city) {
    super(`We couldn't find "${city}". Try a nearby big city, e.g. ${DEMO_CITY_NAMES.slice(0, 4).join(", ")}.`);
    this.status = 404;
  }
}

const UNSET = { city: "", temp: 25, feelsLike: 25, condition: "Clear", description: "add your city for live weather", humidity: 55, wind: 5, isDay: true, source: "unset" };

export async function getWeather(city = "") {
  const name = String(city || "").trim();
  if (!name) return { ...UNSET };
  return cached(`now:${name.toLowerCase()}`, async (fallback) => {
    if (config.openWeatherKey) {
      try {
        const ow = await openWeather(name);
        if (ow.notFound) throw new CityNotFoundError(name);
        return ow;
      } catch (e) {
        if (e instanceof CityNotFoundError) throw e;
        console.warn("[weather] OpenWeather failed:", e.message);
      }
    }
    try {
      const om = await openMeteo(name);
      if (om.notFound) {
        const demo = demoWeather(name);
        if (demo) return demo;
        throw new CityNotFoundError(name);
      }
      cache.set(`fc:${name.toLowerCase()}`, { at: Date.now(), value: om.forecast, ttl: TTL });
      return om.current;
    } catch (e) {
      if (e instanceof CityNotFoundError) throw e;
      console.warn("[weather] Open-Meteo failed, using demo data:", why(e));
      fallback();
      const demo = demoWeather(name);
      if (demo) return demo;
      return { city: title(name), temp: 26, feelsLike: 27, condition: "Clear", description: "estimated (offline)", humidity: 55, wind: 6, isDay: true, source: "estimate" };
    }
  });
}

export async function getForecast(city = "") {
  const name = String(city || "").trim();
  if (!name) return demoForecast("");
  return cached(`fc:${name.toLowerCase()}`, async (fallback) => {
    try {
      const om = await openMeteo(name);
      if (om.notFound) return demoForecast(name);
      return om.forecast;
    } catch (e) {
      console.warn("[weather] forecast failed, using demo:", why(e));
      fallback();
      return demoForecast(name);
    }
  });
}

/** Weather for a specific day: live current conditions for today, forecast values otherwise. */
export async function getWeatherForDate(city, date) {
  const today = new Date().toISOString().slice(0, 10);
  if (!date || date === today) return getWeather(city);
  const fc = await getForecast(city);
  const day = fc.find((d) => d.date === date);
  const now = await getWeather(city);
  if (!day) return now;
  return { city: now.city, temp: day.temp, feelsLike: day.temp, condition: day.condition, description: `${day.description} (forecast)`, isDay: true, source: "forecast" };
}
