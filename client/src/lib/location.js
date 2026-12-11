const withTimeout = (ms) => AbortSignal.timeout?.(ms);

/** Approximate city from the visitor's IP address — no permission prompt, works on desktop and phone. */
export async function cityFromIp() {
  const res = await fetch("https://get.geojs.io/v1/ip/geo.json", { signal: withTimeout(5000) });
  if (!res.ok) throw new Error("Location lookup failed");
  const d = await res.json();
  if (!d.city) throw new Error("Couldn't work out your city");
  return d.city;
}

/** Precise city from the device's GPS (asks for permission), reverse-geocoded without an API key. */
export function cityFromDevice() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser can't share its location"));
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${coords.latitude}&longitude=${coords.longitude}&localityLanguage=en`;
          const res = await fetch(url, { signal: withTimeout(6000) });
          const d = await res.json();
          const city = d.city || d.locality || d.principalSubdivision;
          if (!city) throw new Error("Couldn't name your location");
          resolve(city);
        } catch (e) {
          reject(e);
        }
      },
      (err) => reject(new Error(err.code === 1 ? "Location permission was denied — type your city instead" : "Couldn't get your location")),
      { timeout: 10000, maximumAge: 3600000 },
    );
  });
}

export async function detectCity({ precise = false } = {}) {
  if (precise) {
    try {
      return await cityFromDevice();
    } catch (e) {
      try {
        return await cityFromIp();
      } catch {
        throw e;
      }
    }
  }
  return cityFromIp();
}
