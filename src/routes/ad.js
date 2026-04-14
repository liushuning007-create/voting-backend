import express from 'express';
import db from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// 获取广告配置
router.get('/config', authMiddleware, (req, res) => {
  const config = db.prepare('SELECT * FROM ad_config LIMIT 1').get();
  res.json(config || {});
});

// 保存广告配置
router.post('/config', authMiddleware, (req, res) => {
  const { platform, app_id, slot_id, secret, test_mode, ad_types, enabled } = req.body;
  const existing = db.prepare('SELECT id FROM ad_config LIMIT 1').get();
  if (existing) {
    db.prepare('UPDATE ad_config SET platform=?,app_id=?,slot_id=?,secret=?,test_mode=?,ad_types=?,enabled=? WHERE id=?')
      .run(platform, app_id, slot_id, secret, test_mode?1:0, JSON.stringify(ad_types), enabled?1:0, existing.id);
  } else {
    db.prepare('INSERT INTO ad_config (platform,app_id,slot_id,secret,test_mode,ad_types,enabled) VALUES (?,?,?,?,?,?,?)')
      .run(platform, app_id, slot_id, secret, test_mode?1:0, JSON.stringify(ad_types), enabled?1:0);
  }
  res.json({ success: true });
});

// 获取奖励规则
router.get('/reward-rules', authMiddleware, (req, res) => {
  const global = db.prepare('SELECT * FROM ad_reward_rules WHERE is_global=1').get();
  const activityRules = db.prepare(`
    SELECT r.*, a.title as activity_name FROM ad_reward_rules r
    LEFT JOIN activities a ON a.id = r.activity_id
    WHERE r.is_global=0 ORDER BY r.id DESC
  `).all();
  res.json({ global: global || {}, activityRules });
});

// 保存全局奖励规则
router.post('/reward-rules/global', authMiddleware, (req, res) => {
  const { reward_per_view, daily_limit, total_limit, expire_days, enabled } = req.body;
  const existing = db.prepare('SELECT id FROM ad_reward_rules WHERE is_global=1').get();
  if (existing) {
    db.prepare('UPDATE ad_reward_rules SET reward_per_view=?,daily_limit=?,total_limit=?,expire_days=?,enabled=? WHERE id=?')
      .run(reward_per_view, daily_limit, total_limit, expire_days, enabled?1:0, existing.id);
  } else {
    db.prepare('INSERT INTO ad_reward_rules (is_global,reward_per_view,daily_limit,total_limit,expire_days,enabled) VALUES (1,?,?,?,?,?)')
      .run(reward_per_view, daily_limit, total_limit, expire_days, enabled?1:0);
  }
  res.json({ success: true });
});

// 新增/编辑活动专属规则
router.post('/reward-rules/activity', authMiddleware, (req, res) => {
  const { id, activity_id, multiplier, daily_limit } = req.body;
  if (id) {
    db.prepare('UPDATE ad_reward_rules SET multiplier=?,daily_limit=? WHERE id=?').run(multiplier, daily_limit, id);
  } else {
    db.prepare('INSERT INTO ad_reward_rules (activity_id,multiplier,daily_limit,is_global) VALUES (?,?,?,0)').run(activity_id, multiplier, daily_limit);
  }
  res.json({ success: true });
});

// 删除活动规则
router.delete('/reward-rules/:id', authMiddleware, (req, res) => {
  db.prepare('DELETE FROM ad_reward_rules WHERE id=? AND is_global=0').run(req.params.id);
  res.json({ success: true });
});

// 广告观看记录（分页）
router.get('/records', authMiddleware, (req, res) => {
  const { user_id, status, page = 1, pageSize = 15 } = req.query;
  let q = 'SELECT * FROM ad_records WHERE 1=1';
  const params = [];
  if (user_id) { q += ' AND user_id LIKE ?'; params.push(`%${user_id}%`); }
  if (status)  { q += ' AND status=?'; params.push(status); }
  const total = db.prepare(q.replace('SELECT *', 'SELECT COUNT(*) as total')).get(...params);
  q += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(Number(pageSize), (Number(page)-1)*Number(pageSize));
  const list = db.prepare(q).all(...params);
  res.json({ list, total: total.total });
});

// 广告观看奖励回调（前端/SDK 调用）
router.post('/reward', authMiddleware, (req, res) => {
  const { user_id, ad_id, activity_id, duration = 30, platform = '', device_id = '', ip = '' } = req.body;
  if (!user_id) return res.status(400).json({ error: '缺少 user_id' });

  // 检查每日上限
  const rule = db.prepare('SELECT * FROM ad_reward_rules WHERE is_global=1').get();
  const dailyLimit = rule?.daily_limit || 10;
  const today = new Date().toISOString().slice(0,10);
  const todayCount = db.prepare("SELECT COUNT(*) as c FROM ad_records WHERE user_id=? AND date(created_at)=?").get(user_id, today);
  if (todayCount.c >= dailyLimit) return res.status(400).json({ error: '今日观看次数已达上限' });

  // 检查封禁
  const banned = db.prepare("SELECT id FROM ban_list WHERE (user_id=? OR ip=?) AND active=1").get(String(user_id), ip);
  if (banned) return res.status(403).json({ error: '账号已被限制' });

  const rewardVotes = Math.round((rule?.reward_per_view || 1) * (rule?.multiplier || 1));
  db.prepare('INSERT INTO ad_records (user_id,ad_id,activity_id,duration,reward_votes,platform,device_id,ip,callback_verified) VALUES (?,?,?,?,?,?,?,?,1)')
    .run(String(user_id), ad_id, activity_id, duration, rewardVotes, platform, device_id, ip);

  res.json({ reward: rewardVotes });
});

// 手动补发
router.post('/records/manual-reward', authMiddleware, (req, res) => {
  const { user_id, votes, reason = '手动补发' } = req.body;
  db.prepare('INSERT INTO ad_records (user_id,reward_votes,status,ad_id) VALUES (?,?,?,?)').run(String(user_id), votes, 'manual', reason);
  res.json({ success: true });
});

// 获取风控配置
router.get('/risk-config', authMiddleware, (req, res) => {
  const config = db.prepare('SELECT * FROM risk_config LIMIT 1').get();
  res.json(config || {});
});

// 保存风控配置
router.post('/risk-config', authMiddleware, (req, res) => {
  const { device_daily_limit, ip_daily_limit, emulator_detect, geo_detect, auto_ban_threshold, ban_duration } = req.body;
  const existing = db.prepare('SELECT id FROM risk_config LIMIT 1').get();
  if (existing) {
    db.prepare('UPDATE risk_config SET device_daily_limit=?,ip_daily_limit=?,emulator_detect=?,geo_detect=?,auto_ban_threshold=?,ban_duration=? WHERE id=?')
      .run(device_daily_limit, ip_daily_limit, emulator_detect?1:0, geo_detect?1:0, auto_ban_threshold, ban_duration, existing.id);
  }
  res.json({ success: true });
});

// 封禁列表
router.get('/ban-list', authMiddleware, (req, res) => {
  const list = db.prepare('SELECT * FROM ban_list ORDER BY created_at DESC').all();
  res.json(list);
});

// 解封
router.post('/ban-list/:id/unban', authMiddleware, (req, res) => {
  db.prepare('UPDATE ban_list SET active=0 WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

export default router;
