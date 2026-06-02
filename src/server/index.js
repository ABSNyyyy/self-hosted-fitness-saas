import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import Database from 'better-sqlite3';
import express from 'express';
import jwt from 'jsonwebtoken';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const dataDir = process.env.DATA_DIR || path.join(rootDir, 'data');
const dbPath = process.env.DB_PATH || path.join(dataDir, 'liftledger.sqlite');
const jwtSecret = process.env.JWT_SECRET || 'change-this-secret-in-production';
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS exercises (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    muscle_group TEXT NOT NULL DEFAULT 'General',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS workouts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    performed_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS workout_sets (
    id TEXT PRIMARY KEY,
    workout_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    set_order INTEGER NOT NULL,
    weight REAL NOT NULL,
    reps INTEGER NOT NULL,
    rpe REAL,
    notes TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE,
    FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
  );
`);

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

function id() {
  return crypto.randomUUID();
}

function sign(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, jwtSecret, { expiresIn: '14d' });
}

function setAuthCookie(res, token) {
  res.cookie('liftledger_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 14 * 24 * 60 * 60 * 1000,
  });
}

function currentUser(req, res, next) {
  const token = req.cookies.liftledger_token;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    const payload = jwt.verify(token, jwtSecret);
    const user = db.prepare('SELECT id, email, name, created_at FROM users WHERE id = ?').get(payload.sub);
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Authentication required' });
  }
}

function bodyString(value, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

function serializeWorkout(workout) {
  const sets = db
    .prepare(`
      SELECT ws.id, ws.set_order, ws.weight, ws.reps, ws.rpe, ws.notes,
             e.id AS exercise_id, e.name AS exercise_name, e.muscle_group
      FROM workout_sets ws
      JOIN exercises e ON e.id = ws.exercise_id
      WHERE ws.workout_id = ?
      ORDER BY ws.set_order ASC
    `)
    .all(workout.id);

  return { ...workout, sets };
}

app.post('/api/auth/register', async (req, res) => {
  const email = bodyString(req.body.email).toLowerCase();
  const name = bodyString(req.body.name);
  const password = bodyString(req.body.password);

  if (!email || !name || password.length < 8) {
    return res.status(400).json({ error: 'Name, email, and an 8+ character password are required' });
  }

  const user = { id: id(), email, name, password_hash: await bcrypt.hash(password, 12) };

  try {
    db.prepare('INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)').run(
      user.id,
      user.email,
      user.name,
      user.password_hash,
    );

    const starterExercises = [
      ['Back Squat', 'Legs'],
      ['Bench Press', 'Chest'],
      ['Deadlift', 'Back'],
      ['Overhead Press', 'Shoulders'],
      ['Pull-Up', 'Back'],
      ['Barbell Row', 'Back'],
    ];
    const insertExercise = db.prepare('INSERT INTO exercises (id, user_id, name, muscle_group) VALUES (?, ?, ?, ?)');
    starterExercises.forEach(([exerciseName, muscleGroup]) => insertExercise.run(id(), user.id, exerciseName, muscleGroup));

    setAuthCookie(res, sign(user));
    res.status(201).json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: 'Email is already registered' });
    res.status(500).json({ error: 'Could not create account' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = bodyString(req.body.email).toLowerCase();
  const password = bodyString(req.body.password);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  setAuthCookie(res, sign(user));
  res.json({ user: { id: user.id, email: user.email, name: user.name } });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('liftledger_token');
  res.json({ ok: true });
});

app.get('/api/me', currentUser, (req, res) => {
  res.json({ user: req.user });
});

app.get('/api/exercises', currentUser, (req, res) => {
  const exercises = db
    .prepare('SELECT id, name, muscle_group, created_at FROM exercises WHERE user_id = ? ORDER BY name ASC')
    .all(req.user.id);
  res.json({ exercises });
});

app.post('/api/exercises', currentUser, (req, res) => {
  const name = bodyString(req.body.name);
  const muscleGroup = bodyString(req.body.muscle_group, 'General') || 'General';
  if (!name) return res.status(400).json({ error: 'Exercise name is required' });

  const exercise = { id: id(), user_id: req.user.id, name, muscle_group: muscleGroup };
  db.prepare('INSERT INTO exercises (id, user_id, name, muscle_group) VALUES (?, ?, ?, ?)').run(
    exercise.id,
    exercise.user_id,
    exercise.name,
    exercise.muscle_group,
  );
  res.status(201).json({ exercise });
});

app.get('/api/workouts', currentUser, (req, res) => {
  const workouts = db
    .prepare('SELECT id, title, notes, performed_at, created_at FROM workouts WHERE user_id = ? ORDER BY performed_at DESC, created_at DESC LIMIT 50')
    .all(req.user.id)
    .map(serializeWorkout);
  res.json({ workouts });
});

app.post('/api/workouts', currentUser, (req, res) => {
  const title = bodyString(req.body.title);
  const notes = bodyString(req.body.notes);
  const performedAt = bodyString(req.body.performed_at) || new Date().toISOString().slice(0, 10);
  const sets = Array.isArray(req.body.sets) ? req.body.sets : [];

  if (!title || !sets.length) return res.status(400).json({ error: 'Workout title and at least one set are required' });

  const workoutId = id();
  const insertWorkout = db.prepare('INSERT INTO workouts (id, user_id, title, notes, performed_at) VALUES (?, ?, ?, ?, ?)');
  const insertSet = db.prepare(`
    INSERT INTO workout_sets (id, workout_id, exercise_id, set_order, weight, reps, rpe, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const exerciseExists = db.prepare('SELECT id FROM exercises WHERE id = ? AND user_id = ?');

  const create = db.transaction(() => {
    insertWorkout.run(workoutId, req.user.id, title, notes, performedAt);
    sets.forEach((set, index) => {
      if (!exerciseExists.get(set.exercise_id, req.user.id)) throw new Error('Invalid exercise');
      const weight = Number(set.weight);
      const reps = Number(set.reps);
      const rpe = set.rpe === '' || set.rpe === null || set.rpe === undefined ? null : Number(set.rpe);
      if (!Number.isFinite(weight) || weight < 0 || !Number.isInteger(reps) || reps < 1) throw new Error('Invalid set');
      insertSet.run(id(), workoutId, set.exercise_id, index + 1, weight, reps, Number.isFinite(rpe) ? rpe : null, bodyString(set.notes));
    });
  });

  try {
    create();
    const workout = db.prepare('SELECT id, title, notes, performed_at, created_at FROM workouts WHERE id = ?').get(workoutId);
    res.status(201).json({ workout: serializeWorkout(workout) });
  } catch (error) {
    res.status(400).json({ error: error.message === 'Invalid exercise' ? 'One or more exercises are invalid' : 'Invalid workout data' });
  }
});

