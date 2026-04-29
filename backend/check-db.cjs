const mongoose = require('mongoose');

(async () => {
  await mongoose.connect('mongodb://localhost:27017/blockpass');
  
  const counter = await mongoose.connection.db.collection('counters').findOne({ name: 'eventId' });
  const events = await mongoose.connection.db.collection('events').find({}, {
    projection: { eventId: 1, name: 1, status: 1, maxTickets: 1 }
  }).toArray();
  const tickets = await mongoose.connection.db.collection('tickets').find({}, {
    projection: { tokenId: 1, eventId: 1, owner: 1, isUsed: 1 }
  }).toArray();
  
  console.log('MongoDB Counter:', counter?.seq);
  console.log('\nEvents:');
  events.forEach(e => console.log(`  #${e.eventId}: ${e.name} [${e.status}] maxTickets=${e.maxTickets}`));
  console.log('\nTickets:');
  tickets.forEach(t => console.log(`  Token #${t.tokenId}: event=${t.eventId} owner=${t.owner?.substring(0,10)}... used=${t.isUsed}`));
  
  await mongoose.disconnect();
})();