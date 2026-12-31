import React, { useState, useEffect } from 'react';
import { PageContainer, Card, Input, Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import * as authService from '../services/authService';

export function LoginPage({ onNavigate }) {
  const { login } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'forgot' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(false);

  // Auto-switch to reset form when landing from ?resetToken=...
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('resetToken');
    if (token) {
      setResetToken(token);
      setMode('reset');
    }
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!email.includes('@')) nextErrors.email = 'Please enter a valid email address.';
    if (!password) nextErrors.password = 'Password is required.';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setLoading(true);
    setFeedback('');
    try {
      const user = await login({ email, password });
      const role = user?.role || 'DONOR';
      if (role === 'NGO') onNavigate('ngo-dashboard');
      else if (role === 'VOLUNTEER') onNavigate('volunteer-dashboard');
      else if (role === 'ADMIN') onNavigate('admin-dashboard');
      else onNavigate('donor-dashboard');
    } catch (err) {
      setErrors({ email: err.message || 'Invalid email or password.' });
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setErrors({ email: 'Please enter a valid email address.' });
      return;
    }
    setLoading(true);
    setErrors({});
    setFeedback('');
    try {
      const res = await authService.forgotPassword(email.trim().toLowerCase());
      setFeedback(
        res?.devResetToken
          ? `Reset instructions issued. Dev token: ${res.devResetToken}`
          : 'If an account exists with that email address, reset instructions have been issued.'
      );
      if (res?.devResetToken) {
        setResetToken(res.devResetToken);
      }
      setMode('reset');
    } catch (err) {
      setErrors({ email: err.message || 'Unable to process password reset request.' });
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!resetToken.trim() || resetToken.trim().length < 32) {
      nextErrors.token = 'Please enter a valid reset token.';
    }
    if (newPassword.length < 8) {
      nextErrors.newPassword = 'Password must be at least 8 characters and include a letter and number.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setLoading(true);
    setErrors({});
    setFeedback('');
    try {
      await authService.resetPassword({ token: resetToken.trim(), newPassword });
      setFeedback('Password updated successfully. Please sign in with your new password.');
      setPassword('');
      setNewPassword('');
      setResetToken('');
      setMode('login');
    } catch (err) {
      setErrors({ token: err.message || 'Unable to reset password.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer
      eyebrow="Authentication"
      title={
        mode === 'forgot'
          ? 'Reset Your Password'
          : mode === 'reset'
          ? 'Set a New Password'
          : 'Sign In to FoodCircle'
      }
      subtitle={
        mode === 'forgot'
          ? 'Enter your account email to receive a single-use password reset token.'
          : mode === 'reset'
          ? 'Paste your single-use reset token and choose a strong new password.'
          : 'Access your active organization or volunteer dispatch account.'
      }
    >
      <div className="auth-shell">
        {feedback && (
          <div className="fc-alert fc-alert-success" style={{ marginBottom: '1rem', wordBreak: 'break-word' }}>
            <span>✓ {feedback}</span>
          </div>
        )}

        {mode === 'login' && (
          <Card title="Account Credentials">
            <form onSubmit={handleLogin} className="form-stack" noValidate>
              <Input
                id="login-email"
                type="email"
                label="Email Address"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((p) => ({ ...p, email: '' }));
                }}
                error={errors.email}
                placeholder="you@organization.org"
                required
              />
              <Input
                id="login-password"
                type="password"
                label="Password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrors((p) => ({ ...p, password: '' }));
                }}
                error={errors.password}
                placeholder="Enter your account password"
                required
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.5rem' }}>
                <Button type="submit" size="lg" disabled={loading}>
                  {loading ? 'Signing In...' : 'Sign In'}
                </Button>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setErrors({});
                      setFeedback('');
                      setMode('forgot');
                    }}
                  >
                    Forgot password?
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => onNavigate('signup')}>
                    Register
                  </Button>
                </div>
              </div>
            </form>
          </Card>
        )}

        {mode === 'forgot' && (
          <Card title="Request Password Reset">
            <form onSubmit={handleForgot} className="form-stack" noValidate>
              <Input
                id="forgot-email"
                type="email"
                label="Registered Email Address"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((p) => ({ ...p, email: '' }));
                }}
                error={errors.email}
                placeholder="you@organization.org"
                required
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <Button type="submit" disabled={loading}>
                  {loading ? 'Sending...' : 'Request Reset Token'}
                </Button>
                <Button type="button" variant="ghost" onClick={() => { setErrors({}); setMode('login'); }}>
                  ← Back to Sign In
                </Button>
              </div>
            </form>
          </Card>
        )}

        {mode === 'reset' && (
          <Card title="Confirm New Password">
            <form onSubmit={handleReset} className="form-stack" noValidate>
              <Input
                id="reset-token"
                label="Reset Token"
                value={resetToken}
                onChange={(e) => {
                  setResetToken(e.target.value);
                  setErrors((p) => ({ ...p, token: '' }));
                }}
                error={errors.token}
                placeholder="Paste your 64-character reset token"
                required
              />
              <Input
                id="reset-new-password"
                type="password"
                label="New Password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setErrors((p) => ({ ...p, newPassword: '' }));
                }}
                error={errors.newPassword}
                placeholder="Min 8 chars, include letter & number"
                required
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <Button type="submit" disabled={loading}>
                  {loading ? 'Updating...' : 'Update Password'}
                </Button>
                <Button type="button" variant="ghost" onClick={() => { setErrors({}); setMode('login'); }}>
                  ← Back to Sign In
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}

export default LoginPage;
