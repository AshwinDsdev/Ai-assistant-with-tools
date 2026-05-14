type GeocodeHit = {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
};

type GeocodeResponse = {
  results?: GeocodeHit[];
};

type CurrentWeatherResponse = {
  current?: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    weather_code: number;
    wind_speed_10m: number;
  };
};

const WMO_WEATHER: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  80: "Rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

function describeWeatherCode(code: number): string {
  return WMO_WEATHER[code] ?? `Weather code ${code}`;
}

export async function fetchCurrentWeather(location: string, signal?: AbortSignal) {
  const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geoUrl.searchParams.set("name", location);
  geoUrl.searchParams.set("count", "1");
  geoUrl.searchParams.set("language", "en");
  geoUrl.searchParams.set("format", "json");

  const geoRes = await fetch(geoUrl, { signal, cache: "no-store" });
  if (!geoRes.ok) {
    throw new Error("Weather geocoding request failed.");
  }

  const geoJson = (await geoRes.json()) as GeocodeResponse;
  const hit = geoJson.results?.[0];
  if (!hit) {
    throw new Error(`No location match found for "${location}".`);
  }

  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.searchParams.set("latitude", String(hit.latitude));
  forecastUrl.searchParams.set("longitude", String(hit.longitude));
  forecastUrl.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
  );
  forecastUrl.searchParams.set("wind_speed_unit", "kmh");

  const wxRes = await fetch(forecastUrl, { signal, cache: "no-store" });
  if (!wxRes.ok) {
    throw new Error("Weather forecast request failed.");
  }

  const wxJson = (await wxRes.json()) as CurrentWeatherResponse;
  const current = wxJson.current;
  if (!current) {
    throw new Error("Weather data is unavailable for that location.");
  }

  const label = [hit.name, hit.admin1, hit.country].filter(Boolean).join(", ");

  return {
    location: label,
    latitude: hit.latitude,
    longitude: hit.longitude,
    time: current.time,
    temperatureC: current.temperature_2m,
    apparentTemperatureC: current.apparent_temperature,
    relativeHumidityPct: current.relative_humidity_2m,
    windSpeedKmh: current.wind_speed_10m,
    weatherCode: current.weather_code,
    condition: describeWeatherCode(current.weather_code),
  };
}
