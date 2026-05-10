import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { adminAPI } from '../services/api.js';
import { CheckCircle2, Clock3, XCircle, Send } from 'lucide-react';
import './OrganizerApplication.css';

const OrganizerApplication = () => {
  const { user } = useAuth();
  const [existingApp, setExistingApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState({});
  const [form, setForm] = useState({
    fullName: '',
    organization: '',
    reason: '',
    experience: '',
    website: '',
  });

  const [errors, setErrors] = useState({});

  useEffect(() => {
    checkExisting();
  }, []);

  useEffect(() => {
    const newErrors = {};
    const trimmed = {
      fullName: form.fullName.trim(),
      organization: form.organization.trim(),
      reason: form.reason.trim(),
      website: form.website.trim(),
    };

    if (touched.fullName) {
      if (!trimmed.fullName) {
        newErrors.fullName = 'Full Name is required';
      } else if (trimmed.fullName.length < 2) {
        newErrors.fullName = 'Must be at least 2 characters';
      } else if (trimmed.fullName.length > 100) {
        newErrors.fullName = 'Must be at most 100 characters';
      }
    }

    if (touched.organization) {
      if (!trimmed.organization) {
        newErrors.organization = 'Organization is required';
      } else if (trimmed.organization.length < 2) {
        newErrors.organization = 'Must be at least 2 characters';
      } else if (trimmed.organization.length > 200) {
        newErrors.organization = 'Must be at most 200 characters';
      }
    }

    if (touched.reason) {
      if (!trimmed.reason) {
        newErrors.reason = 'Reason is required';
      } else if (trimmed.reason.length < 10) {
        newErrors.reason = `Must be at least 10 characters (${trimmed.reason.length}/10)`;
      } else if (trimmed.reason.length > 1000) {
        newErrors.reason = `Must be at most 1000 characters (${trimmed.reason.length}/1000)`;
      }
    }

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
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setTouched({
      fullName: true,
      organization: true,
      reason: true,
      website: true,
    });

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

  const isFormValid = () =>
    Object.keys(errors).length === 0 && touched.fullName && touched.organization && touched.reason;

  if (loading) {
    return (
      <div className="organizer-application organizer-application--center">
        <p className="ticket-subtle">Loading…</p>
      </div>
    );
  }

  if (user?.role === 'organizer' || user?.role === 'admin') {
    return (
      <div className="organizer-application organizer-application--center">
        <div className="organizer-application__status-icon">
          <CheckCircle2 size={56} strokeWidth={1.8} aria-hidden="true" />
        </div>
        <h2 className="organizer-application__title">You&apos;re already an organizer</h2>
        <p className="organizer-application__lead">
          Go to{' '}
          <Link to="/organizer" className="organizer-application__hub-link">
            Organizer Hub
          </Link>{' '}
          to create events.
        </p>
      </div>
    );
  }

  if (existingApp) {
    const pillClass =
      existingApp.status === 'pending'
        ? 'organizer-application__status-pill organizer-application__status-pill--pending'
        : existingApp.status === 'approved'
          ? 'organizer-application__status-pill organizer-application__status-pill--approved'
          : 'organizer-application__status-pill organizer-application__status-pill--rejected';

    return (
      <div className="organizer-application">
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div className="organizer-application__status-icon">
            {existingApp.status === 'pending' ? (
              <Clock3 size={44} strokeWidth={1.8} aria-hidden="true" />
            ) : existingApp.status === 'approved' ? (
              <CheckCircle2 size={44} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <XCircle size={44} strokeWidth={1.8} aria-hidden="true" />
            )}
          </div>
          <h2 className="organizer-application__title">Application status</h2>
          <div className={pillClass}>{existingApp.status.toUpperCase()}</div>
        </div>
        <div className="organizer-application__grid">
          <div>
            <span className="organizer-application__label">Full name</span>
            <p style={{ margin: '4px 0 0' }}>{existingApp.fullName}</p>
          </div>
          <div>
            <span className="organizer-application__label">Organization</span>
            <p style={{ margin: '4px 0 0' }}>{existingApp.organization}</p>
          </div>
          <div>
            <span className="organizer-application__label">Reason</span>
            <p style={{ margin: '4px 0 0' }}>{existingApp.reason}</p>
          </div>
          {existingApp.reviewNotes && (
            <div>
              <span className="organizer-application__label">Review notes</span>
              <p
                className="organizer-application__review-notes"
                style={{
                  margin: '4px 0 0',
                  color: existingApp.status === 'rejected' ? 'var(--danger-dark)' : 'var(--success-dark)',
                }}
              >
                {existingApp.reviewNotes}
              </p>
            </div>
          )}
          <div className="organizer-application__meta">
            Submitted: {new Date(existingApp.createdAt).toLocaleDateString()}
            {existingApp.reviewedAt && ` · Reviewed: ${new Date(existingApp.reviewedAt).toLocaleDateString()}`}
          </div>
          {existingApp.status === 'rejected' && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 16 }}
              onClick={() => {
                setExistingApp(null);
                setMessage('');
              }}
            >
              Re-apply
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="organizer-application">
      <h2 className="organizer-application__title">Apply to become an organizer</h2>
      <p className="organizer-application__lead">
        Fill out this form to request organizer privileges. An admin will review your application.
      </p>

      {message && (
        <div
          className={`organizer-application__message ${
            message.startsWith('✅') ? 'organizer-application__message--ok' : 'organizer-application__message--err'
          }`}
        >
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="organizer-application__form-grid">
          <div>
            <label className="organizer-application__label" htmlFor="org-app-name">
              Full name <span className="organizer-application__required">*</span>
              <span className="organizer-application__field-hint">
                {touched.fullName && !errors.fullName ? '✓' : ''}
              </span>
            </label>
            <input
              id="org-app-name"
              type="text"
              className={`organizer-application__input${errors.fullName ? ' organizer-application__input--error' : ''}`}
              value={form.fullName}
              onChange={(e) => handleChange('fullName', e.target.value)}
              onBlur={() => handleBlur('fullName')}
              placeholder="Your full name or stage name"
            />
            {errors.fullName && <span className="organizer-application__error-text">{errors.fullName}</span>}
          </div>

          <div>
            <label className="organizer-application__label" htmlFor="org-app-org">
              Organization <span className="organizer-application__required">*</span>
              <span className="organizer-application__field-hint">
                {touched.organization && !errors.organization ? '✓' : ''}
              </span>
            </label>
            <input
              id="org-app-org"
              type="text"
              className={`organizer-application__input${errors.organization ? ' organizer-application__input--error' : ''}`}
              value={form.organization}
              onChange={(e) => handleChange('organization', e.target.value)}
              onBlur={() => handleBlur('organization')}
              placeholder="Company, venue, or group name"
            />
            {errors.organization && (
              <span className="organizer-application__error-text">{errors.organization}</span>
            )}
          </div>

          <div>
            <label className="organizer-application__label" htmlFor="org-app-reason">
              Reason for applying <span className="organizer-application__required">*</span>
              <span className="organizer-application__field-hint">
                {form.reason.trim().length > 0 ? `${form.reason.trim().length}/1000` : ''}
                {touched.reason && !errors.reason ? ' ✓' : ''}
              </span>
            </label>
            <textarea
              id="org-app-reason"
              className={`organizer-application__textarea${errors.reason ? ' organizer-application__input--error' : ''}`}
              value={form.reason}
              onChange={(e) => handleChange('reason', e.target.value)}
              onBlur={() => handleBlur('reason')}
              placeholder="Why do you want to become an organizer? What kind of events will you create?"
              rows={4}
            />
            {errors.reason && <span className="organizer-application__error-text">{errors.reason}</span>}
          </div>

          <div>
            <label className="organizer-application__label" htmlFor="org-app-exp">
              Previous experience <span className="organizer-application__optional">(optional)</span>
            </label>
            <textarea
              id="org-app-exp"
              className="organizer-application__textarea"
              value={form.experience}
              onChange={(e) => handleChange('experience', e.target.value)}
              placeholder="Have you organized events before? Tell us about it."
              rows={2}
            />
          </div>

          <div>
            <label className="organizer-application__label" htmlFor="org-app-web">
              Website / social <span className="organizer-application__optional">(optional)</span>
              <span className="organizer-application__field-hint">
                {touched.website && form.website.trim() && !errors.website ? '✓' : ''}
              </span>
            </label>
            <input
              id="org-app-web"
              type="text"
              className={`organizer-application__input${errors.website ? ' organizer-application__input--error' : ''}`}
              value={form.website}
              onChange={(e) => handleChange('website', e.target.value)}
              onBlur={() => handleBlur('website')}
              placeholder="https://..."
            />
            {errors.website && <span className="organizer-application__error-text">{errors.website}</span>}
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary organizer-application__submit"
          disabled={submitting || !isFormValid()}
        >
          {submitting ? (
            'Submitting…'
          ) : (
            <>
              <Send size={16} strokeWidth={1.8} style={{ marginRight: 8 }} aria-hidden="true" />
              Submit application
            </>
          )}
        </button>
      </form>
    </div>
  );
};

export default OrganizerApplication;
