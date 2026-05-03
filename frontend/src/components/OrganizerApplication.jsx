import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { adminAPI } from '../services/api.js';

const OrganizerApplication = () => {
  const { user } = useAuth();
  const [existingApp, setExistingApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    organization: '',
    reason: '',
    experience: '',
    website: ''
  });

  useEffect(() => {
    checkExisting();
  }, []);

  const checkExisting = async () => {
    try {
      const res = await adminAPI.getMyApplication();
      setExistingApp(res.application);
    } catch (err) {
      console.error('Check application error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setMessage('');

      if (!form.fullName || !form.organization || !form.reason) {
        setMessage('❌ Full Name, Organization, and Reason are required');
        return;
      }

      const res = await adminAPI.submitApplication(form);
      setMessage('✅ ' + res.message);
      setExistingApp(res.application);
    } catch (err) {
      setMessage('❌ ' + (err?.error || 'Submission failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>Loading...</div>;
  }

  // Already an organizer
  if (user?.role === 'organizer' || user?.role === 'admin') {
    return (
      <div style={{ 
        textAlign: 'center', 
        padding: '48px',
        color: '#e2e8f0' 
      }}>
        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>✅</div>
        <h2>You're already an Organizer!</h2>
        <p style={{ color: '#94a3b8' }}>
          Go to <a href="/organizer" style={{ color: '#6366f1' }}>Organizer Hub</a> to create events.
        </p>
      </div>
    );
  }

  // Show existing application
  if (existingApp) {
    const statusColors = {
      pending: '#f59e0b',
      approved: '#10b981',
      rejected: '#ef4444'
    };

    return (
      <div style={{
        maxWidth: '600px',
        margin: '40px auto',
        padding: '32px',
        background: 'rgba(255,255,255,0.05)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: '16px',
        color: '#e2e8f0'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ fontSize: '3rem', marginBottom: '12px' }}>
            {existingApp.status === 'pending' ? '⏳' : existingApp.status === 'approved' ? '✅' : '❌'}
          </div>
          <h2>Application Status</h2>
          <div style={{
            display: 'inline-block',
            padding: '6px 20px',
            borderRadius: '999px',
            background: `${statusColors[existingApp.status]}22`,
            color: statusColors[existingApp.status],
            fontWeight: 700,
            fontSize: '14px',
            marginTop: '8px'
          }}>
            {existingApp.status.toUpperCase()}
          </div>
        </div>

        <div style={{ display: 'grid', gap: '12px' }}>
          <div>
            <label style={{ color: '#94a3b8', fontSize: '13px' }}>Full Name</label>
            <p style={{ margin: '4px 0 0' }}>{existingApp.fullName}</p>
          </div>
          <div>
            <label style={{ color: '#94a3b8', fontSize: '13px' }}>Organization</label>
            <p style={{ margin: '4px 0 0' }}>{existingApp.organization}</p>
          </div>
          <div>
            <label style={{ color: '#94a3b8', fontSize: '13px' }}>Reason</label>
            <p style={{ margin: '4px 0 0' }}>{existingApp.reason}</p>
          </div>
          {existingApp.reviewNotes && (
            <div>
              <label style={{ color: '#94a3b8', fontSize: '13px' }}>Review Notes</label>
              <p style={{ margin: '4px 0 0', color: existingApp.status === 'rejected' ? '#ef4444' : '#10b981' }}>
                {existingApp.reviewNotes}
              </p>
            </div>
          )}
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '8px' }}>
            Submitted: {new Date(existingApp.createdAt).toLocaleDateString()}
            {existingApp.reviewedAt && ` · Reviewed: ${new Date(existingApp.reviewedAt).toLocaleDateString()}`}
          </div>

          {existingApp.status === 'rejected' && (
            <button
              onClick={() => { setExistingApp(null); setMessage(''); }}
              style={{
                marginTop: '16px',
                padding: '12px',
                background: '#6366f1',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: 600
              }}>
              Re-Apply
            </button>
          )}
        </div>
      </div>
    );
  }

  // Show application form
  return (
    <div style={{
      maxWidth: '600px',
      margin: '40px auto',
      padding: '32px',
      background: 'rgba(255,255,255,0.05)',
      border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: '16px',
      color: '#e2e8f0'
    }}>
      <h2 style={{ margin: '0 0 8px' }}>🎯 Apply to Become an Organizer</h2>
      <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '24px' }}>
        Fill out this form to request organizer privileges. An admin will review your application.
      </p>

      {message && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '8px',
          marginBottom: '20px',
          background: message.startsWith('✅') ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
          color: message.startsWith('✅') ? '#10b981' : '#ef4444',
          fontSize: '14px'
        }}>
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gap: '16px' }}>
          <div>
            <label style={labelStyle}>Full Name *</label>
            <input type="text" value={form.fullName}
              onChange={e => handleChange('fullName', e.target.value)}
              placeholder="Your full name or stage name"
              required style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Organization *</label>
            <input type="text" value={form.organization}
              onChange={e => handleChange('organization', e.target.value)}
              placeholder="Company, venue, or group name"
              required style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Reason for Applying *</label>
            <textarea value={form.reason}
              onChange={e => handleChange('reason', e.target.value)}
              placeholder="Why do you want to become an organizer? What kind of events will you create?"
              rows={4} required style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Previous Experience</label>
            <textarea value={form.experience}
              onChange={e => handleChange('experience', e.target.value)}
              placeholder="Have you organized events before? Tell us about it."
              rows={2} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Website / Social Media</label>
            <input type="text" value={form.website}
              onChange={e => handleChange('website', e.target.value)}
              placeholder="https://..."
              style={inputStyle} />
          </div>
        </div>

        <button type="submit" disabled={submitting}
          style={{
            marginTop: '24px',
            width: '100%',
            padding: '14px',
            background: submitting ? '#4b4f7c' : '#6366f1',
            color: '#fff',
            border: 'none',
            borderRadius: '10px',
            cursor: submitting ? 'not-allowed' : 'pointer',
            fontSize: '16px',
            fontWeight: 600
          }}>
          {submitting ? 'Submitting...' : '📤 Submit Application'}
        </button>
      </form>
    </div>
  );
};

const labelStyle = {
  display: 'block',
  fontSize: '13px',
  color: '#94a3b8',
  marginBottom: '6px',
  fontWeight: 600
};

const inputStyle = {
  width: '100%',
  padding: '10px 14px',
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.15)',
  borderRadius: '8px',
  color: '#e2e8f0',
  fontSize: '14px',
  boxSizing: 'border-box',
  resize: 'vertical'
};

export default OrganizerApplication;