(async function init() {
  const session = await apiFetch('/api/session');
  if (session.user) {
    window.location.href = session.user.role === 'learner' ? '/learner.html' : '/supervisor.html';
    return;
  }
})();

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    const result = await apiFetch('/api/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form.entries()))
    });
    showToast(result.message);
    window.location.href = result.user.role === 'learner' ? '/learner.html' : '/supervisor.html';
  } catch (error) {
    showToast(error.message);
  }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    const result = await apiFetch('/api/register', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form.entries()))
    });
    showToast(result.message);
    e.target.reset();
  } catch (error) {
    showToast(error.message);
  }
});
