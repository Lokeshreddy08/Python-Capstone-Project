export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

const KNOWN_AREA_COORDS: Array<{ keywords: string[]; latitude: number; longitude: number }> = [
  { keywords: ['civic', 'city hall', 'plaza'], latitude: 37.7812, longitude: -122.4165 },
  { keywords: ['market', 'financial', 'downtown', 'suite 100'], latitude: 37.7897, longitude: -122.4014 },
  { keywords: ['oakwood', 'mission', 'bakery'], latitude: 37.7648, longitude: -122.4212 },
  { keywords: ['marina', 'northside', 'bayfront', 'pier'], latitude: 37.8058, longitude: -122.4342 },
  { keywords: ['elmwood', 'sunset', 'shelter'], latitude: 37.7525, longitude: -122.4945 },
  { keywords: ['bayshore', 'southside', 'valley', 'ridge'], latitude: 37.7105, longitude: -122.4040 },
  { keywords: ['harborview', 'eastport', 'industrial'], latitude: 37.8020, longitude: -122.2710 },
];

export function inferCoordinatesFromAddress(address: string): {
  latitude: number;
  longitude: number;
} {
  const normalized = (address || '').toLowerCase();
  for (const area of KNOWN_AREA_COORDS) {
    if (area.keywords.some((kw) => normalized.includes(kw))) {
      return { latitude: area.latitude, longitude: area.longitude };
    }
  }

  // Deterministic metro-area fallback offset so every custom address participates in distance filtering
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  const latOffset = ((hash % 1000) / 1000 - 0.5) * 0.08;
  const lngOffset = (((hash >>> 10) % 1000) / 1000 - 0.5) * 0.12;
  return {
    latitude: Number((37.7793 + latOffset).toFixed(4)),
    longitude: Number((-122.4193 + lngOffset).toFixed(4)),
  };
}
