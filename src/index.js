import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

import authRoutes      from './routes/auth.js';
import activityRoutes  from './routes/activity.js';
import candidateRoutes from './routes/candidate.js';
import adRoutes        from './routes/ad.js';
import statsRoutes     from './routes/stats.js';
import mediaRoutes     from './routes/media.js';
import posterRoutes    from './routes/poster.js';
import userRoutes      from './routes/user.js';

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:4173'] }));
app.use(express.json());
app.use('/uploads', express.static(join(__dirname, '../uploads')));

app.use('/api/auth',      authRoutes);
app.use('/api/activity',  activityRoutes);
app.use('/api/candidate', candidateRoutes);
app.use('/api/ad',        adRoutes);
app.use('/api/stats',     statsRoutes);
app.use('/api/media',     mediaRoutes);
app.use('/api/poster',    posterRoutes);
app.use('/api/users',     userRoutes);

// 全局错误处理
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: '服务器内部错误' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Server running on http://localhost:${PORT}`));
