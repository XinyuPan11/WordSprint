let dashboardData = null;

async function loadDashboard() {
  try {
    const session = await apiFetch('/api/session');
    if (!session.user) return (window.location.href = '/');
    if (session.user.role !== 'learner') return (window.location.href = '/supervisor.html');

    dashboardData = await apiFetch('/api/learner/dashboard');
    const { stats, todayRecord, recentRecords, motivation, topWrongWords } = dashboardData;

    document.getElementById('progressValue').textContent = `${stats.progress}%`;
    document.getElementById('progressBar').style.width = `${stats.progress}%`;
    document.getElementById('streakValue').textContent = `${stats.streak} days`;
    document.getElementById('totalWordsValue').textContent = stats.totalWordsLearned;
    document.getElementById('goalHitsValue').textContent = stats.totalGoalHits;
    document.getElementById('motivationText').textContent = motivation;

    const badgeWrap = document.getElementById('achievements');
    badgeWrap.innerHTML = stats.achievements.length
      ? stats.achievements.map(a => `<span class="badge">${a}</span>`).join('')
      : '<p class="muted">No achievements yet. Start today.</p>';

    const wrongWordsList = document.getElementById('wrongWordsList');
    wrongWordsList.innerHTML = topWrongWords.length
      ? topWrongWords.map(item => `<div class="list-item"><strong>${item.word}</strong> — ${item.count} time(s)</div>`).join('')
      : '<p class="muted">No wrong words recorded yet.</p>';

    if (todayRecord) {
      document.getElementById('alreadySubmitted').textContent = 'You already submitted today. Come back tomorrow for the next check-in.';
      document.querySelector('#submitForm button').disabled = true;
    }

    const rows = await Promise.all(recentRecords.map(async record => {
      const commentsData = await apiFetch(`/api/records/${record.id}/comments`);
      const comments = commentsData.comments.length
        ? commentsData.comments.map(c => `<div>${c.comment}</div>`).join('')
        : '—';
      return `
        <tr>
          <td>${formatDate(record.date)}</td>
          <td>${record.wordsLearned}</td>
          <td>${record.targetWords}</td>
          <td class="${record.goalMet ? 'status-good' : 'status-bad'}">${record.goalMet ? 'Goal Met' : 'Missed'}</td>
          <td>${record.progressChange > 0 ? '+' : ''}${record.progressChange}</td>
          <td>${record.streakCount}</td>
          <td>${formatWords(record.wrongWords)}</td>
          <td>${comments}</td>
        </tr>`;
    }));
    document.getElementById('recordsBody').innerHTML = rows.join('') || '<tr><td colspan="8">No records yet.</td></tr>';
  } catch (error) {
    showToast(error.message);
  }
}

document.getElementById('submitForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  try {
    const result = await apiFetch('/api/learner/submit', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form.entries()))
    });
    showToast(result.message);
    e.target.reset();
    loadDashboard();
  } catch (error) {
    showToast(error.message);
  }
});

document.getElementById('logoutBtn').addEventListener('click', logout);
loadDashboard();
