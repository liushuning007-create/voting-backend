import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../config/db.js';

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: '请输入账号和密码' });

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: '账号或密码错误' });
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
});

// 微信小程序登录
router.post('/wx-login', async (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: '缺少 code' });

  let openid;
  const appid = process.env.WECHAT_APPID;
  const secret = process.env.WECHAT_SECRET;

  if (appid && secret) {
    try {
      const wxRes = await fetch(
        `https://api.weixin.qq.com/sns/jscode2session?appid=${appid}&secret=${secret}&js_code=${code}&grant_type=authorization_code`
      );
      const wxData = await wxRes.json();
      if (wxData.errcode) return res.status(400).json({ error: '微信登录失败: ' + wxData.errmsg });
      openid = wxData.openid;
    } catch {
      return res.status(500).json({ error: '微信服务请求失败' });
    }
  } else {
    // 开发模式：用 code 模拟 openid
    openid = 'dev_' + code;
  }

  let user = db.prepare('SELECT * FROM users WHERE wx_openid=?').get(openid);
  if (!user) {
    const username = 'wx_' + openid.slice(-8);
    const result = db.prepare(
      "INSERT INTO users (username, password, role, wx_openid) VALUES (?, '', 'user', ?)"
    ).run(username, openid);
    user = db.prepare('SELECT * FROM users WHERE id=?').get(result.lastInsertRowid);
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
});

export default router;

