
require("dotenv").config();

const mongoose = require("mongoose");
const Listing = require("../models/listing");

// Convert location name into coordinates
const forwardGeocode = async (location, country) => {
    const searchAddress = [location, country]
        .filter(Boolean)
        .join(", ");

    const url = new URL(
        `https://api.maptiler.com/geocoding/${encodeURIComponent(searchAddress)}.json`
    );

    url.searchParams.set("key", process.env.MAPTILER_API_KEY);
    url.searchParams.set("limit", "1");

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Forward geocoding failed");
    }

    const data = await response.json();

    if (!data.features?.length) {
        return null;
    }

    return {
        type: "Point",
        coordinates: data.features[0].geometry.coordinates
    };
};

// Convert coordinates into a readable address
const reverseGeocode = async (coordinates) => {
    const [longitude, latitude] = coordinates;

    const url = new URL(
        `https://api.maptiler.com/geocoding/${longitude},${latitude}.json`
    );

    url.searchParams.set("key", process.env.MAPTILER_API_KEY);
    url.searchParams.set("limit", "1");

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Reverse geocoding failed");
    }

    const data = await response.json();

    if (!data.features?.length) {
        return null;
    }

    const feature = data.features[0];

    return feature.place_name ||
        feature.properties?.label ||
        feature.text ||
        null;
};

const migrateListings = async () => {
    let connected = false;

    try {
        if (!process.env.ATLAS_DB_URL) {
            throw new Error("ATLAS_DB_URL is missing from .env");
        }

        if (!process.env.MAPTILER_API_KEY) {
            throw new Error("MAPTILER_API_KEY is missing from .env");
        }

        await mongoose.connect(process.env.ATLAS_DB_URL);
        connected = true;

        console.log("Connected to MongoDB!");

        // Find listings missing coordinates OR addresses
        const listings = await Listing.find({
            $or: [
                { "geometry.coordinates": { $not: { $size: 2 } } },
                { address: { $exists: false } },
                { address: null },
                { address: "" }
            ]
        });

        console.log(`Found ${listings.length} listings to process.`);

        let coordinatesUpdated = 0;
        let addressesUpdated = 0;
        let skipped = 0;

        for (const listing of listings) {
            try {

                // Skip listings without location information
                if (!listing.location && !listing.country) {
                    console.log(
                        `Skipped: ${listing.title} (no location information)`
                    );
                    skipped++;
                    continue;
                }

                let coordinates = listing.geometry?.coordinates;

                // Step A: Generate coordinates if missing
                if (!coordinates || coordinates.length !== 2) {
                    const geometry = await forwardGeocode(
                        listing.location,
                        listing.country
                    );

                    if (!geometry) {
                        console.log(
                            `No coordinates found: ${listing.title}`
                        );
                        skipped++;
                        continue;
                    }

                    coordinates = geometry.coordinates;

                    await Listing.updateOne(
                        { _id: listing._id },
                        { $set: { geometry } }
                    );

                    coordinatesUpdated++;

                    console.log(
                        `Coordinates generated: ${listing.title}`
                    );
                }

                // Step B: Generate address only if missing
                if (!listing.address) {
                    const address = await reverseGeocode(coordinates);

                    if (address) {
                        await Listing.updateOne(
                            { _id: listing._id },
                            { $set: { address } }
                        );

                        addressesUpdated++;

                        console.log(
                            `Address updated: ${listing.title} → ${address}`
                        );
                    } else {
                        console.log(
                            `No address found: ${listing.title}`
                        );
                    }
                }

            } catch (error) {
                console.error(
                    `Failed: ${listing.title} - ${error.message}`
                );
                skipped++;
            }

            // Small delay between listings
            await new Promise(resolve => setTimeout(resolve, 300));
        }

        console.log("\nMigration completed!");
        console.log("Coordinates generated:", coordinatesUpdated);
        console.log("Addresses generated:", addressesUpdated);
        console.log("Skipped:", skipped);

    } catch (error) {
        console.error("Migration error:", error.message);
    } finally {
        if (connected) {
            await mongoose.disconnect();
            console.log("MongoDB disconnected.");
        }
    }
};

migrateListings();
