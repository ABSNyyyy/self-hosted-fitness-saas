import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Dumbbell,
  Flame,
  LogOut,
  Plus,
  Save,
  Shield,
  Trash2,
  Trophy,
  UserPlus,
} from 'lucide-react';
import './styles.css';

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Request failed');
  return payload;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function number(value) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value || 0);
}

function AuthScreen({ onAuthed }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const { user } = await api(endpoint, { method: 'POST', body: JSON.stringify(form) });
      onAuthed(user);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="auth-layout">
      <section className="auth-hero">
        <div className="brand">
          <Dumbbell size={24} />
          <span>LiftLedger</span>
        </div>
        <h1>Self-hosted workout tracking for focused lifters.</h1>
        <p>Record sets, monitor weekly volume, and keep personal records in your own SQLite-backed SaaS.</p>
        <div className="trust-row">
          <span>
            <Shield size={16} />
            Docker ready
          </span>
          <span>
            <Activity size={16} />
            Local data
          </span>
          <span>
            <BarChart3 size={16} />
            PR tracking
          </span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="panel-title">
          <UserPlus size={20} />
          <h2>{mode === 'login' ? 'Sign in' : 'Create account'}</h2>
        </div>
        <form onSubmit={submit}>
          {mode === 'register' && (
            <label>
              Name
              <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Alex Morgan" />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="At least 8 characters"
            />
          </label>
          {error && <div className="error">{error}</div>}
          <button className="primary" type="submit">
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
        <button className="link-button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Need an account?' : 'Already have an account?'}
        </button>
      </section>
    </main>
  );
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div className="stat">
      <Icon size={20} />
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

function WorkoutForm({ exercises, onCreated }) {
  const [title, setTitle] = useState('Training Session');
  const [performedAt, setPerformedAt] = useState(today());
  const [notes, setNotes] = useState('');
  const [sets, setSets] = useState([{ exercise_id: '', weight: '', reps: '', rpe: '', notes: '' }]);
  const [newExercise, setNewExercise] = useState({ name: '', muscle_group: 'General' });
  const [error, setError] = useState('');

  useEffect(() => {
    if (exercises.length && !sets[0].exercise_id) {
      setSets([{ ...sets[0], exercise_id: exercises[0].id }]);
    }
  }, [exercises]);

  const addSet = () => {
    setSets([...sets, { exercise_id: exercises[0]?.id || '', weight: '', reps: '', rpe: '', notes: '' }]);
  };

  const updateSet = (index, patch) => {
    setSets(sets.map((set, setIndex) => (setIndex === index ? { ...set, ...patch } : set)));
  };

  const save = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const payload = {
        title,
        performed_at: performedAt,
        notes,
        sets: sets.map((set) => ({
          ...set,
          weight: Number(set.weight),
          reps: Number(set.reps),
          rpe: set.rpe === '' ? null : Number(set.rpe),
        })),
      };
      await api('/api/workouts', { method: 'POST', body: JSON.stringify(payload) });
      setTitle('Training Session');
      setPerformedAt(today());
      setNotes('');
      setSets([{ exercise_id: exercises[0]?.id || '', weight: '', reps: '', rpe: '', notes: '' }]);
      onCreated();
    } catch (err) {
      setError(err.message);
    }
  };

  const createExercise = async () => {
    if (!newExercise.name.trim()) return;
    await api('/api/exercises', { method: 'POST', body: JSON.stringify(newExercise) });
    setNewExercise({ name: '', muscle_group: 'General' });
    onCreated();
  };

  return (
    <section className="panel workout-form">
      <div className="panel-title">
        <Plus size={20} />
        <h2>Log Workout</h2>
      </div>
      <form onSubmit={save}>
        <div className="form-grid">
          <label>
            Title
            <input value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label>
            Date
            <input type="date" value={performedAt} onChange={(event) => setPerformedAt(event.target.value)} />
          </label>
        </div>

        <label>
          Notes
          <textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Session focus, fatigue, injuries, or context" />
        </label>

        <div className="set-header">
          <h3>Sets</h3>
          <button type="button" onClick={addSet}>
            <Plus size={16} />
            Set
          </button>
        </div>

        <div className="sets">
          {sets.map((set, index) => (
            <div className="set-row" key={index}>
              <select value={set.exercise_id} onChange={(event) => updateSet(index, { exercise_id: event.target.value })}>
                {exercises.map((exercise) => (
                  <option key={exercise.id} value={exercise.id}>
                    {exercise.name}
                  </option>
                ))}
              </select>
              <input type="number" min="0" step="0.5" value={set.weight} onChange={(event) => updateSet(index, { weight: event.target.value })} placeholder="kg" />
              <input type="number" min="1" step="1" value={set.reps} onChange={(event) => updateSet(index, { reps: event.target.value })} placeholder="reps" />
              <input type="number" min="1" max="10" step="0.5" value={set.rpe} onChange={(event) => updateSet(index, { rpe: event.target.value })} placeholder="RPE" />
              <button type="button" className="icon-button" onClick={() => setSets(sets.filter((_, setIndex) => setIndex !== index))} disabled={sets.length === 1}>
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>

        {error && <div className="error">{error}</div>}
        <button className="primary" type="submit">
          <Save size={17} />
          Save Workout
        </button>
      </form>

      <div className="exercise-creator">
        <h3>Add Exercise</h3>
        <div>
          <input value={newExercise.name} onChange={(event) => setNewExercise({ ...newExercise, name: event.target.value })} placeholder="Incline Dumbbell Press" />
          <input
            value={newExercise.muscle_group}
            onChange={(event) => setNewExercise({ ...newExercise, muscle_group: event.target.value })}
            placeholder="Muscle group"
          />
          <button type="button" onClick={createExercise}>
            <Plus size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}

function Dashboard({ stats }) {
  const maxVolume = Math.max(...(stats.weekly || []).map((week) => week.volume), 1);
  return (
    <section className="panel dashboard">
      <div className="panel-title">
        <BarChart3 size={20} />
        <h2>Dashboard</h2>
      </div>
      <div className="stats-grid">
        <Stat icon={CalendarDays} label="Workouts" value={stats.totals?.workouts || 0} />
        <Stat icon={Dumbbell} label="Sets" value={stats.totals?.sets || 0} />
        <Stat icon={Flame} label="Volume" value={`${number(stats.totals?.volume)} kg`} />
      </div>

      <div className="chart">
        {(stats.weekly?.length ? stats.weekly : [{ week: 'No data', volume: 0, workouts: 0 }]).map((week) => (
          <div className="chart-row" key={week.week}>
            <span>{week.week}</span>
            <div>
              <i style={{ width: `${Math.max((week.volume / maxVolume) * 100, week.volume ? 10 : 0)}%` }} />
            </div>
            <strong>{number(week.volume)}</strong>
          </div>
        ))}
      </div>

      <div className="prs">
        <h3>Personal Records</h3>
        {(stats.prs?.length ? stats.prs : [{ exercise_name: 'No PRs yet', muscle_group: '-', max_weight: 0, max_reps: 0 }]).map((pr) => (
          <div className="pr-row" key={pr.exercise_name}>
            <Trophy size={16} />
            <span>{pr.exercise_name}</span>
            <small>{pr.muscle_group}</small>
            <strong>{number(pr.max_weight)} kg</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function WorkoutHistory({ workouts, onDeleted }) {
  const remove = async (id) => {
    await api(`/api/workouts/${id}`, { method: 'DELETE' });
    onDeleted();
  };

  return (
    <section className="panel history">
      <div className="panel-title">
        <Activity size={20} />
        <h2>Workout History</h2>
      </div>
      {(workouts.length ? workouts : [{ id: 'empty', title: 'No workouts yet', performed_at: '', sets: [] }]).map((workout) => (
        <article className="workout-card" key={workout.id}>
          <div className="workout-card-head">
            <div>
              <h3>{workout.title}</h3>
              <small>{workout.performed_at}</small>
            </div>
            {workout.id !== 'empty' && (
              <button className="icon-button" onClick={() => remove(workout.id)}>
                <Trash2 size={16} />
              </button>
            )}
          </div>
          {workout.notes && <p>{workout.notes}</p>}
          <div className="set-list">
            {workout.sets.map((set) => (
              <span key={set.id}>
                {set.exercise_name}: {number(set.weight)} kg x {set.reps}
              </span>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exercises, setExercises] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [stats, setStats] = useState({ totals: {}, weekly: [], prs: [] });

  const refresh = async () => {
    const [exerciseData, workoutData, statData] = await Promise.all([api('/api/exercises'), api('/api/workouts'), api('/api/stats')]);
    setExercises(exerciseData.exercises);
    setWorkouts(workoutData.workouts);
    setStats(statData);
  };

  useEffect(() => {
    api('/api/me')
      .then(({ user: current }) => {
        setUser(current);
        return refresh();
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const totalVolume = useMemo(() => number(stats.totals?.volume), [stats]);

  if (loading) return <div className="loading">Loading LiftLedger...</div>;
  if (!user) return <AuthScreen onAuthed={(authedUser) => setUser(authedUser) || refresh()} />;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Dumbbell size={24} />
          <span>LiftLedger</span>
        </div>
        <div className="topbar-meta">
          <span>{user.name}</span>
          <strong>{totalVolume} kg total volume</strong>
          <button onClick={logout}>
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </header>

      <section className="hero">
        <h1>Track strength progress from your own server.</h1>
        <p>Log workouts, review weekly volume, and keep useful personal records without giving your training data to a third-party SaaS.</p>
      </section>

      <div className="content-grid">
        <WorkoutForm exercises={exercises} onCreated={refresh} />
        <Dashboard stats={stats} />
        <WorkoutHistory workouts={workouts} onDeleted={refresh} />
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
