const Listing = require("../models/listing");

const geocodeLocation = async(location, country) => {
    const address = [location, country].filter(Boolean).join(", ");

    if(!process.env.MAPTILER_API_KEY){
        throw new Error("MapTiler API key is missing");
    }
    const url = new URL(
        `https://api.maptiler.com/geocoding/${encodeURIComponent(address)}.json`
    );

    url.searchParams.set("key", process.env.MAPTILER_API_KEY);
    url.searchParams.set("limit", "1");

    const response = await fetch(url);

    if(!response.ok){
        throw new Error("MapTiler geocoding request failed");
    }

    const data = await response.json();

    if(!data.features || data.features.length === 0){
        throw new Error("Location could not be found");
    }

    return {
        type: "Point",
        coordinates: data.features[0].geometry.coordinates
    };
};

module.exports.createListing = async(req, res) => {
    try{
        const{listing} = req.body;

        const geometry = await geocodeLocation(
            listing.location,
            listing.country
        );

        const newListing = new Listing(listing);

        newListing.owner = req.user._id;
        newListing.geometry = geometry;

        if(req.file){
            newListing.image = {
                url: req.file.path,
                filename: req.file.filename
            };
        }

        await newListing.save();

        req.flash("success", "New Listing Created!");
        res.redirect("/listings");
    } catch(error){
        console.error("Listing creation error:", error);

        req.flash("error", error.message);
        res.redirect("/listings/new");
    }
};

module.exports.index = async (req, res) => {
    try {
        let filter = {};
        const { category, q } = req.query;

        // Category filter
        if (category && category !== "Trending") {
            filter.category = category;
        }

        // Search filter
        if (q && q.trim() !== "") {
            const searchRegex = new RegExp(q.trim(), "i");
            filter.$or = [
                { title: searchRegex },
                { location: searchRegex },
                { country: searchRegex },
            ];
        }

        const allListings = await Listing.find(filter);
        const activeCategory = category || "Trending";
        const searchQuery = q || "";
        res.render("listings/index", { allListings, activeCategory, searchQuery });
    } catch (error) {
        console.error("Error fetching listings:", error);
        req.flash("error", "Error loading listings");
        res.redirect("/");
    }
};

module.exports.renderNewForm = (req, res) => {
    res.render("listings/new.ejs");
};

module.exports.showListing = async (req, res) => {
    let { id } = req.params;
    const listing = await Listing.findById(id).populate({ path: "reviews", populate: { path: "author" } }).populate("owner");
    if (!listing) {
        req.flash("error", "Listing you requested for does not exist");
        return res.redirect("/listings");
    };
    res.render("listings/show.ejs", { listing });
};

module.exports.renderEditForm = async (req, res) => {
    let { id } = req.params;
    const listing = await Listing.findById(id);
    if (!listing) {
        req.flash("error", "Listing you requested for does not exist");
        return res.redirect("/listings");
    };
    let originalImageUrl = listing.image.url;
    originalImageUrl = originalImageUrl.replace("/uploads", "/uploads/w_25");
    res.render("listings/edit.ejs", { listing, originalImageUrl });
}

module.exports.updateListing = async (req, res) => {
    try {
        const { id } = req.params;
        const { listing } = req.body;

        const existingListing = await Listing.findById(id);

        if (!existingListing) {
            req.flash("error", "Listing not found!");
            return res.redirect("/listings");
        }

        if (
            listing.location !== existingListing.location ||
            listing.country !== existingListing.country
        ) {
            existingListing.geometry = await geocodeLocation(
                listing.location,
                listing.country
            );
        }

        Object.assign(existingListing, listing);

        if (req.file) {
            existingListing.image = {
                url: req.file.path,
                filename: req.file.filename
            };
        }

        await existingListing.save();

        req.flash("success", "Listing Updated!");
        res.redirect(`/listings/${id}`);

    } catch (error) {
        console.error("Listing update error:", error);
        req.flash("error", error.message);
        res.redirect(`/listings/${req.params.id}/edit`);
    }
};
  
module.exports.destroyListing = async (req, res) => {
    let { id } = req.params;
    let deletedListing = await Listing.findByIdAndDelete(id);
    console.log(deletedListing);
    req.flash("success", "Listing Deleted Successfully!");
    res.redirect("/listings");
}