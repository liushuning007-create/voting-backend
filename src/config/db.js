import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import bcrypt from 'bcryptjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || join(__dirname, '../../database.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'user',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    banner TEXT DEFAULT '',
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    status TEXT DEFAULT 'pending',
    view_count INTEGER DEFAULT 0,
    share_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    avatar TEXT DEFAULT '',
    intro TEXT DEFAULT '',
    vote_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    activity_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    ip TEXT DEFAULT '',
    device_id TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, activity_id, candidate_id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    user_id INTEGER NOT NULL,
    activity_id INTEGER NOT NULL,
    candidate_id INTEGER,
    amount REAL DEFAULT 0,
    vote_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'paid',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ad_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT DEFAULT 'chuanshanjia',
    app_id TEXT DEFAULT '',
    slot_id TEXT DEFAULT '',
    secret TEXT DEFAULT '',
    test_mode INTEGER DEFAULT 1,
    ad_types TEXT DEFAULT 'reward',
    enabled INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS ad_reward_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER,
    reward_per_view INTEGER DEFAULT 1,
    daily_limit INTEGER DEFAULT 10,
    total_limit INTEGER DEFAULT 0,
    expire_days INTEGER DEFAULT 0,
    multiplier REAL DEFAULT 1.0,
    enabled INTEGER DEFAULT 1,
    is_global INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS ad_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    ad_id TEXT DEFAULT '',
    platform TEXT DEFAULT '',
    activity_id INTEGER,
    duration INTEGER DEFAULT 0,
    reward_votes INTEGER DEFAULT 1,
    status TEXT DEFAULT 'normal',
    callback_verified INTEGER DEFAULT 1,
    ip TEXT DEFAULT '',
    device_id TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS risk_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_daily_limit INTEGER DEFAULT 10,
    ip_daily_limit INTEGER DEFAULT 20,
    emulator_detect INTEGER DEFAULT 1,
    geo_detect INTEGER DEFAULT 0,
    auto_ban_threshold INTEGER DEFAULT 5,
    ban_duration TEXT DEFAULT '24h'
  );

  CREATE TABLE IF NOT EXISTS ban_list (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT DEFAULT '',
    device_id TEXT DEFAULT '',
    ip TEXT DEFAULT '',
    reason TEXT DEFAULT '',
    ban_until TEXT DEFAULT '',
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS poster_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT DEFAULT 'activity',
    thumbnail TEXT DEFAULT '',
    visible INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS media_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mimetype TEXT DEFAULT '',
    size INTEGER DEFAULT 0,
    type TEXT DEFAULT 'image',
    url TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT DEFAULT 'notice',
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// 新增列（旧库兼容，ignore error if exists）
try { db.exec('ALTER TABLE users ADD COLUMN wx_openid TEXT DEFAULT ""'); } catch {}
try { db.exec('ALTER TABLE activities ADD COLUMN title_image TEXT DEFAULT ""'); } catch {}
try { db.exec("UPDATE users SET role='superadmin' WHERE username='admin' AND role='admin'"); } catch {}

// 初始化管理员账号
const adminExists = db.prepare("SELECT id FROM users WHERE username='admin'").get();
if (!adminExists) {
  db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)').run(
    'admin',
    bcrypt.hashSync('admin123', 10),
    'superadmin'
  );
}

// 初始化默认广告配置
const adConfigExists = db.prepare('SELECT id FROM ad_config LIMIT 1').get();
if (!adConfigExists) {
  db.prepare('INSERT INTO ad_config (platform, test_mode, enabled) VALUES (?, ?, ?)').run('chuanshanjia', 1, 0);
}

// 初始化默认风控配置
const riskExists = db.prepare('SELECT id FROM risk_config LIMIT 1').get();
if (!riskExists) {
  db.prepare('INSERT INTO risk_config DEFAULT VALUES').run();
}

// 初始化全局广告奖励规则
const globalRuleExists = db.prepare('SELECT id FROM ad_reward_rules WHERE is_global=1').get();
if (!globalRuleExists) {
  db.prepare('INSERT INTO ad_reward_rules (is_global, reward_per_view, daily_limit, enabled) VALUES (1, 1, 10, 1)').run();
}

// 初始化公告
const noticeExists = db.prepare('SELECT id FROM announcements LIMIT 1').get();
if (!noticeExists) {
  const stmts = [
    ['notice', '系统初始化完成，欢迎使用投票管理系统'],
    ['notify', '请先完成广告平台配置后再开启广告奖励功能'],
    ['case', '创建您的第一个投票活动，开始运营'],
  ];
  const ins = db.prepare('INSERT INTO announcements (type, content) VALUES (?, ?)');
  stmts.forEach(([type, content]) => ins.run(type, content));
}

export default db;
