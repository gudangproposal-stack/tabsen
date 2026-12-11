export interface GeoPoint {
  latitude: number
  longitude: number
}

export interface AllowedLocation extends GeoPoint {
  id: string
  name: string
  radiusMeters: number
  isMain?: boolean
}

export function calculateDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const earthRadiusMeters = 6371000

  const dLat = toRad(b.latitude - a.latitude)
  const dLng = toRad(b.longitude - a.longitude)
  const lat1 = toRad(a.latitude)
  const lat2 = toRad(b.latitude)

  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)

  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))

  return Math.round(earthRadiusMeters * c)
}

export function findMatchingLocation(
  current: GeoPoint,
  locations: AllowedLocation[]
): {
  withinRadius: boolean
  matchedLocation: AllowedLocation | null
  nearestDistanceMeters: number | null
} {
  if (!locations.length) {
    return {
      withinRadius: false,
      matchedLocation: null,
      nearestDistanceMeters: null,
    }
  }

  let matchedLocation: AllowedLocation | null = null
  let nearestDistanceMeters: number | null = null

  for (const loc of locations) {
    const dist = calculateDistanceMeters(current, loc)
    if (nearestDistanceMeters === null || dist < nearestDistanceMeters) {
      nearestDistanceMeters = dist
    }
    if (dist <= loc.radiusMeters && !matchedLocation) {
      matchedLocation = loc
    }
  }

  return {
    withinRadius: Boolean(matchedLocation),
    matchedLocation,
    nearestDistanceMeters,
  }
}