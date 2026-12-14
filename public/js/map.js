// Get the map container
const mapElement = document.getElementById("map");

// Check whether the listing has valid coordinates
if (!listing.coordinates || listing.coordinates.length !== 2) {
    mapElement.innerHTML = "Location coordinates are not available for this listing.";
} else {
    // GeoJSON coordinates: [longitude, latitude]
    const coordinates = listing.coordinates;

    // Initialize MapLibre map
    const map = new maplibregl.Map({
        container: "map",
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: coordinates,
        zoom: 12
    });

    // Create popup content safely
    const popupContent = document.createElement("div");

    const title = document.createElement("h5");
    title.textContent = listing.title;

    const location = document.createElement("p");
    location.textContent = `${listing.location}, ${listing.country || ""}`;

    popupContent.appendChild(title);
    popupContent.appendChild(location);

    // Add marker and popup
    new maplibregl.Marker({ color: "red" })
        .setLngLat(coordinates)
        .setPopup(
            new maplibregl.Popup({ offset: 25 })
                .setDOMContent(popupContent)
        )
        .addTo(map);
}
