// Lightweight static file server + reverse proxy for the deployed frontend.
// Usage: node server.mjs --config server.json
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}

const configPath = path.resolve(argValue('--config', path.join(here, 'server.json')));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.wasm': 'application/wasm'
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
  res.end(body);
}

function matchRoute(routes, pathname) {
  let best = null;
  for (const route of routes) {
    const bare = route.prefix.endsWith('/') ? route.prefix.slice(0, -1) : route.prefix;
    if (pathname === bare || pathname.startsWith(route.prefix)) {
      if (!best || route.prefix.length > best.prefix.length) best = route;
    }
  }
  return best;
}

function upstreamPath(route, requestUrl) {
  const parsed = new URL(requestUrl, 'http://localhost');
  let p = parsed.pathname;
  if (route.stripPrefix && p.startsWith(route.prefix)) {
    p = p.slice(route.prefix.length - 1);
  }
  const base = route.target.pathname && route.target.pathname !== '/' ? route.target.pathname.replace(/\/$/, '') : '';
  if (base && !p.startsWith(base)) p = base + p;
  return p + parsed.search;
}

async function resolveFile(root, realRoot, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes('\0')) return { status: 400 };
  const rel = decoded.replace(/^\/+/, '');
  const candidate = path.resolve(root, rel);
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
  if (candidate !== root && !candidate.startsWith(rootWithSep)) return { status: 403 };

  let real = candidate;
  try {
    real = await fsp.realpath(candidate);
    if (real !== realRoot && !real.startsWith(realRoot + path.sep)) return { status: 403 };
  } catch {
    // Missing path: SPA fallback below may still handle it.
  }

  let stat = null;
  try { stat = await fsp.stat(real); } catch { stat = null; }

  if (stat && stat.isDirectory()) {
    real = path.join(real, 'index.html');
    try { stat = await fsp.stat(real); } catch { stat = null; }
  }

  if (!stat) {
    if (path.extname(rel)) return { status: 404 };
    const fallback = path.join(realRoot, 'index.html');
    try { stat = await fsp.stat(fallback); } catch { return { status: 404 }; }
    return { file: fallback, stat, html: true };
  }

  return { file: real, stat, html: path.extname(real).toLowerCase() === '.html' };
}

