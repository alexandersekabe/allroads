// SMS provider abstraction. 'console' (default) just logs the message for development.
// 'mtn' posts to an MTN SMS gateway; adjust the payload to match your MTN account's API contract.
const provider = process.env.SMS_PROVIDER || 'console';
const isProd = process.env.NODE_ENV === 'production';

if (isProd && provider === 'console') {
  throw new Error('SMS_PROVIDER=console is not allowed in production.');
}

// Fixed code in development so you can log in without a real SMS.
const devCode = !isProd && provider === 'console' ? process.env.DEV_OTP_CODE || '123456' : null;

function generateOtp() {
  if (devCode) return devCode;
  return String(require('crypto').randomInt(0, 1000000)).padStart(6, '0');
}

async function sendSms(to, message) {
  if (provider === 'console') {
    console.log(`[sms:console] to ${to}: ${message}`);
    return;
  }
  if (provider === 'mtn') {
    const { MTN_SMS_URL, MTN_SMS_KEY, MTN_SMS_SENDER } = process.env;
    if (!MTN_SMS_URL || !MTN_SMS_KEY) throw new Error('MTN_SMS_URL and MTN_SMS_KEY must be set.');
    const res = await fetch(MTN_SMS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${MTN_SMS_KEY}` },
      body: JSON.stringify({ to, from: MTN_SMS_SENDER || 'AllRoads', message }),
    });
    if (!res.ok) throw new Error(`MTN SMS failed with status ${res.status}`);
    return;
  }
  throw new Error(`Unknown SMS_PROVIDER "${provider}".`);
}

module.exports = { sendSms, generateOtp, devCode };