app.delete('/api/workouts/:id', currentUser, (req, res) => {
  const result = db.prepare('DELETE FROM workouts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).json({ error: 'Workout not found' });
  res.json({ ok: true });
});

app.get('/api/stats', currentUser, (req, res) => {
  const totals = db
    .prepare(`
      SELECT COUNT(DISTINCT w.id) AS workouts,
             COUNT(ws.id) AS sets,
             COALESCE(SUM(ws.weight * ws.reps), 0) AS volume
      FROM workouts w
      LEFT JOIN workout_sets ws ON ws.workout_id = w.id
      WHERE w.user_id = ?
    `)
    .get(req.user.id);

  const prs = db
    .prepare(`
      SELECT e.name AS exercise_name,
             e.muscle_group,
             MAX(ws.weight) AS max_weight,
             MAX(ws.weight * ws.reps) AS max_volume_set,
             MAX(ws.reps) AS max_reps
      FROM workout_sets ws
      JOIN workouts w ON w.id = ws.workout_id
      JOIN exercises e ON e.id = ws.exercise_id
      WHERE w.user_id = ?
      GROUP BY e.id
      ORDER BY max_weight DESC
      LIMIT 8
    `)
    .all(req.user.id);

  const weekly = db
    .prepare(`
      SELECT strftime('%Y-%W', performed_at) AS week,
             COUNT(DISTINCT w.id) AS workouts,
             COALESCE(SUM(ws.weight * ws.reps), 0) AS volume
      FROM workouts w
      LEFT JOIN workout_sets ws ON ws.workout_id = w.id
      WHERE w.user_id = ?
      GROUP BY week
      ORDER BY week DESC
      LIMIT 8
    `)
    .all(req.user.id)
    .reverse();

  res.json({ totals, prs, weekly });
});

if (isProduction) {
  const distDir = path.join(rootDir, 'dist');
  app.use(express.static(distDir));
  app.get('*', (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.listen(port, () => {
  console.log(`LiftLedger running on http://localhost:${port}`);
});
