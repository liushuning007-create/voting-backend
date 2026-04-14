import express from 'express';
import db from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// 获取某活动的选手列表
router.get('/', authMiddleware, (req, res) => {
  const { activity_id } = req.query;
  if (!activity_id) return res.status(400).json({ error: '缺少 activity_id' });
  const list = db.prepare('SELECT * FROM candidates WHERE activity_id=? ORDER BY vote_count DESC').all(activity_id);
  res.json(list);
});

// 查询当前用户在某活动的已投票选手 ID 列表
router.get('/voted', authMiddleware, (req, res) => {
  const { activity_id } = req.query;
  if (!activity_id) return res.status(400).json({ error: '缺少 activity_id' });
  const rows = db.prepare('SELECT candidate_id FROM votes WHERE user_id=? AND activity_id=?')
    .all(req.user.id, activity_id);
  res.json(rows.map(r => r.candidate_id));
});

// 我的投票记录
router.get('/my-votes', authMiddleware, (req, res) => {
  const rows = db.prepare(`
    SELECT v.id, v.created_at,
           a.id AS activity_id, a.title AS activity_title,
           c.id AS candidate_id, c.name AS candidate_name
    FROM votes v
    JOIN activities a ON v.activity_id = a.id
    JOIN candidates c ON v.candidate_id = c.id
    WHERE v.user_id = ?
    ORDER BY v.created_at DESC
    LIMIT 100
  `).all(req.user.id);
  res.json(rows);
});

// 新增选手
router.post('/', authMiddleware, (req, res) => {
  const { activity_id, name, avatar = '', intro = '' } = req.body;
  if (!activity_id || !name) return res.status(400).json({ error: '缺少必要字段' });
  const result = db.prepare('INSERT INTO candidates (activity_id, name, avatar, intro) VALUES (?, ?, ?, ?)').run(activity_id, name, avatar, intro);
  res.json({ id: result.lastInsertRowid });
});

// 编辑选手
router.put('/:id', authMiddleware, (req, res) => {
  const { name, avatar = '', intro = '' } = req.body;
  db.prepare('UPDATE candidates SET name=?, avatar=?, intro=? WHERE id=?').run(name, avatar, intro, req.params.id);
  res.json({ success: true });
});

// 删除选手
router.delete('/:id', authMiddleware, (req, res) => {
  db.prepare('DELETE FROM candidates WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

// 投票（需登录，防重复）
router.post('/vote', authMiddleware, (req, res) => {
  const user_id = req.user.id;
  const { activity_id, candidate_id, device_id = '' } = req.body;
  if (!activity_id || !candidate_id) return res.status(400).json({ error: '参数缺失' });

  // 检查活动是否进行中
  const activity = db.prepare("SELECT * FROM activities WHERE id=? AND status='active'").get(activity_id);
  if (!activity) return res.status(400).json({ error: '活动不存在或未进行中' });

  try {
    db.prepare('INSERT INTO votes (user_id, activity_id, candidate_id, ip, device_id) VALUES (?, ?, ?, ?, ?)').run(user_id, activity_id, candidate_id, '', device_id);
    db.prepare('UPDATE candidates SET vote_count = vote_count + 1 WHERE id=?').run(candidate_id);
    res.json({ success: true });
  } catch {
    res.status(400).json({ error: '您已为该选手投过票' });
  }
});

export default router;
