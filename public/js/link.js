(async function check() {
  try {
    const session = await apiFetch('/api/session');
    if (!session.user) window.location.href = '/';
  } catch (error) {
    window.location.href = '/';
  }
})();

document.getElementById('linkForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    const result = await apiFetch('/api/link-users', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form.entries()))
    });
    showToast(result.message);
  } catch (error) {
    showToast(error.message);
  }
});
