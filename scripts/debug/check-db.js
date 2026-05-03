//D:\uiChange\TILL_PROGREESS\Till_ProgressFYP\FYP\scripts\debug\check-db.js
//After creating an event, check if it's in DB	node scripts/debug/check-db.js
//After admin approves, check event status	node scripts/debug/check-db.js
const mongoose = require("mongoose");

async function checkDB() {
  await mongoose.connect("mongodb://localhost:27017/blockpass");
  const db = mongoose.connection.db;
  
  const events = await db.collection("events").find({}, {
    projection: { eventId: 1, title: 1, maxTickets: 1, status: 1, onChainId: 1, organizer: 1 }
  }).toArray();
  
  console.log("=== MONGODB EVENTS ===");
  console.log(`Total events: ${events.length}`);
  events.forEach(e => {
    console.log(`\nEvent #${e.eventId}: ${e.title}`);
    console.log(`  Status: ${e.status}`);
    console.log(`  Max Tickets: ${e.maxTickets}`);
    console.log(`  On-Chain ID: ${e.onChainId || "NOT SET"}`);
    console.log(`  Organizer: ${e.organizer}`);
  });
  
  await mongoose.disconnect();
}

checkDB().catch(console.error);