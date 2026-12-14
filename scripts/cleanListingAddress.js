
require("dotenv").config();

const mongoose = require("mongoose");
const Listing = require("../models/listing");

const cleanAddresses = async () => {
    try {
        if (!process.env.ATLAS_DB_URL) {
            throw new Error("ATLAS_DB_URL is missing from .env");
        }

        await mongoose.connect(process.env.ATLAS_DB_URL);
        console.log("Connected to MongoDB!");

        // Find listings whose addresses contain multilingual country names
        const listings = await Listing.find({
            address: /\/[^,]*$/,
            country: { $exists: true, $ne: "" }
        });

        console.log(`Found ${listings.length} addresses to clean.`);

        let updated = 0;

        for (const listing of listings) {
            // Replace the multilingual country suffix with the English country name
            const cleanedAddress = listing.address.replace(
                /,\s*[^,]*\/[^,]*$/,
                `, ${listing.country}`
            );

            if (cleanedAddress !== listing.address) {
                await Listing.updateOne(
                    { _id: listing._id },
                    { $set: { address: cleanedAddress } }
                );

                console.log(`Updated: ${listing.title}`);
                console.log(`New address: ${cleanedAddress}`);

                updated++;
            }
        }

        console.log("\nAddress cleanup completed!");
        console.log("Updated:", updated);

    } catch (error) {
        console.error("Cleanup error:", error.message);
    } finally {
        await mongoose.disconnect();
        console.log("MongoDB disconnected.");
    }
};

cleanAddresses();
