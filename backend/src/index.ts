import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import usersRouter from './routes/users';

const app = express();
const PORT = process.env.PORT ?? 4000;

// Allow requests from the Next.js frontend
app.use(cors({ origin: 'http://localhost:3000' }));
app.use(express.json());

// Routes
app.use('/api/users', usersRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