async function main() {
  let config;
  try {
    config = JSON.parse(await fsp.readFile(configPath, 'utf8'));
  } catch (err) {
    console.error(`Cannot read config ${configPath}: ${err.message}`);
    process.exit(1);
  }

  const root = path.resolve(config.root || '.');
  let realRoot;
  try {
    realRoot = await fsp.realpath(root);
    const st = await fsp.stat(realRoot);
    if (!st.isDirectory()) throw new Error('not a directory');
  } catch (err) {
    console.error(`Invalid root ${root}: ${err.message}`);
    process.exit(1);
  }

  const routes = (config.routes || []).map((r) => {
    const target = new URL(r.target);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      throw new Error(`Unsupported target protocol: ${r.target}`);
    }
    const prefix = r.prefix.endsWith('/') ? r.prefix : r.prefix + '/';
    const headers = (r.headers && typeof r.headers === 'object') ? r.headers : {};
    return { prefix, target, stripPrefix: Boolean(r.stripPrefix), headers };
  });

  const server = http.createServer(async (req, res) => {
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      const route = matchRoute(routes, parsed.pathname);
      if (route) {
        proxyRequest(req, res, route);
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        send(res, 405, 'Method Not Allowed');
        return;
      }
      const result = await resolveFile(root, realRoot, parsed.pathname);
      if (!result.file) {
        send(res, result.status || 404, result.status === 403 ? 'Forbidden' : 'Not Found');
        return;
      }
      const ext = path.extname(result.file).toLowerCase();
      const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': result.stat.size,
        'Cache-Control': result.html ? 'no-cache' : (parsed.pathname.startsWith('/static/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'),
        'X-Content-Type-Options': 'nosniff'
      };
      if (req.method === 'HEAD') {
        res.writeHead(200, headers);
        res.end();
        return;
      }
      res.writeHead(200, headers);
      const stream = fs.createReadStream(result.file);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    } catch (err) {
      console.error(`Request error: ${err.message}`);
      if (!res.headersSent) send(res, 500, 'Internal Server Error');
      else res.destroy();
    }
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      const route = matchRoute(routes, parsed.pathname);
      if (!route) {
        socket.destroy();
        return;
      }
      const target = route.target;
      const upstream = upstreamPath(route, req.url || '/');
      const isTls = target.protocol === 'https:';
      const port = target.port ? Number(target.port) : (isTls ? 443 : 80);
      const connectOptions = { host: target.hostname, port };
      // servername 必须是 DNS 主机名；默认后端是 IP，传 IP 会触发 DEP0123
      const servername = net.isIP(target.hostname) ? undefined : target.hostname;
      // 与 proxyRequest 保持一致：https 目标必须走 TLS，否则明文发给 443 会被直接断开
      const backend = isTls
        ? tls.connect({ ...connectOptions, servername }, onConnect)
        : net.connect(connectOptions, onConnect);
      function onConnect() {
        const headers = { ...req.headers, host: target.host };
        delete headers['proxy-connection'];
        // 永远丢弃客户端自带的内部令牌，只允许由 route.headers 注入，
        // 否则未配置令牌时浏览器可直接携带 X-Internal-Token 绕过 AM 内部鉴权
        delete headers['x-internal-token'];
        for (const [key, value] of Object.entries(route.headers || {})) {
          headers[key.toLowerCase()] = value;
        }
        const lines = [`${req.method} ${upstream} HTTP/1.1`];
        for (const [key, value] of Object.entries(headers)) {
          if (Array.isArray(value)) value.forEach((v) => lines.push(`${key}: ${v}`));
          else if (value !== undefined) lines.push(`${key}: ${value}`);
        }
        backend.write(lines.join('\r\n') + '\r\n\r\n');
        if (head && head.length) backend.write(head);
        backend.pipe(socket);
        socket.pipe(backend);
      }
      backend.on('error', () => socket.destroy());
      socket.on('error', () => backend.destroy());
    } catch {
      socket.destroy();
    }
  });

  server.on('clientError', (err, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });

  server.requestTimeout = 600000;
  server.headersTimeout = 650000;

  const host = config.host || '0.0.0.0';
  const port = Number(config.port || 8649);
  server.on('error', (err) => {
    console.error(`Server error: ${err.message}`);
    process.exit(1);
  });
  server.listen(port, host, () => {
    console.log(`Frontend listening on http://${host}:${port}, root=${realRoot}`);
  });

  const shutdown = () => {
    console.log('Shutting down...');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

function proxyRequest(req, res, route) {
  const target = route.target;
  const pathWithQuery = upstreamPath(route, req.url || '/');
  const isHttps = target.protocol === 'https:';
  const headers = { ...req.headers, host: target.host };
  delete headers['proxy-connection'];
  // 永远丢弃客户端自带的内部令牌，只允许由 route.headers 注入，
  // 否则未配置令牌时浏览器可直接携带 X-Internal-Token 绕过 AM 内部鉴权
  delete headers['x-internal-token'];
  // 路由级额外请求头（如 AM 内部令牌）：由服务端注入，前端产物不携带
  for (const [key, value] of Object.entries(route.headers || {})) {
    headers[key.toLowerCase()] = value;
  }
  headers['x-forwarded-for'] = req.socket.remoteAddress || '';
  headers['x-forwarded-proto'] = 'http';
  headers['x-forwarded-host'] = req.headers.host || '';

  const options = {
    hostname: target.hostname,
    port: target.port ? Number(target.port) : (isHttps ? 443 : 80),
    path: pathWithQuery,
    method: req.method,
    headers,
    timeout: 600000
  };

  const proxyReq = (isHttps ? https : http).request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('timeout', () => {
    proxyReq.destroy(new Error('upstream timeout'));
  });
  proxyReq.on('error', (err) => {
    console.error(`Proxy error ${req.method} ${req.url} -> ${target.origin}${pathWithQuery}: ${err.message}`);
    if (!res.headersSent) send(res, 502, 'Bad Gateway');
    else res.destroy();
  });
  req.pipe(proxyReq);
}

main();
