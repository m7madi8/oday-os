import { useState, useEffect } from 'react';
import { C } from '../theme';
import { isDesktop } from '../lib/desktop';
import { apiConfigurationError, getRuntimeServerUrl, isApiConfigured, persistServerUrl } from '../lib/env';
import { securityApi } from '../lib/api/security';
import { useAuth } from '../lib/auth/AuthProvider';
import LoginScreen from './LoginScreen';

function taggedError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

export function Login() {
  const { authenticate, applySession } = useAuth();
  const [serverUrl, setServerUrl] = useState(getRuntimeServerUrl());
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false);
  const [setupSecret, setSetupSecret] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  useEffect(() => { securityApi.availability().then(r => setRecoveryAvailable(!!r.recovery_available)).catch(() => {}); }, []);
  const desktop = isDesktop();

  async function onLogin(username, password) {
    const user = username.trim();
    const pass = password;

    if (desktop) {
      const next = await persistServerUrl(serverUrl);
      if (!next) throw taggedError('SERVER', apiConfigurationError());
    } else if (!isApiConfigured()) {
      throw taggedError('SERVER', apiConfigurationError());
    }

    try {
      return await authenticate(user, pass, otp || undefined, !!setupSecret);
    } catch (err) {
      if (err?.payload?.mfa_setup_required) {
        setSetupSecret(err.payload.secret);
        setNeedOtp(true);
        throw taggedError('OTP_REQUIRED');
      }
      if (err?.payload?.mfa_enrolled) {
        setSetupSecret('');
        setRecoveryCodes(err.payload.recovery_codes || []);
        setOtp('');
        setNeedOtp(true);
        throw taggedError('OTP_REQUIRED');
      }
      if (err?.payload?.totp_required || err?.status === 400 && String(err?.message || '').includes('رمز التحقق')) {
        setNeedOtp(true);
        throw taggedError('OTP_REQUIRED');
      }
      throw err;
    }
  }

  return (
    <div className="h-full min-h-0 overflow-hidden" style={{ background: C.sidebar }}>
      <LoginScreen
        onLogin={onLogin}
        onAuthenticated={applySession}
        otp={otp}
        onOtpChange={setOtp}
        showOtp={needOtp}
        setupSecret={setupSecret}
        recoveryCodes={recoveryCodes}
        onDismissRecoveryCodes={() => setRecoveryCodes([])}
        recoveryAvailable={recoveryAvailable}
        onCredentialChange={() => { setSetupSecret(''); setRecoveryCodes([]); setNeedOtp(false); setOtp(''); }}
      />
    </div>
  );
}
