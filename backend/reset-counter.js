// reset-counter.js
import mongoose from 'mongoose';

async function reset() {
  await mongoose.connect('mongodb://localhost:27017/blockpass');
  
  // Delete all events
  const eventsDeleted = await mongoose.connection.db.collection('events').deleteMany({});
  console.log(`Events deleted: ${eventsDeleted.deletedCount}`);
  
  // Set counter to 10 — safely above any existing on-chain event IDs
  await mongoose.connection.db.collection('counters').updateOne(
    { name: 'eventId' },
    { $set: { seq: 10 } },
    { upsert: true }
  );
  console.log('Counter set to 10');
  
  // Verify
  const counter = await mongoose.connection.db.collection('counters').findOne({ name: 'eventId' });
  console.log('Counter value:', counter?.seq);
  
  await mongoose.disconnect();
  console.log('✅ Done');
}

reset().catch(console.error);