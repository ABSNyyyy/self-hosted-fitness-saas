# LiftLedger

LiftLedger is a self-hosted workout tracking SaaS for lifters who want to keep training data on their own server. It includes account authentication, exercise management, workout logging, weekly volume summaries, and personal record tracking.

The app is built as a small full-stack JavaScript project with React, Express, and SQLite. It can run locally during development or as a Docker Compose service for self-hosting.

## Features

- User registration and login
- HTTP-only cookie authentication
- Starter exercise library for new users
- Custom exercise creation
- Workout logging by date
- Multiple sets per workout
- Weight, reps, RPE, and notes support
- Workout history with delete action
- Weekly training volume chart
- Total workouts, sets, and volume summary
- Personal record table by exercise
- SQLite persistence
- Docker Compose self-hosting setup

## Tech Stack

- React
- Vite
- Express
- SQLite via better-sqlite3
- JWT authentication
- bcrypt password hashing
- Docker

## Quick Start

### Local Development

```bash
npm install
npm run dev
```

The client runs through Vite and the API runs through Express.

### Production Build

```bash
npm run build
npm start
```

By default the production server runs on:

```text
http://localhost:3000
```

## Self-Host With Docker

```bash
docker compose up -d --build
```

Then open:

```text
http://localhost:3000
```

The SQLite database is stored in the `liftledger-data` Docker volume.

## Environment Variables

Copy `.env.example` if you run the app outside Docker:

```bash
cp .env.example .env
```

Available variables:

- `PORT`: server port, default `3000`
- `DATA_DIR`: SQLite data directory, default `./data`
- `JWT_SECRET`: secret used to sign login sessions

For production, always set a long random `JWT_SECRET`.

## Data Model

LiftLedger stores:

- Users
- Exercises
- Workouts
- Workout sets

Each user has isolated exercises and workout records. Deleting a workout also removes its sets.

## Project Structure

```text
.
├── Dockerfile
├── docker-compose.yml
├── index.html
├── package.json
├── src
│   ├── client
│   │   ├── main.jsx
│   │   └── styles.css
│   └── server
│       └── index.js
└── README.md
```

## API Overview

Authentication:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/me`

Training data:

- `GET /api/exercises`
- `POST /api/exercises`
- `GET /api/workouts`
- `POST /api/workouts`
- `DELETE /api/workouts/:id`
- `GET /api/stats`

## Roadmap Ideas

- Bodyweight tracking
- Exercise-level progress charts
- Workout templates
- Public/private coaching dashboards
- Admin user management
- CSV export
- Password reset flow
- Reverse proxy deployment guide

## Security Notes

This is a starter self-hosted SaaS. Before exposing it publicly, set a strong `JWT_SECRET`, run it behind HTTPS, and use a reverse proxy or hosting platform that handles TLS.

## License

MIT License. See [LICENSE](LICENSE).
