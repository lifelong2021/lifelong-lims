const API_BASE = '/api';

export async function apiFetch(path, options = {}) {
  let actorHeaders = {};
  try {
    const raw = localStorage.getItem('lims_auth_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) actorHeaders = { 'x-lims-user-id': String(parsed.id) };
    }
  } catch {
    // ignore storage parse error
  }
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...actorHeaders, ...(options.headers || {}) },
    ...options,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body
  });
  const data = await res.json().catch(() => ({}));
  if(data?.expired)window.dispatchEvent(new Event('ll-expired'));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function formatCurrency(val) {
  const num = Number(val || 0);
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatPdfCurrency(val) {
  const num = Number(val || 0);
  return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function todayISO() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
