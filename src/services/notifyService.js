/**
 * Notify service — the "one more service": a Telegram channel hears about every new job posting.
 *
 * Optional: without TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID it does nothing.
 * Never blocks or breaks the request that triggered it; failures are only logged,
 * and the bot token is never written to a log.
 */
const settings = require('../config/settings');

let override = null; // tests: async (text) => void

function isConfigured() {
  return Boolean(override || (settings.telegram.botToken && settings.telegram.chatId));
}

async function send(text) {
  if (override) return override(text);
  if (!isConfigured()) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${settings.telegram.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: settings.telegram.chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error(`[notify] Telegram answered ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[notify] Telegram unreachable:', err.name === 'TimeoutError' ? 'timeout' : err.code || err.name);
    return false;
  }
}

/** fire and forget — the caller does not wait */
function jobPosted(job, owner) {
  const where = job.location ? ` · ${job.location}` : '';
  const text = `New role on NexGraduate: ${job.title} at ${job.company}${where}\nPosted by ${owner ? owner.name : 'an alumnus'}\n${settings.appUrl}/jobs/${job.id}`;
  Promise.resolve(send(text)).catch(() => {});
}

function useSender(fn) {
  override = fn;
}

module.exports = { send, jobPosted, isConfigured, useSender };
