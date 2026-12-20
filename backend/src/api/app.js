import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { readFileSync } from 'node:fs';
import { waitUntil } from '@vercel/functions';
import { ApiError, uuid, ok, timestamp } from './core.js';
import {
  validate,
  validateSale,
  filters,
  loginSchema,
  idSchema,
  productsQuery,
  templateQuery,
  patchSchema,
  salesQuery,
  predictionsQuery,
  dashboardQuery,
  emptySchema,
  idempotencySchema,
  chatSchema,
} from './validation.js';
import { SalesService } from './sales.js';
import { ImportsService, makeTemplate } from './imports.js';
import { PredictionsService } from './predictions.js';
import { DashboardService } from './dashboard.js';
import { loadAssistantContext } from './assistant-context.js';
import { validateAssistantAnswer } from './ai-contract.js';
import { AiClient } from './ai.js';

const catalogue = JSON.parse(
  readFileSync(new URL('../../data/error-codes.json', import.meta.url), 'utf8'),
);
export const ROUTES = [
  ['GET', '/health'],
  ['GET', '/health/ready'],
  ['POST', '/auth/login'],
  ['GET', '/auth/me'],
  ['GET', '/products'],
  ['GET', '/products/:id'],
  ['GET', '/sales'],
  ['POST', '/sales'],
  ['GET', '/sales/template'],
  ['POST', '/sales/imports'],
  ['GET', '/sales/:id'],
  ['PATCH', '/sales/:id'],
  ['DELETE', '/sales/:id'],
  ['POST', '/predictions'],
  ['GET', '/predictions'],
  ['GET', '/predictions/readiness'],
  ['GET', '/predictions/:id'],
  ...[
    'summary',
    'sales-trend',
    'waste',
    'top-products',
    'prediction-evaluation',
    'insights',
    'last-update',
  ].map((p) => ['GET', `/dashboard/${p}`]),
  ['POST', '/assistant/chat'],
];

