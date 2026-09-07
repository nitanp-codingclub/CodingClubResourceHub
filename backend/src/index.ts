import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import usersRouter from './routes/users';

const app = express();
const PORT = process.env.PORT ?? 4000;

// Allow requests from the Next.js frontend
app.use(cors({ origin: 'http://localhost:3000' }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'supersecret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// Routes
app.get('/home', (_req, res) => {
  res.send('<!DOCTYPE html><html><head><title>Home</title></head><body style="font-family:Arial,Helvetica,sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;background:#f0f2f5;"><h1>Logged in successfully</h1></body></html>');
});
app.use('/api/users', usersRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
