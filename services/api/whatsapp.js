// WhatsApp provider abstraction. 'console' (default) logs the message for development.
// 'cloud' uses the Meta WhatsApp Cloud API. Business-initiated messages outside a 24h conversation must be an approved
// template: set WHATSAPP_TEMPLATE (one body variable receives the message text) and WHATSAPP_TEMPLATE_LANG.
const provider = process.env.WHATSAPP_PROVIDER || 'console';

if (process.env.NODE_ENV === 'production' && provider === 'console') {
  console.warn('WHATSAPP_PROVIDER=console: WhatsApp notifications are only logged, not delivered.');
}

// Returns E.164 (+27...) or null. Numbers starting with 0 are treated as South African.
function normalisePhone(raw) {
  let p = String(raw || '').replace(/[\s\-().]/g, '');
  if (p.startsWith('00')) p = `+${p.slice(2)}`;
  else if (p.startsWith('0')) p = `+27${p.slice(1)}`;
  else if (!p.startsWith('+')) p = `+${p}`;
  return /^\+\d{9,15}$/.test(p) ? p : null;
}

async function sendWhatsApp(to, text) {
  const phone = normalisePhone(to);
  if (!phone) throw new Error('Invalid WhatsApp number.');
  if (provider === 'console') {
    console.log(`[whatsapp:console] to ${phone}: ${text}`);
    return;
  }
  if (provider === 'cloud') {
    const { WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE, WHATSAPP_TEMPLATE_LANG } = process.env;
    if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_ID) throw new Error('WHATSAPP_TOKEN and WHATSAPP_PHONE_ID must be set.');
    const body = WHATSAPP_TEMPLATE
      ? {
        messaging_product: 'whatsapp', to: phone.slice(1), type: 'template',
        template: {
          name: WHATSAPP_TEMPLATE, language: { code: WHATSAPP_TEMPLATE_LANG || 'en' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\s*\n\s*/g, ' | ').slice(0, 1000) }] }],
        },
      }
      : { messaging_product: 'whatsapp', to: phone.slice(1), type: 'text', text: { body: text } };
    const res = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${WHATSAPP_TOKEN}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`WhatsApp failed with status ${res.status}`);
    return;
  }
  throw new Error(`Unknown WHATSAPP_PROVIDER "${provider}".`);
}

module.exports = { sendWhatsApp, normalisePhone };
