// 原型专用只读预览服务器。
//
// 生产 dev server 对所有未登记 HTML 一律拒绝交付（fail closed），
// 本原型尚未登记进 protected-pages.json，因此不能借用生产入口。
// 这个脚本只服务原型本身、Three.js 资产和只读路线数据，
// 不服务生产页面、不写文件、不依赖额外软件包。
//
// 用法：node tools/preview-server.mjs
// 环境变量：PORT（默认 5180）、HOST（默认 127.0.0.1）
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(HERE, '../../../../');
const PORT = Number(process.env.PORT || 5180);
const HOST = process.env.HOST || '127.0.0.1';
const ALLOWED_PREFIXES = [
  '/products/prototype/atlas/',
  '/assets/',
  '/product-lineage/data/'
];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf'
};

function notFound(res, message) {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end(message || 'not found');
}

function resolvePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const normalized = path.posix.normalize(decoded);
  if (!normalized.startsWith('/') || normalized.includes('..')) return null;
  if (normalized === '/' || normalized === '') return path.join(WEB_ROOT, 'products/prototype/atlas/index.html');
  if (!ALLOWED_PREFIXES.some(prefix => normalized.startsWith(prefix))) return null;
  const absolute = path.resolve(WEB_ROOT, '.' + normalized);
  if (!absolute.startsWith(WEB_ROOT + path.sep)) return null;
  return absolute;
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD' });
    res.end('method not allowed');
    return;
  }
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  let filePath = resolvePath(pathname);
  if (!filePath) {
    notFound(res, 'not found');
    return;
  }
  try {
    let info = await stat(filePath);
    if (info.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
      info = await stat(filePath);
    }
    if (!info.isFile()) {
      notFound(res);
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'content-length': info.size,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  } catch (error) {
    if (error && error.code === 'ENOENT') notFound(res);
    else {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('preview server error');
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log('石油产品数字展厅 · 隔离原型预览');
  console.log('  http://' + HOST + ':' + PORT + '/products/prototype/atlas/?view=hall');
  console.log('  只读服务：atlas/、web/assets/、web/product-lineage/data/');
});
