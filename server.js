import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./dist', import.meta.url));
const port = Number(process.env.PORT || 4173);
const authTarget = new URL(process.env.AUTH_API_PROXY_TARGET || 'https://transfertracker-api-production.up.railway.app');
if (!['http:', 'https:'].includes(authTarget.protocol)) throw new Error('Invalid AUTH_API_PROXY_TARGET');
const authPaths = new Map([
  ['/api/members/login', 'POST'], ['/api/auth/refresh', 'POST'], ['/api/auth/logout', 'POST'],
  ['/api/auth/kakao/authorize', 'GET'], ['/api/auth/kakao/callback', 'GET']
]);

function proxyAuth(client, response, url) {
  // Only the fixed allowlisted auth endpoints can be proxied. Never take the
  // destination host from a request, and preserve multiple Set-Cookie headers.
  const destination = new URL(url.pathname + url.search, authTarget.origin);
  const headers = {};
  for (const name of ['accept', 'content-type', 'content-length', 'cookie', 'origin', 'x-veyro-auth', 'user-agent']) {
    if (client.headers[name] !== undefined) headers[name] = client.headers[name];
  }
  const send = destination.protocol === 'https:' ? httpsRequest : httpRequest;
  const upstream = send(destination, { method: client.method, headers }, result => {
    const responseHeaders = { 'Cache-Control': 'no-store' };
    for (const name of ['content-type', 'set-cookie', 'location', 'www-authenticate']) {
      if (result.headers[name] !== undefined) responseHeaders[name] = result.headers[name];
    }
    response.writeHead(result.statusCode || 502, responseHeaders);
    result.pipe(response);
    result.on('error', () => response.destroy());
  });
  upstream.setTimeout(15000, () => upstream.destroy(new Error('Auth proxy timeout')));
  upstream.on('error', () => {
    if (response.headersSent) return response.destroy();
    response.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ message: '인증 서버에 연결하지 못했습니다.' }));
  });
  client.on('aborted', () => upstream.destroy());
  response.on('close', () => { if (!response.writableEnded) upstream.destroy(); });
  client.pipe(upstream);
}

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

function resolveFile(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split('?')[0] || '/');
  const normalized = normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = join(root, normalized === '/' ? 'index.html' : normalized);

  if (filePath.startsWith(root) && existsSync(filePath) && statSync(filePath).isFile()) {
    return filePath;
  }

  return join(root, 'index.html');
}

createServer((request, response) => {
  const url = new URL(request.url || '/', 'http://localhost');
  if (authPaths.has(url.pathname)) {
    if (authPaths.get(url.pathname) !== request.method) {
      response.writeHead(405, { 'Cache-Control': 'no-store' });
      response.end();
      return;
    }
    proxyAuth(request, response, url);
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405);
    response.end();
    return;
  }

  const filePath = resolveFile(request.url || '/');
  const extension = extname(filePath);
  const headers = {
    'Content-Type': contentTypes[extension] || 'application/octet-stream'
  };

  if (filePath !== join(root, 'index.html')) {
    headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  } else {
    headers['Cache-Control'] = 'no-cache';
  }

  response.writeHead(200, headers);

  if (request.method === 'HEAD') {
    response.end();
    return;
  }

  createReadStream(filePath).pipe(response);
}).listen(port, '0.0.0.0', () => {
  console.log(`TransferTracker web listening on ${port}`);
});
