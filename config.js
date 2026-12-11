// =====================================================================
//  🎄 EDIT THIS FILE to set up your crawl. Nothing else needs changing.
// =====================================================================
//
//  To get lat/lng for a bar: open Google Maps, right-click the bar,
//  and click the coordinates at the top of the menu to copy them.
//
window.CRAWL = {
  title: "Jingle Bell Bar Crawl",
  host: "From the Bronx to Inwood, one Broadway bar at a time",
  date: "Wednesday, December 23, 2026",
  startTime: "2:36 PM",
  meetingSpot: "Tortoise & Hare, 6115 Broadway, Bronx",
  dressCode: "Ugly Christmas sweaters strongly encouraged",

  rules: [
    "1 drink per bar MINIMUM.",
    "Add a photo of your drink at every stop.",
    "Stops go in order.",
    "Don't forget your water! 💧",
  ],

  // true  = a stop unlocks only after a drink is logged at the stop before it
  requireOrder: true,

  // 💧 Water round reminder after every N bars (set to 0 to turn off)
  waterEvery: 2,

  // true  = guests must be physically near the bar to upload (uses phone GPS)
  checkLocation: false,
  checkRadiusMeters: 150,

  // ---------------------------------------------------------------
  //  SHARED PHOTO FEED (so everyone sees everyone's drinks)
  //  Paste your Supabase project URL + anon key here. See README.
  //  Leave blank and photos stay on each person's own phone.
  // ---------------------------------------------------------------
  supabase: {
    url: "https://xteyzrevembtudrvzplj.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0ZXl6cmV2ZW1idHVkcnZ6cGxqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5OTc5NzMsImV4cCI6MjExMjU3Mzk3M30.JA1Z53w_aRNMd2bg41z6cdtRBGhX_WAnpOWbw1k_djw",
    bucket: "crawl-photos",
  },

  // Stops in crawl order, heading south down Broadway.
  // "note" shows under each bar. Hours are from Google; call ahead since holiday hours can change.
  stops: [
    { name: "Tortoise & Hare",       address: "6115 Broadway, Bronx",        time: "2:36 PM", note: "Meet here! Bar opens at 3 PM on Wednesdays", lat: 40.8941853, lng: -73.8967473 },
    { name: "The Last Stop",         address: "5977 Broadway, Bronx",        time: "4:00 PM", note: "Opens 4 PM, happy hour until 8", lat: 40.8897041, lng: -73.8985571 },
    { name: "The Punch Bowl",        address: "5820 Broadway, Bronx",        time: "4:40 PM", note: "Cash only 💵", lat: 40.8851227, lng: -73.9002439 },
    { name: "Bronx Alehouse",        address: "216 W 238th St, Bronx",       time: "5:15 PM", note: "Just around the corner from Broadway", lat: 40.8846317, lng: -73.899705 },
    { name: "Playoffs Sport Lounge", address: "5668 Broadway, Bronx",        time: "5:50 PM", note: "Opens 5 PM, happy hour 5 to 8", lat: 40.8807045, lng: -73.9026152 },
    { name: "Keenan's Bar",          address: "5588 Broadway, Bronx",        time: "6:25 PM", note: "Cash only 💵", lat: 40.8791341, lng: -73.9043419 },
    { name: "The Bronx Public",      address: "170 W 231st St, Bronx",       time: "7:00 PM", note: "Last Bronx stop. Next we cross the Broadway Bridge!", lat: 40.8782466, lng: -73.9034416 },
    { name: "Liffy II Bar",          address: "5009 Broadway, Manhattan",    time: "7:50 PM", note: "About a 20 min walk over the bridge", lat: 40.8692514, lng: -73.9173463 },
    { name: "Inwood Local",          address: "4957 Broadway, Manhattan",    time: "8:25 PM", note: "Wine bar & beer garden", lat: 40.8681414, lng: -73.9206706 },
    { name: "Tubby Hook Tavern",     address: "4946 Broadway, Manhattan",    time: "9:00 PM", note: "Right across the street", lat: 40.8677156, lng: -73.9206796 },
    { name: "Inwood Bar & Grill",    address: "4892 Broadway, Manhattan",    time: "9:35 PM", note: "🎉 Final stop!", lat: 40.8670557, lng: -73.9224569 },
  ],
};
