// Read-only proxy of the GTM Hub's saved Weekly sync names (who's taking action, Deferred, Actioned) so the
// Dash "Weekly Sync (MQA)" tab can show them. GET ?week=YYYY-MM-DD returns { rows: { <key>: {...} } }.
// Runs only when someone opens the tab: no schedule, no polling. The Dash edge gate already limits it to the
// access list. The hub token is Claude's service token; the hub lets it read but never write.
//
// Env var (Netlify > Site configuration > Environment variables):
//   HUB_SERVICE_TOKEN   (secret) same value as the hub's service token. Never sent to the browser.

const HUB = 'https://inquired-gtm-hub.netlify.app';

exports.handler = async function (event) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (event.httpMethod !== 'GET') return { statusCode: 405, headers, body: JSON.stringify({ error: 'GET only' }) };
  const week = (event.queryStringParameters || {}).week || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return { statusCode: 400, headers, body: JSON.stringify({ error: 'week must look like 2026-12-07' }) };
  const token = process.env.HUB_SERVICE_TOKEN;
  if (!token) return { statusCode: 503, headers, body: JSON.stringify({ error: 'not configured' }) };
  try {
    const res = await fetch(`${HUB}/api/weekly-sync?week=${week}`, { headers: { Authorization: `Bearer ${token}` }, redirect: 'manual' });
    if (!res.ok) return { statusCode: 502, headers, body: JSON.stringify({ error: 'hub said ' + res.status }) };
    const j = await res.json();
    return { statusCode: 200, headers, body: JSON.stringify({ rows: j.rows || {} }) };
  } catch (e) {
    return { statusCode: 502, headers, body: JSON.stringify({ error: 'hub unreachable' }) };
  }
};
