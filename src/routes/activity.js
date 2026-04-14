import express from 'express';
import db from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// 状态白名单，防止 SQL 注入
const VALID_STATUSES = ['pending', 'active', 'ended', 'today_start', 'today_end'];

router.get('/', authMiddleware, (req, res) => {
  const { status, search, page = 1, pageSize = 10 } = req.query;
  let query = 'SELECT * FROM activities WHERE 1=1';
  const params = [];

  if (status && VALID_STATUSES.includes(status)) {
    if (status === 'today_start') {
      query += " AND date(start_time) = date('now')";
    } else if (status === 'today_end') {
      query += " AND date(end_time) = date('now')";
    } else {
      query += ' AND status = ?';
      params.push(status);
    }
  }
  if (search) {
    query += ' AND title LIKE ?';
    params.push(`%${search}%`);
  }

  const countRow = db.prepare(query.replace('SELECT *', 'SELECT COUNT(*) as total')).get(...params);
  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(Number(pageSize), (Number(page) - 1) * Number(pageSize));

  const activities = db.prepare(query).all(...params);
  res.json({ list: activities, total: countRow.total });
});

// 获取单个活动详情（小程序用）
router.get('/:id', authMiddleware, (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id=?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: '活动不存在' });
  db.prepare('UPDATE activities SET view_count = view_count + 1 WHERE id=?').run(req.params.id);
  res.json(activity);
});

router.post('/', authMiddleware, (req, res) => {
  const { title, start_time, end_time, description = '', banner = '' } = req.body;
  if (!title || !start_time || !end_time) return res.status(400).json({ error: '缺少必要字段' });
  const result = db.prepare(
    'INSERT INTO activities (title, start_time, end_time, description, banner) VALUES (?, ?, ?, ?, ?)'
  ).run(title, start_time, end_time, description, banner);
  res.json({ id: result.lastInsertRowid });
});

router.put('/:id', authMiddleware, (req, res) => {
  const { title, start_time, end_time, description = '', status } = req.body;
  db.prepare(
    'UPDATE activities SET title=?, start_time=?, end_time=?, description=?, status=? WHERE id=?'
  ).run(title, start_time, end_time, description, status || 'pending', req.params.id);
  res.json({ success: true });
});

router.delete('/:id', authMiddleware, (req, res) => {
  db.prepare('DELETE FROM activities WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// 复制活动
router.post('/:id/copy', authMiddleware, (req, res) => {
  const origin = db.prepare('SELECT * FROM activities WHERE id=?').get(req.params.id);
  if (!origin) return res.status(404).json({ error: '活动不存在' });
  const result = db.prepare(
    'INSERT INTO activities (title, start_time, end_time, description, banner) VALUES (?, ?, ?, ?, ?)'
  ).run(`${origin.title}（副本）`, origin.start_time, origin.end_time, origin.description, origin.banner);
  res.json({ id: result.lastInsertRowid });
});

export default router;
