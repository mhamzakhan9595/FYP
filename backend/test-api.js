import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001/api';

async function testAPI() {
  console.log('🧪 Testing BlockPass Backend APIs...\n');

  try {
    // Test Health Check
    console.log('1. Testing Health Check...');
    const healthResponse = await fetch(`${BASE_URL}/health`);
    const healthData = await healthResponse.json();
    console.log('✅ Health Check:', healthData);

    // Test Event Creation
    console.log('\n2. Testing Event Creation...');
    const eventData = {
      name: 'Test Concert 2025',
      description: 'An amazing test concert',
      organizer: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
      date: '2025-12-31T20:00:00Z',
      venue: 'Test Arena',
      maxTickets: 1000,
      ticketPrice: '100000000000000000', // 0.1 ETH in wei
      royaltyBps: 500,
      maxResales: 3
    };

    const eventResponse = await fetch(`${BASE_URL}/events/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(eventData)
    });
    const eventResult = await eventResponse.json();
    console.log('✅ Event Created:', eventResult);

    // Test Ticket Minting
    console.log('\n3. Testing Ticket Minting...');
    const mintData = {
      eventId: eventResult.event.eventId,
      to: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
      count: 2,
      maxResales: 3
    };

    const mintResponse = await fetch(`${BASE_URL}/tickets/mint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mintData)
    });
    const mintResult = await mintResponse.json();
    console.log('✅ Tickets Minted:', mintResult);

    // Test QR Generation
    console.log('\n4. Testing QR Generation...');
    const qrResponse = await fetch(`${BASE_URL}/qr/generate/0`);
    const qrResult = await qrResponse.json();
    console.log('✅ QR Generated:', qrResult);

    // Test Get Events
    console.log('\n5. Testing Get Events...');
    const eventsResponse = await fetch(`${BASE_URL}/events/list`);
    const eventsResult = await eventsResponse.json();
    console.log('✅ Events Retrieved:', eventsResult.events.length, 'events');

    // Test Get Tickets
    console.log('\n6. Testing Get Tickets...');
    const ticketsResponse = await fetch(`${BASE_URL}/tickets/owned/0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`);
    const ticketsResult = await ticketsResponse.json();
    console.log('✅ Tickets Retrieved:', ticketsResult.tickets.length, 'tickets');

    console.log('\n🎉 All API tests completed successfully!');
    
  } catch (error) {
    console.error('❌ API Test Error:', error);
  }
}

testAPI();