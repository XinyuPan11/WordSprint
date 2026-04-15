async function apiFetch(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 2500);
}

async function logout() {
  await apiFetch('/api/logout', { method: 'POST' });
  window.location.href = '/';
}

function formatWords(words) {
  return Array.isArray(words) && words.length ? words.join(', ') : '—';
}

function formatDate(dateStr) {
  return dateStr;
}
