import express from 'express';
import db from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// 工作台统计
router.get('/dashboard', authMiddleware, (req, res) => {
  const activities = db.prepare('SELECT COUNT(*) as count FROM activities').get();
  const votes      = db.prepare('SELECT COUNT(*) as count FROM votes').get();
  const users      = db.prepare('SELECT COUNT(*) as count FROM users').get();
  const views      = db.prepare('SELECT COALESCE(SUM(view_count),0) as count FROM activities').get();
  const orders     = db.prepare('SELECT COALESCE(SUM(amount),0) as total FROM orders').get();
  const adRecords  = db.prepare('SELECT COUNT(*) as count FROM ad_records').get();

  // 趋势（最近7天每天数据）
  const trend = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + i);
    const date = d.toISOString().slice(0, 10);
    const label = `${d.getMonth()+1}/${d.getDate()}`;
    const dayVotes   = db.prepare("SELECT COUNT(*) as c FROM votes WHERE date(created_at)=?").get(date);
    const dayUsers   = db.prepare("SELECT COUNT(*) as c FROM users WHERE date(created_at)=?").get(date);
    const dayAct     = db.prepare("SELECT COUNT(*) as c FROM activities WHERE date(created_at)=?").get(date);
    const dayOrders  = db.prepare("SELECT COALESCE(SUM(amount),0) as c FROM orders WHERE date(created_at)=?").get(date);
    const dayShares  = db.prepare("SELECT COALESCE(SUM(share_count),0) as c FROM activities WHERE date(created_at)=?").get(date);
    const dayAds     = db.prepare("SELECT COUNT(*) as c FROM ad_records WHERE date(created_at)=?").get(date);
    return { date: label, votes: dayVotes.c, users: dayUsers.c, activities: dayAct.c, sales: dayOrders.c, shares: dayShares.c, ads: dayAds.c };
  });

  res.json({
    activities: activities.count, votes: votes.count,
    users: users.count, views: views.count,
    revenue: orders.total, adRecords: adRecords.count,
    trend,
  });
});

// 公告/通知/案例
router.get('/announcements', authMiddleware, (req, res) => {
  const { type = 'notice' } = req.query;
  const list = db.prepare('SELECT * FROM announcements WHERE type=? ORDER BY created_at DESC LIMIT 10').all(type);
  res.json(list);
});

// 活动数据中心统计
router.get('/activity/:id', authMiddleware, (req, res) => {
  const id = req.params.id;
  const voteCount   = db.prepare('SELECT COUNT(*) as c FROM votes WHERE activity_id=?').get(id);
  const playerCount = db.prepare('SELECT COUNT(*) as c FROM candidates WHERE activity_id=?').get(id);
  const orderAmt    = db.prepare('SELECT COALESCE(SUM(amount),0) as c FROM orders WHERE activity_id=?').get(id);
  const activity    = db.prepare('SELECT view_count, share_count FROM activities WHERE id=?').get(id);

  const trend = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 29 + i);
    const date = d.toISOString().slice(0, 10);
    const label = `${d.getMonth()+1}/${d.getDate()}`;
    const dv = db.prepare("SELECT COUNT(*) as c FROM votes WHERE activity_id=? AND date(created_at)=?").get(id, date);
    return { date: label, votes: dv.c };
  });

  res.json({
    votes: voteCount.c, players: playerCount.c,
    revenue: orderAmt.c, views: activity?.view_count || 0,
    shares: activity?.share_count || 0, trend,
  });
});

// 广告统计
router.get('/ad', authMiddleware, (req, res) => {
  const total = db.prepare('SELECT COUNT(*) as c FROM ad_records').get();
  const rewards = db.prepare('SELECT COALESCE(SUM(reward_votes),0) as c FROM ad_records').get();
  const verified = db.prepare("SELECT COUNT(*) as c FROM ad_records WHERE callback_verified=1").get();
  const rate = total.c > 0 ? ((verified.c / total.c) * 100).toFixed(1) : 0;

  const n = Math.min(Math.max(parseInt(req.query.days) || 7, 1), 90);
  const trend = Array.from({ length: n }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (n - 1) + i);
    const date = d.toISOString().slice(0, 10);
    const label = `${d.getMonth()+1}/${d.getDate()}`;
    const exposure = db.prepare("SELECT COUNT(*) as c FROM ad_records WHERE date(created_at)=?").get(date);
    const done = db.prepare("SELECT COUNT(*) as c FROM ad_records WHERE date(created_at)=? AND callback_verified=1").get(date);
    const rv = db.prepare("SELECT COALESCE(SUM(reward_votes),0) as c FROM ad_records WHERE date(created_at)=?").get(date);
    return { date: label, exposure: exposure.c, done: done.c, reward: rv.c };
  });

  res.json({ total: total.c, rewards: rewards.c, rate, trend });
});

export default router;
