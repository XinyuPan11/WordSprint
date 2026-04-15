async function loadSupervisorDashboard() {
  try {
    const session = await apiFetch('/api/session');
    if (!session.user) return (window.location.href = '/');
    if (session.user.role !== 'supervisor') return (window.location.href = '/learner.html');

    const data = await apiFetch('/api/supervisor/dashboard');
    if (!data.learner) {
      showToast('No learner linked yet. Please link an account first.');
      return;
    }

    document.getElementById('learnerName').textContent = data.learner.displayName;
    document.getElementById('progressValue').textContent = `${data.stats.progress}%`;
    document.getElementById('progressBar').style.width = `${data.stats.progress}%`;
    document.getElementById('streakValue').textContent = `${data.stats.streak} days`;
    document.getElementById('longestStreakValue').textContent = `${data.stats.longestStreak} days`;

    document.getElementById('weeklySummary').innerHTML = `
      <div class="list-item"><strong>Total words this week:</strong> ${data.weeklySummary.totalWords}</div>
      <div class="list-item"><strong>Average per day:</strong> ${data.weeklySummary.averageWords}</div>
      <div class="list-item"><strong>Goal hits:</strong> ${data.weeklySummary.goalHits}</div>
      <div class="list-item"><strong>Top wrong words:</strong> ${data.weeklySummary.topWrongWords.length ? data.weeklySummary.topWrongWords.map(w => `${w.word} (${w.count})`).join(', ') : 'None'}</div>
    `;

    document.getElementById('commentsList').innerHTML = data.comments.length
      ? data.comments.map(c => `<div class="list-item"><strong>Record #${c.recordId}</strong><br>${c.comment}</div>`).join('')
      : '<p class="muted">No comments yet.</p>';

    const rows = data.recentRecords.map(record => `
      <tr>
        <td>${formatDate(record.date)}</td>
        <td>${record.wordsLearned}</td>
        <td>${record.targetWords}</td>
        <td class="${record.goalMet ? 'status-good' : 'status-bad'}">${record.goalMet ? 'Goal Met' : 'Missed'}</td>
        <td>${record.mood}</td>
        <td>${formatWords(record.wrongWords)}</td>
        <td>${record.note || '—'}</td>
        <td>
          <form class="comment-box" data-record-id="${record.id}">
            <textarea name="comment" placeholder="Add encouragement..."></textarea>
            <button type="submit">Save</button>
          </form>
        </td>
      </tr>
    `).join('');

    document.getElementById('recordsBody').innerHTML = rows || '<tr><td colspan="8">No records yet.</td></tr>';

    document.querySelectorAll('.comment-box').forEach(form => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const recordId = form.dataset.recordId;
        const comment = form.querySelector('textarea').value.trim();
        if (!comment) return showToast('Comment cannot be empty.');
        try {
          await apiFetch('/api/supervisor/comment', {
            method: 'POST',
            body: JSON.stringify({ recordId, comment })
          });
          showToast('Comment saved.');
          loadSupervisorDashboard();
        } catch (error) {
          showToast(error.message);
        }
      });
    });
  } catch (error) {
    showToast(error.message);
  }
}

document.getElementById('logoutBtn').addEventListener('click', logout);
loadSupervisorDashboard();
