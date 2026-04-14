import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../config/db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

const router = express.Router();
const isSuperadmin = [authMiddleware, requireRole('superadmin')];

router.get('/me', authMiddleware, (req, res) => {
  const user = db.prepare('SELECT id, username, role, created_at FROM users WHERE id=?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json(user);
});

router.get('/admins', ...isSuperadmin, (req, res) => {
  const admins = db.prepare(
    `SELECT u.id, u.username, u.role, u.created_at,
            COALESCE(SUM(o.amount), 0) AS revenue
     FROM users u
     LEFT JOIN orders o ON o.user_id = u.id
     WHERE u.role IN ('admin','superadmin')
     GROUP BY u.id`
  ).all();
  res.json(admins);
});

router.post('/admins', ...isSuperadmin, (req, res) => {
  const { username, password, role = 'admin' } = req.body;
  if (!username || !password) return res.status(400).json({ error: '缺少字段' });
  if (!['admin', 'superadmin'].includes(role)) return res.status(400).json({ error: '无效角色' });
  try {
    const result = db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)')
      .run(username, bcrypt.hashSync(password, 10), role);
    res.json({ id: result.lastInsertRowid });
  } catch {
    res.status(409).json({ error: '用户名已存在' });
  }
});

router.put('/admins/:id', ...isSuperadmin, (req, res) => {
  const { username, role, password } = req.body;
  if (!db.prepare('SELECT id FROM users WHERE id=?').get(req.params.id)) return res.status(404).json({ error: 'Not found' });
  if (role && !['admin', 'superadmin'].includes(role)) return res.status(400).json({ error: '无效角色' });
  if (password) db.prepare('UPDATE users SET password=? WHERE id=?').run(bcrypt.hashSync(password, 10), req.params.id);
  if (username) db.prepare('UPDATE users SET username=? WHERE id=?').run(username, req.params.id);
  if (role)     db.prepare('UPDATE users SET role=? WHERE id=?').run(role, req.params.id);
  res.json({ ok: true });
});

router.delete('/admins/:id', ...isSuperadmin, (req, res) => {
  if (String(req.params.id) === String(req.user.id)) return res.status(400).json({ error: '不能删除自己' });
  db.prepare('DELETE FROM users WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

export default router;
