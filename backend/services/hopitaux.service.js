const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));

async function fetchHopitauxNearby(lat, lng, radius = 5000) {
  const query = `
    [out:json];
    (
      node["amenity"="hospital"](around:${radius},${lat},${lng});
      way["amenity"="hospital"](around:${radius},${lat},${lng});
      relation["amenity"="hospital"](around:${radius},${lat},${lng});
    );
    out center;
  `;

  const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;

  try {
    const response = await fetch(url);
    const bodyText = await response.text();

    // Si la réponse commence par '<' c'est du XML (erreur)
    if (bodyText.trim().startsWith('<')) {
      console.error('❌ Overpass returned XML (error or rate limit):', bodyText.substring(0, 500));
      return []; // Retourne un tableau vide au lieu de lever une erreur
    }

    let data;
    try {
      data = JSON.parse(bodyText);
    } catch (parseError) {
      console.error('❌ Invalid JSON from Overpass:', bodyText.substring(0, 500));
      return [];
    }

    if (!data.elements || !Array.isArray(data.elements)) {
      console.warn('⚠️ No elements array in response');
      return [];
    }

    return data.elements
      .filter(el => (el.lat || el.center?.lat) && (el.lon || el.center?.lon))
      .map(h => {
        const tags = h.tags || {};
        const adresse = [
          tags["addr:housenumber"],
          tags["addr:street"],
          tags["addr:postcode"],
          tags["addr:city"]
        ].filter(Boolean).join(', ');

        return {
          id: h.id,
          nom: tags.name || "Hôpital inconnu",
          adresse: adresse || null,
          position: {
            lat: h.lat || h.center?.lat,
            lng: h.lon || h.center?.lon,
          },
        };
      });
  } catch (error) {
    console.error('❌ fetchHopitauxNearby error:', error.message);
    return []; // Toujours retourner un tableau vide en cas d'erreur
  }
}

module.exports = { fetchHopitauxNearby };