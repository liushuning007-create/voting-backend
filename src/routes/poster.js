import express from 'express';
import db from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authMiddleware, (req, res) => {
  const { type } = req.query;
  let q = 'SELECT * FROM poster_templates WHERE 1=1';
  const params = [];
  if (type && type !== 'all') { q += ' AND type=?'; params.push(type); }
  q += ' ORDER BY created_at DESC';
  res.json(db.prepare(q).all(...params));
});

router.post('/', authMiddleware, (req, res) => {
  const { name, type = 'activity', thumbnail = '' } = req.body;
  if (!name) return res.status(400).json({ error: '请输入模板名称' });
  const result = db.prepare('INSERT INTO poster_templates (name,type,thumbnail) VALUES (?,?,?)').run(name, type, thumbnail);
  res.json({ id: result.lastInsertRowid });
});

router.put('/:id', authMiddleware, (req, res) => {
  const { name, type, thumbnail, visible } = req.body;
  db.prepare('UPDATE poster_templates SET name=?,type=?,thumbnail=?,visible=? WHERE id=?').run(name, type, thumbnail, visible?1:0, req.params.id);
  res.json({ success: true });
});

router.delete('/:id', authMiddleware, (req, res) => {
  db.prepare('DELETE FROM poster_templates WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

export default router;
