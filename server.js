const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function todayLocalString() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function yesterdayString(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

function safeWordsArray(raw) {
  return String(raw || '')
    .split(',')
    .map(w => w.trim())
    .filter(Boolean);
}

function readDb() {
  if (!fs.existsSync(DB_FILE)) {
    const learnerPassword = bcrypt.hashSync('learner123', 10);
    const supervisorPassword = bcrypt.hashSync('supervisor123', 10);
    const initial = {
      users: [
        { id: 1, username: 'learner', passwordHash: learnerPassword, role: 'learner', linkedUserId: 2, displayName: 'Learner' },
        { id: 2, username: 'supervisor', passwordHash: supervisorPassword, role: 'supervisor', linkedUserId: 1, displayName: 'Supervisor' }
      ],
      learnerStats: [
        {
          learnerId: 1,
          progress: 20,
          streak: 0,
          longestStreak: 0,
          totalWordsLearned: 0,
          totalGoalHits: 0,
          achievements: []
        }
      ],
      dailyRecords: [],
      supervisorComments: [],
      nextIds: { users: 3, records: 1, comments: 1 }
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function getLearnerStats(db, learnerId) {
  let stats = db.learnerStats.find(s => s.learnerId === learnerId);
  if (!stats) {
    stats = {
      learnerId,
      progress: 0,
      streak: 0,
      longestStreak: 0,
      totalWordsLearned: 0,
      totalGoalHits: 0,
      achievements: []
    };
    db.learnerStats.push(stats);
  }
  return stats;
}

function addAchievement(stats, key) {
  if (!stats.achievements.includes(key)) stats.achievements.push(key);
}

function evaluateAchievements(stats) {
  if (stats.totalGoalHits >= 1) addAchievement(stats, 'First Goal Hit');
  if (stats.streak >= 3) addAchievement(stats, '3-Day Streak');
  if (stats.streak >= 7) addAchievement(stats, '7-Day Warrior');
  if (stats.totalWordsLearned >= 500) addAchievement(stats, '500 Words Learned');
  if (stats.totalWordsLearned >= 1000) addAchievement(stats, '1000 Words Learned');
}

function getMotivation(record) {
  if (!record) return 'Start today. Small effort every day builds a strong vocabulary.';
  if (record.goalMet && record.streakBonus > 0) return 'Amazing. You hit your goal and kept your streak alive.';
  if (record.goalMet) return 'Great job. You reached your goal today.';
  return 'You are close. Try a little more tomorrow and protect your progress.';
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Not logged in.' });
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user || req.session.user.role !== role) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    next();
  };
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'wordsprint-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 }
}));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/session', (req, res) => {
  if (!req.session.user) return res.json({ user: null });
  res.json({ user: req.session.user });
});

app.post('/api/register', (req, res) => {
  const { username, password, role, displayName } = req.body;
  if (!username || !password || !['learner', 'supervisor'].includes(role)) {
    return res.status(400).json({ error: 'Missing or invalid fields.' });
  }

  const db = readDb();
  if (db.users.some(u => u.username.toLowerCase() === String(username).toLowerCase())) {
    return res.status(400).json({ error: 'Username already exists.' });
  }

  const newUser = {
    id: db.nextIds.users++,
    username,
    passwordHash: bcrypt.hashSync(password, 10),
    role,
    linkedUserId: null,
    displayName: displayName || username
  };

  db.users.push(newUser);
  if (role === 'learner') getLearnerStats(db, newUser.id);
  writeDb(db);

  res.json({ message: 'Registered successfully. Please log in.' });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const db = readDb();
  const user = db.users.find(u => u.username === username);
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(400).json({ error: 'Invalid username or password.' });
  }
  req.session.user = {
    id: user.id,
    username: user.username,
    role: user.role,
    linkedUserId: user.linkedUserId,
    displayName: user.displayName
  };
  res.json({ message: 'Login successful.', user: req.session.user });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ message: 'Logged out.' });
  });
});

app.post('/api/link-users', requireAuth, (req, res) => {
  const { partnerUsername } = req.body;
  const db = readDb();
  const current = db.users.find(u => u.id === req.session.user.id);
  const partner = db.users.find(u => u.username === partnerUsername);

  if (!partner) return res.status(404).json({ error: 'Partner not found.' });
  if (current.role === partner.role) return res.status(400).json({ error: 'Users must have different roles.' });

  current.linkedUserId = partner.id;
  partner.linkedUserId = current.id;
  writeDb(db);

  req.session.user.linkedUserId = partner.id;
  res.json({ message: 'Accounts linked successfully.' });
});

app.get('/api/learner/dashboard', requireAuth, requireRole('learner'), (req, res) => {
  const db = readDb();
  const learnerId = req.session.user.id;
  const stats = getLearnerStats(db, learnerId);
  const today = todayLocalString();
  const records = db.dailyRecords
    .filter(r => r.learnerId === learnerId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const todayRecord = records.find(r => r.date === today) || null;
  const wrongWordFrequency = {};
  records.forEach(r => {
    (r.wrongWords || []).forEach(word => {
      wrongWordFrequency[word] = (wrongWordFrequency[word] || 0) + 1;
    });
  });

  const topWrongWords = Object.entries(wrongWordFrequency)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({ word, count }));

  res.json({
    profile: req.session.user,
    stats,
    todayRecord,
    recentRecords: records.slice(0, 14),
    motivation: getMotivation(todayRecord),
    topWrongWords
  });
});

