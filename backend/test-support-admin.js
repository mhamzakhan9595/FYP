import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import User from './src/models/User.js';
import SupportReport from './src/models/SupportReport.js';

const PORT = process.env.PORT || 3001;
const BASE_URL = `http://localhost:${PORT}/api`;

async function runTests() {
  console.log('🧪 Starting Support Reports Admin API Validation Tests...');

  try {
    // 1. Database connection
    console.log('🔌 Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB.');

    // 2. Setup/Seed test accounts
    const userWallet = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'.toLowerCase();
    const adminWallet = (process.env.ADMIN_WALLET || '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266').toLowerCase();

    // Create user if not exists
    let user = await User.findOne({ wallet: userWallet });
    if (!user) {
      user = await User.create({ wallet: userWallet, role: 'user' });
      console.log(`👤 Created test user account: ${userWallet}`);
    } else if (user.role !== 'user') {
      user.role = 'user';
      await user.save();
      console.log(`👤 Reset test user account role to: 'user'`);
    }

    // Create/Verify admin
    let admin = await User.findOne({ wallet: adminWallet });
    if (!admin) {
      admin = await User.create({ wallet: adminWallet, role: 'admin', isSuperAdmin: true });
      console.log(`👑 Created test admin account: ${adminWallet}`);
    } else if (admin.role !== 'admin') {
      admin.role = 'admin';
      await admin.save();
    }

    // Sign JWT tokens
    const userToken = jwt.sign({ wallet: userWallet }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const adminToken = jwt.sign({ wallet: adminWallet }, process.env.JWT_SECRET, { expiresIn: '1h' });

    console.log('🔑 JWT tokens generated successfully.');

    // 3. User submits a support report
    console.log('\n📝 Test 1: User submitting support report...');
    const reportPayload = {
      targetType: 'general',
      targetId: 'TestRef123',
      message: 'This is a validation test support report message.'
    };

    const submitRes = await axios.post(`${BASE_URL}/support/reports`, reportPayload, {
      headers: { Authorization: `Bearer ${userToken}` }
    });

    if (submitRes.data && submitRes.data.success) {
      console.log('✅ Support report submitted successfully. Report ID:', submitRes.data.id);
    } else {
      throw new Error('Support report submission response did not indicate success.');
    }

    const reportId = submitRes.data.id;

    // 4. Admin lists support reports
    console.log('\n🔍 Test 2: Admin listing support reports...');
    const listRes = await axios.get(`${BASE_URL}/admin/support-reports`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    if (listRes.data && listRes.data.success && Array.isArray(listRes.data.reports)) {
      const found = listRes.data.reports.find(r => r._id.toString() === reportId);
      if (found) {
        console.log('✅ Success: Admin list includes the newly submitted report.');
      } else {
        throw new Error('New support report not found in admin list.');
      }
    } else {
      throw new Error('Admin support reports list response structure invalid.');
    }

    // 5. Regular user attempts to update status (should fail with 403 or 401)
    console.log('\n🛡️ Test 3: Regular user attempting to update report status (should fail)...');
    try {
      await axios.patch(`${BASE_URL}/admin/support-reports/${reportId}/status`, { status: 'reviewed' }, {
        headers: { Authorization: `Bearer ${userToken}` }
      });
      throw new Error('Unauthorized user was allowed to update report status.');
    } catch (err) {
      if (err.response && (err.response.status === 403 || err.response.status === 401)) {
        console.log(`✅ Success: Unauthorized update rejected with status code ${err.response.status}.`);
      } else {
        throw err;
      }
    }

    // 6. Admin updates status to "reviewed"
    console.log('\n🔄 Test 4: Admin updating status to "reviewed"...');
    const updateReviewedRes = await axios.patch(`${BASE_URL}/admin/support-reports/${reportId}/status`, { status: 'reviewed' }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    if (updateReviewedRes.data && updateReviewedRes.data.success && updateReviewedRes.data.report.status === 'reviewed') {
      console.log('✅ Success: Report status updated to reviewed.');
    } else {
      throw new Error('Failed to update status to reviewed or response structure invalid.');
    }

    // 7. Admin updates status to "closed"
    console.log('\n🔄 Test 5: Admin updating status to "closed"...');
    const updateClosedRes = await axios.patch(`${BASE_URL}/admin/support-reports/${reportId}/status`, { status: 'closed' }, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    if (updateClosedRes.data && updateClosedRes.data.success && updateClosedRes.data.report.status === 'closed') {
      console.log('✅ Success: Report status updated to closed.');
    } else {
      throw new Error('Failed to update status to closed or response structure invalid.');
    }

    // Clean up test report from database
    console.log('\n🧹 Cleaning up test database data...');
    await SupportReport.findByIdAndDelete(reportId);
    console.log('✅ Temporary test report deleted.');

    console.log('\n🎉 ALL TESTS COMPLETED SUCCESSFULLY!');
  } catch (error) {
    console.error('\n❌ Test Failure:', error.message);
    if (error.response && error.response.data) {
      console.error('Response details:', error.response.data);
    }
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Database disconnected.');
  }
}

runTests();