export default function createApplication({
  db,
  config,
  ai = new AiClient(config.ai),
  limits = true,
  tenants = new Map(),
}) {
  const app = express();
  app.set('trust proxy', config.trustProxy ?? 0);
  app.disable('x-powered-by');
  const messages = new Map(
    [...catalogue.detail_codes, ...catalogue.http_errors].map((e) => [e.code, e.message]),
  );
  const sendError = (res, e) =>
    res
      .status(e.status || 500)
      .json({
        success: false,
        error: {
          code: e.code || 'INTERNAL_ERROR',
          message: messages.get(e.code) || messages.get('INTERNAL_ERROR'),
          details: (e.details || []).map((d) => ({
            ...d,
            ...(d.code ? { message: messages.get(d.code) || 'Nilai tidak sesuai.' } : {}),
          })),
        },
        meta: { request_id: res.locals.requestId, ...e.meta },
      });
  app.use((req, res, next) => {
    res.locals.requestId = `req_${uuid()}`;
    res.locals.timezone = config.timezone;
    res.set('X-Request-Id', res.locals.requestId);
    if (config.env === 'production') {
      // Satu baris per request untuk melacak latensi di log Vercel; tanpa query, body, atau token.
      const started = process.hrtime.bigint();
      res.on('finish', () => {
        const ms = Number((process.hrtime.bigint() - started) / 1000000n);
        console.log(`API ${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${ms}ms ${res.locals.requestId}`);
      });
    }
    next();
  });
  app.use(
    cors({
      origin: config.corsOrigins,
      exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'Retry-After'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  const limiter = (limit, options = {}) =>
    rateLimit({
      windowMs: 15 * 60000,
      limit,
      ...options,
      standardHeaders: true,
      legacyHeaders: false,
      skip: () => !limits,
      handler: (_req, res) => sendError(res, new ApiError('RATE_LIMITED', 429)),
    });
  const api = express.Router();
  api.use(limiter(300));
  const services = (database) => ({
    db: database,
    sales: new SalesService(database, config),
    imports: new ImportsService(database, config),
    predictions: new PredictionsService(database, config, ai),
    dashboard: new DashboardService(database, config),
  });
  const main = services(db);
  // Akun di tenants memakai database sendiri; akun lain (pemilik) tetap di database utama.
  const separated = new Map(
    [...tenants].map(([email, database]) => [email.trim().toLowerCase(), services(database)]),
  );
  const getProducts = async (database, inactive = false) =>
    (
      await database.query(
        `SELECT id,name,unit_label,is_active FROM products ${inactive ? '' : 'WHERE is_active=true'} ORDER BY name`,
      )
    ).rows;
  const authenticate = async (req, _res, next) => {
    const token = /^Bearer ([^\s]+)$/.exec(req.get('Authorization') || '')?.[1];
    let payload;
    try {
      payload = jwt.verify(token || '', config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw new ApiError('UNAUTHORIZED', 401);
    }
    if (
      typeof payload.sub !== 'string' ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(payload.sub)
    )
      throw new ApiError('UNAUTHORIZED', 401);
    const user = (
      await db.query('SELECT id,full_name,email,is_active,token_version FROM users WHERE id=$1', [
        payload.sub,
      ])
    ).rows[0];
    if (!user || user.token_version !== payload.token_version)
      throw new ApiError('UNAUTHORIZED', 401);
    if (!user.is_active) throw new ApiError('ACCOUNT_INACTIVE', 403);
    req.user = user;
    req.data = (user.email && separated.get(user.email.trim().toLowerCase())) || main;
    next();
  };
  const param = (req) => validate(idSchema, req.params).id;
  const warmAi = () => {
    const pending = ai.warm?.();
    if (pending) waitUntil(pending);
  };
  const dashboardFilter = (req) => filters(dashboardQuery, req.query, config.timezone, true);

  api.get('/health', (_req, res) =>
    ok(res, {
      status: 'ok',
      service: 'bananettes-api',
      version: '1.5.0',
      time: timestamp(new Date(), config.timezone),
    }),
  );
  api.get('/health/ready', async (_req, res) => {
    try {
      await db.query('SELECT 1');
    } catch {
      throw new ApiError('DB_UNAVAILABLE', 503);
    }
    ok(res, { status: 'ready', database: 'ok' });
  });
  // Hanya login gagal yang dihitung agar tim dalam satu jaringan tidak terkunci.
  api.post('/auth/login', limiter(5, { skipSuccessfulRequests: true }), async (req, res) => {
    const input = validate(loginSchema, req.body);
    if (Buffer.byteLength(input.password) > 72)
      throw new ApiError('VALIDATION_FAILED', 400, [{ field: 'password', code: 'OUT_OF_RANGE' }]);
    const user = (
      await db.query('SELECT * FROM users WHERE lower(btrim(email))=lower(btrim($1))', [
        input.email,
      ])
    ).rows[0];
    if (!user || !(await bcrypt.compare(input.password, user.password_hash)))
      throw new ApiError('INVALID_CREDENTIALS', 401);
    if (!user.is_active) throw new ApiError('ACCOUNT_INACTIVE', 403);
    const token = jwt.sign({ token_version: user.token_version }, config.jwtSecret, {
      subject: user.id,
      expiresIn: config.jwtExpiresIn,
      algorithm: 'HS256',
    });
    const claims = jwt.decode(token);
    ok(res, {
      access_token: token,
      token_type: 'Bearer',
      expires_in: claims.exp - claims.iat,
      user: { id: user.id, full_name: user.full_name, email: user.email },
    });
  });
  api.use((req, res, next) => {
    const known = ROUTES.some(
      ([method, path]) =>
        method === req.method && new RegExp(`^${path.replace(':id', '[^/]+')}/?$`).test(req.path),
    );
    if (!known) throw new ApiError('ROUTE_NOT_FOUND', 404);
    return authenticate(req, res, next);
  });
  api.get('/auth/me', (req, res) => {
    const { id, full_name, email, is_active } = req.user;
    ok(res, { id, full_name, email, is_active });
  });
  api.get('/products', async (req, res) =>
    ok(res, await getProducts(req.data.db, validate(productsQuery, req.query).include_inactive)),
  );
  api.get('/products/:id', async (req, res) => {
    const row = (
      await req.data.db.query('SELECT id,name,unit_label,is_active FROM products WHERE id=$1', [param(req)])
    ).rows[0];
    if (!row) throw new ApiError('NOT_FOUND', 404);
    ok(res, row);
  });
  api.get('/sales/template', async (req, res) => {
    const { format } = validate(templateQuery, req.query);
    res.type(
      format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.attachment(`template_penjualan_bananettes.${format}`);
    res.send(await makeTemplate(format, await getProducts(req.data.db)));
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.uploadMaxBytes, files: 1, fields: 0, parts: 2 },
  }).single('file');
  api.post(
    '/sales/imports',
    (req, res, next) => {
      upload(req, res, (error) => {
        if (!error) {
          next();
          return;
        }
        const e = new ApiError(
          error.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'IMPORT_VALIDATION_FAILED',
          error.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
          [
            {
              row: 1,
              column: 'file',
              code: error.code === 'LIMIT_FILE_SIZE' ? 'OUT_OF_RANGE' : 'INVALID_FORMAT',
            },
          ],
        );
        next(e);
      });
    },
    async (req, res) => ok(res, await req.data.imports.upload(req.file, req.user.id), {}, 201),
  );
  api.get('/sales', async (req, res) => {
    const r = await req.data.sales.list(filters(salesQuery, req.query, config.timezone));
    ok(res, r.data, r.meta);
  });
  api.post('/sales', async (req, res) =>
    ok(res, await req.data.sales.add(validateSale(req.body, config.timezone), req.user.id), {}, 201),
  );
  api.get('/sales/:id', async (req, res) => ok(res, await req.data.sales.get(param(req))));
  api.patch('/sales/:id', async (req, res) =>
    ok(res, await req.data.sales.update(param(req), validate(patchSchema, req.body))),
  );
  api.delete('/sales/:id', async (req, res) => {
    await req.data.sales.remove(param(req));
    res.status(204).end();
  });
  api.post('/predictions', async (req, res) => {
    validate(emptySchema, req.body);
    const key = req.get('Idempotency-Key');
    if (key) validate(idempotencySchema, key);
    const r = await req.data.predictions.create(req.user.id, key, res.locals.requestId);
    ok(res, r.data, {}, r.status);
  });
  api.get('/predictions', async (req, res) => {
    const r = await req.data.predictions.list(filters(predictionsQuery, req.query, config.timezone));
    ok(res, r.data, r.meta);
  });
  api.get('/predictions/readiness', async (req, res) => {
    validate(emptySchema, req.query);
    warmAi();
    ok(res, await req.data.predictions.readiness());
  });
  api.get('/predictions/:id', async (req, res) => {
    const id = param(req);
    await req.data.predictions.recover();
    ok(res, await req.data.predictions.get(id));
  });
  for (const [path, method] of [
    ['summary', 'summary'],
    ['sales-trend', 'trend'],
    ['waste', 'waste'],
    ['top-products', 'topProducts'],
    ['prediction-evaluation', 'evaluation'],
    ['insights', 'insights'],
  ])
    api.get(`/dashboard/${path}`, async (req, res) =>
      ok(res, await req.data.dashboard[method](dashboardFilter(req))),
    );
  api.get('/dashboard/last-update', async (req, res) => {
    warmAi();
    await req.data.predictions.recover();
    ok(res, await req.data.dashboard.lastUpdate());
  });
  api.post('/assistant/chat', async (req, res) => {
    const input = validate(chatSchema, req.body);
    const deadline = Date.now() + config.ai.totalTimeout;
    const context = await loadAssistantContext(req.data.db, config, input.intent);
    const answer = await ai.post(
      '/v1/assistant/chat',
      { contract_version: '1', ...input, context },
      { requestId: res.locals.requestId, chat: true, deadline },
    );
    ok(res, validateAssistantAnswer(answer, context));
  });
  app.use('/api/v1', api);
  app.use((_req, _res, next) => next(new ApiError('ROUTE_NOT_FOUND', 404)));
  app.use((e, _req, res, _next) => {
    if (!(e instanceof ApiError)) {
      if (e.type === 'entity.parse.failed')
        e = new ApiError('VALIDATION_FAILED', 400, [{ field: 'body', code: 'INVALID_FORMAT' }]);
      else if (e.type === 'entity.too.large') e = new ApiError('FILE_TOO_LARGE', 413);
      else {
        console.error('Request failed', res.locals.requestId, e.code || e.name);
        e = new ApiError('INTERNAL_ERROR', 500);
      }
    }
    sendError(res, e);
  });
  app.locals.predictions = main.predictions;
  app.locals.allPredictions = [main, ...separated.values()].map((s) => s.predictions);
  return app;
}
