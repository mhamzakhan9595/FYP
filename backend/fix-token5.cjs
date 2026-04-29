const mongoose = require('mongoose');

(async () => {
  await mongoose.connect('mongodb://localhost:27017/blockpass');
  
  // Token #5 was sold to user 0x7099...
  await mongoose.connection.db.collection('tickets').updateOne(
    { tokenId: 5 },
    { $set: { owner: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8', resaleCount: 1, lastUpdated: new Date() } }
  );
  
  console.log('Token #5 ownership updated');
  
  // Also update the listing to inactive
  await mongoose.connection.db.collection('listings').updateMany(
    { tokenId: 5, active: true },
    { $set: { active: false, buyer: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8', soldAt: new Date() } }
  );
  
  console.log('Listing for token #5 deactivated');
  
  // Show final state
  const ticket = await mongoose.connection.db.collection('tickets').findOne({ tokenId: 5 });
  console.log('Token #5:', { owner: ticket.owner, resaleCount: ticket.resaleCount });
  
  await mongoose.disconnect();
  console.log('Done');
})();