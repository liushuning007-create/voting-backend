import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import db from '../config/db.js';
import { authMiddleware } from '../middleware/auth.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, '../../uploads');

import { mkdirSync } from 'fs';
try { mkdirSync(uploadDir, { recursive: true }); } catch {}

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /image\/(jpeg|jpg|png|gif|webp)|video\/(mp4|mov|avi)/;
    cb(null, allowed.test(file.mimetype));
  },
});

const router = express.Router();

// 上传文件
router.post('/upload', authMiddleware, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '文件格式不支持' });
  const type = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
  const url = `/uploads/${req.file.filename}`;
  const result = db.prepare('INSERT INTO media_files (filename,original_name,mimetype,size,type,url) VALUES (?,?,?,?,?,?)')
    .run(req.file.filename, req.file.originalname, req.file.mimetype, req.file.size, type, url);
  res.json({ id: result.lastInsertRowid, url, type, name: req.file.originalname });
});

// 获取素材列表
router.get('/', authMiddleware, (req, res) => {
  const { type } = req.query;
  let q = 'SELECT * FROM media_files WHERE 1=1';
  const params = [];
  if (type && type !== 'all') { q += ' AND type=?'; params.push(type); }
  q += ' ORDER BY created_at DESC';
  const list = db.prepare(q).all(...params);
  res.json(list);
});

// 删除素材
router.delete('/:id', authMiddleware, (req, res) => {
  db.prepare('DELETE FROM media_files WHERE id=?').run(req.params.id);
  res.json({ success: true });
});

export default router;
