export const CITY_CENTERS = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export function getUserCoords(user) {
  if (user?.lat != null && user?.lng != null) {
    return { lat: user.lat, lng: user.lng };
  }
  return CITY_CENTERS[user?.city] || CITY_CENTERS.Bengaluru;
}

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const EARTH_RADIUS_KM = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function calculateEtaMinutes(prepMinutes, restaurant, user) {
  const userCoords = getUserCoords(user);
  const distanceKm = haversineKm(
    restaurant.lat,
    restaurant.lng,
    userCoords.lat,
    userCoords.lng
  );
  const travelMinutes = Math.max(5, Math.ceil(distanceKm * 3));
  return {
    distanceKm: Number(distanceKm.toFixed(1)),
    travelMinutes,
    etaMinutes: prepMinutes + travelMinutes,
  };
}
