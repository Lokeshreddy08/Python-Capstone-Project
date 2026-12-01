export interface ReferenceHub {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
}

export const REFERENCE_HUBS: ReferenceHub[] = [
  {
    id: 'civic-center',
    label: 'Civic Center Plaza (Downtown)',
    latitude: 37.7793,
    longitude: -122.4193,
  },
  {
    id: 'market-st',
    label: 'Market Street & Financial District',
    latitude: 37.7897,
    longitude: -122.4014,
  },
  {
    id: 'oakwood-mission',
    label: 'Oakwood & Mission District',
    latitude: 37.7648,
    longitude: -122.4212,
  },
  {
    id: 'northside-marina',
    label: 'Northside & Marina Hub',
    latitude: 37.8044,
    longitude: -122.435,
  },
  {
    id: 'elmwood-sunset',
    label: 'Elmwood & Sunset District',
    latitude: 37.7525,
    longitude: -122.4945,
  },
  {
    id: 'bayshore-south',
    label: 'Bayshore & Southside Valley',
    latitude: 37.7105,
    longitude: -122.404,
  },
  {
    id: 'harborview-east',
    label: 'Harborview & Eastport',
    latitude: 37.802,
    longitude: -122.271,
  },
];

const KNOWN_AREA_COORDS: Array<{ keywords: string[]; latitude: number; longitude: number }> = [
  { keywords: ['civic', 'city hall', 'plaza'], latitude: 37.7812, longitude: -122.4165 },
  { keywords: ['market', 'financial', 'downtown', 'suite 100'], latitude: 37.7897, longitude: -122.4014 },
  { keywords: ['oakwood', 'mission', 'bakery'], latitude: 37.7648, longitude: -122.4212 },
  { keywords: ['marina', 'northside', 'bayfront', 'pier'], latitude: 37.8058, longitude: -122.4342 },
  { keywords: ['elmwood', 'sunset', 'shelter'], latitude: 37.7525, longitude: -122.4945 },
  { keywords: ['bayshore', 'southside', 'valley', 'ridge'], latitude: 37.7105, longitude: -122.404 },
  { keywords: ['harborview', 'eastport', 'industrial'], latitude: 37.802, longitude: -122.271 },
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

export function formatDistanceLabel(distanceKm: number | null | undefined): string | null {
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm)) {
    return null;
  }
  if (distanceKm < 1) {
    return `${Math.max(100, Math.round(distanceKm * 1000))} m away`;
  }
  return `${distanceKm.toFixed(1)} km away`;
}
