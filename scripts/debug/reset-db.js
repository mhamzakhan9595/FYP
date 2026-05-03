//(Reset MongoDB only)
// scripts/reset-db.js
// Run: node scripts/reset-db.js

const { execSync } = require('child_process');

console.log('\n========================================');
console.log('🗄️  RESETTING MONGODB ONLY');
console.log('========================================\n');

console.log('Connecting to MongoDB...');

// Use mongosh to clear all collections
try {
    execSync(`mongosh --eval "
        use blockpass;
        db.users.deleteMany({});
        db.events.deleteMany({});
        db.tickets.deleteMany({});
        db.listings.deleteMany({});
        db.authchallenges.deleteMany({});
        db.processedevents.deleteMany({});
        db.systemstates.deleteMany({});
        db.counters.updateOne({ name: 'eventId' }, { $set: { seq: 0 } }, { upsert: true });
        print('✅ MongoDB reset complete');
    "`, { stdio: 'inherit' });
} catch (err) {
    console.log('❌ Error:', err.message);
}

console.log('\n✅ MongoDB reset complete!');
console.log('Restart backend to see changes.\n');