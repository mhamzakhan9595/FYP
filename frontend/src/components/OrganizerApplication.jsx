import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { adminAPI } from '../services/api.js';
import { CheckCircle2, Clock3, XCircle, Send } from 'lucide-react';

const OrganizerApplication = () => {
  const { user } = useAuth();
  const [existingApp, setExistingApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState({}); // Track which fields user has interacted with
  const [form, setForm] = useState({
    fullName: '',
    organization: '',
    reason: '',
    experience: '',
    website: ''
  });

  // Real-time validation errors
  const [errors, setErrors] = useState({});

  useEffect(() => {
    checkExisting();
  }, []);

  // Real-time validation — runs on every form change
  useEffect(() => {
    const newErrors = {};
    const trimmed = {
      fullName: form.fullName.trim(),
      organization: form.organization.trim(),
      reason: form.reason.trim(),
      website: form.website.trim(),
    };

    // Full Name
    if (touched.fullName) {
      if (!trimmed.fullName) {
        newErrors.fullName = 'Full Name is required';
      } else if (trimmed.fullName.length < 2) {
        newErrors.fullName = 'Must be at least 2 characters';
      } else if (trimmed.fullName.length > 100) {
        newErrors.fullName = 'Must be at most 100 characters';
      }
    }

    // Organization
    if (touched.organization) {
      if (!trimmed.organization) {
        newErrors.organization = 'Organization is required';
      } else if (trimmed.organization.length < 2) {
        newErrors.organization = 'Must be at least 2 characters';
      } else if (trimmed.organization.length > 200) {
        newErrors.organization = 'Must be at most 200 characters';
      }
    }

    // Reason
    if (touched.reason) {
      if (!trimmed.reason) {
        newErrors.reason = 'Reason is required';
      } else if (trimmed.reason.length < 10) {
        newErrors.reason = `Must be at least 10 characters (${trimmed.reason.length}/10)`;
      } else if (trimmed.reason.length > 1000) {
        newErrors.reason = `Must be at most 1000 characters (${trimmed.reason.length}/1000)`;
      }
    }

    // Website (optional — only validate if non-empty and touched)
    if (touched.website && trimmed.website) {
      if (!/^https?:\/\/.+/.test(trimmed.website)) {
        newErrors.website = 'Must start with http:// or https://';
      } else if (trimmed.website.length > 200) {
        newErrors.website = 'Must be at most 200 characters';
      }
    }

    setErrors(newErrors);
  }, [form, touched]);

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

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleBlur = (field) => {
    setTouched(prev => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Mark all fields as touched to show all errors
    setTouched({
      fullName: true,
      organization: true,
      reason: true,
      website: true,
    });

    // Check if there are any errors
    if (Object.keys(errors).length > 0) {
      setMessage('❌ Please fix the errors above before submitting');
      return;
    }

    try {
      setSubmitting(true);
      setMessage('');

      const trimmed = {
        fullName: form.fullName.trim(),
        organization: form.organization.trim(),
        reason: form.reason.trim(),
        experience: form.experience.trim(),
        website: form.website.trim(),
      };

      const res = await adminAPI.submitApplication(trimmed);
      setMessage('✅ ' + res.message);
      setExistingApp(res.application);
    } catch (err) {
      if (err?.details && Array.isArray(err.details)) {
        setMessage('❌ ' + err.details.join('\n'));
      } else {
        setMessage('❌ ' + (err?.error || 'Submission failed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isFormValid = () => {
    return Object.keys(errors).length === 0 &&
      touched.fullName &&
      touched.organization &&
      touched.reason;
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>Loading...</div>;
  }

  // Already an organizer
  if (user?.role === 'organizer' || user?.role === 'admin') {
    return (
      <div style={{ textAlign: 'center', padding: '48px', color: '#e2e8f0' }}>
        <div style={{ marginBottom: '16px' }}><CheckCircle2 size={56} strokeWidth={1.8} aria-hidden="true" /></div>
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
        maxWidth: '600px', margin: '40px auto', padding: '32px',
        background: 'rgba(226, 213, 213, 0.05)', border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: '16px', color: '#e2e8f0'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ fontSize: '3rem', marginBottom: '12px' }}>
            {existingApp.status === 'pending' ? <Clock3 size={44} strokeWidth={1.8} aria-hidden="true" /> : existingApp.status === 'approved' ? <CheckCircle2 size={44} strokeWidth={1.8} aria-hidden="true" /> : <XCircle size={44} strokeWidth={1.8} aria-hidden="true" />}
          </div>
          <h2>Application Status</h2>
          <div style={{
            display: 'inline-block', padding: '6px 20px', borderRadius: '999px',
            background: `${statusColors[existingApp.status]}22`,
            color: statusColors[existingApp.status], fontWeight: 700, fontSize: '14px', marginTop: '8px'
          }}>
            {existingApp.status.toUpperCase()}
          </div>
        </div>
        <div style={{ display: 'grid', gap: '12px' }}>
          <div><label style={labelStyle}>Full Name</label><p style={{ margin: '4px 0 0' }}>{existingApp.fullName}</p></div>
          <div><label style={labelStyle}>Organization</label><p style={{ margin: '4px 0 0' }}>{existingApp.organization}</p></div>
          <div><label style={labelStyle}>Reason</label><p style={{ margin: '4px 0 0' }}>{existingApp.reason}</p></div>
          {existingApp.reviewNotes && (
            <div><label style={labelStyle}>Review Notes</label>
              <p style={{ margin: '4px 0 0', color: existingApp.status === 'rejected' ? '#ef4444' : '#10b981' }}>
                {existingApp.reviewNotes}
              </p>
            </div>
          )}
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '8px' }}>
            Submitted: {new Date(existingApp.createdAt).toLocaleDateString()}
            {existingApp.reviewedAt && ` · Reviewed: ${new Date(existingApp.reviewedAt).toLocaleDateString()}`}
          </div>
        {(existingApp.status === 'rejected') && (
    <button onClick={() => { setExistingApp(null); setMessage(''); }}
        style={{
            marginTop: '16px', padding: '12px', background: '#6366f1',
            color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600
        }}>
        Re-Apply
    </button>
)}
        </div>
      </div>
    );
  }

  // Show application form with real-time validation
  return (
    <div style={{
      maxWidth: '600px', margin: '40px auto', padding: '32px',
      background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: '16px', color: '#e2e8f0'
    }}>
      <h2 style={{ margin: '0 0 8px' }}>Apply to Become an Organizer</h2>
      <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '24px' }}>
        Fill out this form to request organizer privileges. An admin will review your application.
      </p>

      {message && (
        <div style={{
          padding: '12px 16px', borderRadius: '8px', marginBottom: '20px',
          background: message.startsWith('✅') ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
          color: message.startsWith('✅') ? '#10b981' : '#ef4444', fontSize: '14px',
          whiteSpace: 'pre-line'
        }}>
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gap: '16px' }}>
          {/* Full Name */}
          <div>
            <label style={labelStyle}>
              Full Name <span style={{ color: '#ef4444' }}>*</span>
              <span style={{ fontWeight: 400, color: '#64748b', fontSize: '11px', marginLeft: '8px' }}>
                {touched.fullName && !errors.fullName ? '✅' : ''}
              </span>
            </label>
            <input type="text" value={form.fullName}
              onChange={e => handleChange('fullName', e.target.value)}
              onBlur={() => handleBlur('fullName')}
              placeholder="Your full name or stage name"
              style={{
                ...inputStyle,
                borderColor: errors.fullName ? '#ef4444' : 'rgba(255,255,255,0.15)',
              }} />
            {errors.fullName && (
              <span style={{ color: '#ef4444', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                {errors.fullName}
              </span>
            )}
          </div>

          {/* Organization */}
          <div>
            <label style={labelStyle}>
              Organization <span style={{ color: '#ef4444' }}>*</span>
              <span style={{ fontWeight: 400, color: '#64748b', fontSize: '11px', marginLeft: '8px' }}>
                {touched.organization && !errors.organization ? '✅' : ''}
              </span>
            </label>
            <input type="text" value={form.organization}
              onChange={e => handleChange('organization', e.target.value)}
              onBlur={() => handleBlur('organization')}
              placeholder="Company, venue, or group name"
              style={{
                ...inputStyle,
                borderColor: errors.organization ? '#ef4444' : 'rgba(255,255,255,0.15)',
              }} />
            {errors.organization && (
              <span style={{ color: '#ef4444', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                {errors.organization}
              </span>
            )}
          </div>

          {/* Reason */}
          <div>
            <label style={labelStyle}>
              Reason for Applying <span style={{ color: '#ef4444' }}>*</span>
              <span style={{ fontWeight: 400, color: '#64748b', fontSize: '11px', marginLeft: '8px' }}>
                {form.reason.trim().length > 0 ? `${form.reason.trim().length}/1000` : ''}
                {touched.reason && !errors.reason ? ' ✅' : ''}
              </span>
            </label>
            <textarea value={form.reason}
              onChange={e => handleChange('reason', e.target.value)}
              onBlur={() => handleBlur('reason')}
              placeholder="Why do you want to become an organizer? What kind of events will you create?"
              rows={4}
              style={{
                ...inputStyle,
                borderColor: errors.reason ? '#ef4444' : 'rgba(255,255,255,0.15)',
              }} />
            {errors.reason && (
              <span style={{ color: '#ef4444', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                {errors.reason}
              </span>
            )}
          </div>

          {/* Experience */}
          <div>
            <label style={labelStyle}>
              Previous Experience <span style={{ color: '#64748b', fontWeight: 400 }}>(optional)</span>
            </label>
            <textarea value={form.experience}
              onChange={e => handleChange('experience', e.target.value)}
              placeholder="Have you organized events before? Tell us about it."
              rows={2} style={inputStyle} />
          </div>

          {/* Website */}
          <div>
            <label style={labelStyle}>
              Website / Social Media <span style={{ color: '#64748b', fontWeight: 400 }}>(optional)</span>
              <span style={{ fontWeight: 400, color: '#64748b', fontSize: '11px', marginLeft: '8px' }}>
                {touched.website && form.website.trim() && !errors.website ? '✅' : ''}
              </span>
            </label>
            <input type="text" value={form.website}
              onChange={e => handleChange('website', e.target.value)}
              onBlur={() => handleBlur('website')}
              placeholder="https://..."
              style={{
                ...inputStyle,
                borderColor: errors.website ? '#ef4444' : 'rgba(255,255,255,0.15)',
              }} />
            {errors.website && (
              <span style={{ color: '#ef4444', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                {errors.website}
              </span>
            )}
          </div>
        </div>

        <button type="submit" disabled={submitting || !isFormValid()}
          style={{
            marginTop: '24px', width: '100%', padding: '14px',
            background: submitting || !isFormValid() ? '#4b4f7c' : '#6366f1',
            color: '#fff', border: 'none', borderRadius: '10px',
            cursor: submitting || !isFormValid() ? 'not-allowed' : 'pointer',
            fontSize: '16px', fontWeight: 600,
            opacity: submitting || !isFormValid() ? 0.7 : 1,
          }}>
          {submitting ? 'Submitting...' : (<><Send size={16} strokeWidth={1.8} style={{ marginRight: 8 }} aria-hidden="true" />Submit Application</>)}
        </button>
      </form>
    </div>
  );
};

const labelStyle = {
  display: 'block', fontSize: '13px', color: '#0a0a0a', marginBottom: '6px', fontWeight: 600
};

const inputStyle = {
  width: '100%', padding: '10px 14px',
  background: 'rgba(124, 38, 38, 0.06)',
  border: '1px solid rgba(255,255,255,0.15)',
  borderRadius: '8px', color: '#e2e8f0', fontSize: '14px',
  boxSizing: 'border-box', resize: 'vertical',
  transition: 'border-color 0.2s ease',
};

export default OrganizerApplication;