app.post('/api/learner/submit', requireAuth, requireRole('learner'), (req, res) => {
  const { wordsLearned, targetWords, wrongWords, note, mood } = req.body;
  const words = Number(wordsLearned);
  const target = Number(targetWords);

  if (!Number.isFinite(words) || !Number.isFinite(target) || words < 0 || target <= 0) {
    return res.status(400).json({ error: 'Please enter valid numbers.' });
  }

  const db = readDb();
  const learnerId = req.session.user.id;
  const today = todayLocalString();

  if (db.dailyRecords.some(r => r.learnerId === learnerId && r.date === today)) {
    return res.status(400).json({ error: 'You already submitted today.' });
  }

  const stats = getLearnerStats(db, learnerId);
  const latestRecord = db.dailyRecords
    .filter(r => r.learnerId === learnerId)
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  const goalMet = words >= target;
  let streak = stats.streak;
  if (latestRecord && latestRecord.date === yesterdayString(today)) {
    streak += 1;
  } else {
    streak = 1;
  }

  if (!goalMet) {
    streak = 0;
  }

  let progressChange = goalMet ? 10 : -5;
  let streakBonus = 0;
  if (goalMet && streak >= 2) {
    streakBonus = Math.min(streak * 2, 10);
    progressChange += streakBonus;
  }

  stats.progress = Math.max(0, Math.min(100, stats.progress + progressChange));
  stats.streak = streak;
  stats.longestStreak = Math.max(stats.longestStreak, streak);
  stats.totalWordsLearned += words;
  if (goalMet) stats.totalGoalHits += 1;
  evaluateAchievements(stats);

  const record = {
    id: db.nextIds.records++,
    learnerId,
    date: today,
    wordsLearned: words,
    targetWords: target,
    wrongWords: safeWordsArray(wrongWords),
    note: String(note || '').trim(),
    mood: String(mood || 'Normal'),
    goalMet,
    streakCount: streak,
    streakBonus,
    progressChange,
    progressAfter: stats.progress,
    createdAt: new Date().toISOString()
  };

  db.dailyRecords.push(record);
  writeDb(db);
  res.json({ message: 'Daily record submitted.', record, stats, motivation: getMotivation(record) });
});

app.get('/api/supervisor/dashboard', requireAuth, requireRole('supervisor'), (req, res) => {
  const db = readDb();
  const learnerId = req.session.user.linkedUserId;
  if (!learnerId) return res.status(400).json({ error: 'No learner linked yet.' });

  const learner = db.users.find(u => u.id === learnerId);
  const stats = getLearnerStats(db, learnerId);
  const records = db.dailyRecords
    .filter(r => r.learnerId === learnerId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const comments = db.supervisorComments
    .filter(c => c.learnerId === learnerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const weeklySummary = records.slice(0, 7).reduce((acc, record) => {
    acc.totalWords += record.wordsLearned;
    acc.days += 1;
    if (record.goalMet) acc.goalHits += 1;
    record.wrongWords.forEach(word => {
      acc.wrongWords[word] = (acc.wrongWords[word] || 0) + 1;
    });
    return acc;
  }, { totalWords: 0, days: 0, goalHits: 0, wrongWords: {} });

  const topWrongWords = Object.entries(weeklySummary.wrongWords)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));

  res.json({
    learner: learner ? { id: learner.id, username: learner.username, displayName: learner.displayName } : null,
    stats,
    recentRecords: records.slice(0, 30),
    comments: comments.slice(0, 20),
    weeklySummary: {
      totalWords: weeklySummary.totalWords,
      averageWords: weeklySummary.days ? Math.round(weeklySummary.totalWords / weeklySummary.days) : 0,
      goalHits: weeklySummary.goalHits,
      topWrongWords
    }
  });
});

app.post('/api/supervisor/comment', requireAuth, requireRole('supervisor'), (req, res) => {
  const { recordId, comment } = req.body;
  const db = readDb();
  const learnerId = req.session.user.linkedUserId;
  if (!learnerId) return res.status(400).json({ error: 'No learner linked yet.' });

  const record = db.dailyRecords.find(r => r.id === Number(recordId) && r.learnerId === learnerId);
  if (!record) return res.status(404).json({ error: 'Record not found.' });
  if (!String(comment || '').trim()) return res.status(400).json({ error: 'Comment cannot be empty.' });

  const newComment = {
    id: db.nextIds.comments++,
    supervisorId: req.session.user.id,
    learnerId,
    recordId: record.id,
    comment: String(comment).trim(),
    createdAt: new Date().toISOString()
  };
  db.supervisorComments.push(newComment);
  writeDb(db);
  res.json({ message: 'Comment added.', newComment });
});

app.get('/api/records/:id/comments', requireAuth, (req, res) => {
  const db = readDb();
  const recordId = Number(req.params.id);
  const record = db.dailyRecords.find(r => r.id === recordId);
  if (!record) return res.status(404).json({ error: 'Record not found.' });

  const user = req.session.user;
  const canView =
    (user.role === 'learner' && user.id === record.learnerId) ||
    (user.role === 'supervisor' && user.linkedUserId === record.learnerId);

  if (!canView) return res.status(403).json({ error: 'Access denied.' });

  const comments = db.supervisorComments
    .filter(c => c.recordId === recordId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({ comments });
});


app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
