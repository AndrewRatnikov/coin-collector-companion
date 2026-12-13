/**
 * Tests for: configureApp, parseTrustProxyHops, parseCorsOrigins
 * Contract source: plan.md (run_20261212_220243) § Interface Contract → API: body limits (configure-app.ts)
 * Covers criteria: #23 (from prd.md): the confirm request accepts up to 5 MB, every other route keeps 1 MB.
 *
 * Only the body-limit test changed: useBodyParser is now called twice, in this order:
 * ('json', { limit: '5mb', type: fn }) for the import confirm path only, then ('json', { limit: '1mb' }).
 * All other tests are the existing ones, unchanged.
 *
 * CONTRACT_GAP: none.
 */

import { Logger, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp, parseCorsOrigins, parseTrustProxyHops } from './configure-app';
import { HealthController } from './health/health.controller';

describe('parseTrustProxyHops', () => {
  it.each([
    [undefined, { hops: 0, invalid: false }],
    ['', { hops: 0, invalid: false }],
    ['0', { hops: 0, invalid: false }],
    ['1', { hops: 1, invalid: false }],
    ['2', { hops: 2, invalid: false }],
    ['abc', { hops: 0, invalid: true }],
    ['-1', { hops: 0, invalid: true }],
    ['1.5', { hops: 0, invalid: true }],
    ['true', { hops: 0, invalid: true }],
  ])('parses %j', (raw, expected) => {
    expect(parseTrustProxyHops(raw)).toEqual(expected);
  });

  it('trims surrounding whitespace', () => {
    expect(parseTrustProxyHops(' 2 ')).toEqual({ hops: 2, invalid: false });
  });
});

describe('parseCorsOrigins', () => {
  it.each([
    [undefined, []],
    ['', []],
    [' , ', []],
    ['https://a.example', ['https://a.example']],
    [' https://a.example , https://b.example ', ['https://a.example', 'https://b.example']],
    [',https://a.example,,https://b.example,', ['https://a.example', 'https://b.example']],
    ['https://b.example,https://a.example', ['https://b.example', 'https://a.example']],
    ['https://a.example/', ['https://a.example/']],
  ])('parses %j', (raw, expected) => {
    expect(parseCorsOrigins(raw)).toEqual(expected);
  });
});

describe('configureApp', () => {
  const original = process.env.TRUST_PROXY_HOPS;
  let warnSpy: jest.SpyInstance;

  const makeApp = () => {
    const app = {
      set: jest.fn(),
      use: jest.fn(),
      useBodyParser: jest.fn(),
      enableCors: jest.fn(),
      setGlobalPrefix: jest.fn(),
      useGlobalPipes: jest.fn(),
    };
    return { app, typed: app as unknown as NestExpressApplication };
  };

  beforeEach(() => {
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
    if (original === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = original;
    }
  });

  it('sets trust proxy to 0 when unset, without warning', () => {
    delete process.env.TRUST_PROXY_HOPS;
    const { app, typed } = makeApp();
    configureApp(typed);
    expect(app.set).toHaveBeenCalledTimes(1);
    expect(app.set).toHaveBeenCalledWith('trust proxy', 0);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('sets trust proxy to 1 for "1" and 2 for "2"', () => {
    process.env.TRUST_PROXY_HOPS = '1';
    const first = makeApp();
    configureApp(first.typed);
    expect(first.app.set).toHaveBeenCalledWith('trust proxy', 1);

    process.env.TRUST_PROXY_HOPS = '2';
    const second = makeApp();
    configureApp(second.typed);
    expect(second.app.set).toHaveBeenCalledWith('trust proxy', 2);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it.each(['abc', '-1'])('falls back to 0 and warns once for %j', (bad) => {
    process.env.TRUST_PROXY_HOPS = bad;
    const { app, typed } = makeApp();
    configureApp(typed);
    expect(app.set).toHaveBeenCalledWith('trust proxy', 0);
    const proxyCalls = app.set.mock.calls.filter((call: unknown[]) => call[0] === 'trust proxy');
    expect(proxyCalls).toHaveLength(1);
    expect(typeof proxyCalls[0][1]).toBe('number');
    expect(proxyCalls[0][1]).toBe(0);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0][0])).toContain('TRUST_PROXY_HOPS');
  });

  it('applies prefix, validation pipe, cors, helmet and cookie parser', () => {
    delete process.env.TRUST_PROXY_HOPS;
    const { app, typed } = makeApp();
    configureApp(typed);
    expect(app.setGlobalPrefix).toHaveBeenCalledWith('api/v1');
    expect(app.useGlobalPipes).toHaveBeenCalledTimes(1);
    expect(app.useGlobalPipes.mock.calls[0][0]).toBeInstanceOf(ValidationPipe);
    expect(app.enableCors).toHaveBeenCalledWith(
      expect.objectContaining({ credentials: true, origin: expect.any(Array) }),
    );
    expect(app.use).toHaveBeenCalledTimes(2);
    expect(app.use.mock.calls[0][0]).toBeInstanceOf(Function);
    expect(app.use.mock.calls[1][0]).toBeInstanceOf(Function);
  });

  describe('JSON body limits (run_20261212_220243, criterion #23)', () => {
    type TypeFn = (req: unknown) => boolean;

    const fakeReq = (path: string, contentType: string | undefined) => {
      const headers: Record<string, string> = contentType === undefined ? {} : { 'content-type': contentType };
      const isJson = contentType !== undefined && /^application\/(.+\+)?json/i.test(contentType);
      return {
        url: path,
        originalUrl: path,
        path: path.split('?')[0],
        method: 'POST',
        headers,
        is: (type: string) => (type === 'json' || type === 'application/json' ? (isJson ? 'json' : false) : false),
      };
    };

    const configure = () => {
      delete process.env.TRUST_PROXY_HOPS;
      const made = makeApp();
      configureApp(made.typed);
      return made.app;
    };

    it('registers the 5mb confirm-only parser first and the 1mb parser second, exactly twice', () => {
      const app = configure();
      expect(app.useBodyParser).toHaveBeenCalledTimes(2);
      expect(app.useBodyParser.mock.calls[0][0]).toBe('json');
      expect(app.useBodyParser.mock.calls[0][1]).toEqual({ limit: '5mb', type: expect.any(Function) });
      expect(app.useBodyParser.mock.calls[1]).toEqual(['json', { limit: '1mb' }]);
    });

    it('the 5mb parser accepts only a JSON request to the import confirm path', () => {
      const app = configure();
      const type = app.useBodyParser.mock.calls[0][1].type as TypeFn;

      expect(type(fakeReq('/api/v1/collection/import/confirm', 'application/json'))).toBe(true);
      expect(type(fakeReq('/api/v1/collection/import/confirm', 'application/json; charset=utf-8'))).toBe(true);
    });

    it('ignores a query string on the confirm path', () => {
      const app = configure();
      const type = app.useBodyParser.mock.calls[0][1].type as TypeFn;

      expect(type(fakeReq('/api/v1/collection/import/confirm?x=1', 'application/json'))).toBe(true);
    });

    it.each([
      '/api/v1/collection/import/preview',
      '/api/v1/collection/import',
      '/api/v1/collection',
      '/api/v1/auth/login',
      '/api/v1/collection/import/confirm/extra',
      '/api/v1/sets',
    ])('the 5mb parser does not take %s', (path) => {
      const app = configure();
      const type = app.useBodyParser.mock.calls[0][1].type as TypeFn;

      expect(type(fakeReq(path, 'application/json'))).toBe(false);
    });

    it('the 5mb parser does not take a non-JSON body on the confirm path', () => {
      const app = configure();
      const type = app.useBodyParser.mock.calls[0][1].type as TypeFn;

      expect(type(fakeReq('/api/v1/collection/import/confirm', 'text/plain'))).toBe(false);
      expect(type(fakeReq('/api/v1/collection/import/confirm', undefined))).toBe(false);
    });
  });
});

describe('configureApp body limits over HTTP', () => {
  const original = process.env.TRUST_PROXY_HOPS;
  let app: NestExpressApplication;

  beforeAll(async () => {
    delete process.env.TRUST_PROXY_HOPS;
    const moduleRef = await Test.createTestingModule({ controllers: [HealthController] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (original === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = original;
    }
  });

  const bigJson = (bytes: number) => JSON.stringify({ filler: 'x'.repeat(bytes) });

  it('rejects a 2 MB JSON body on another route with 413 (limit stays 1 MB)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send(bigJson(2 * 1024 * 1024));

    expect(res.status).toBe(413);
  });

  it('does not answer 413 for a 2 MB JSON body on the import confirm path (it reaches routing)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/collection/import/confirm')
      .set('Content-Type', 'application/json')
      .send(bigJson(2 * 1024 * 1024));

    expect(res.status).not.toBe(413);
  });

  it('rejects a 6 MB JSON body on the import confirm path with 413', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/collection/import/confirm')
      .set('Content-Type', 'application/json')
      .send(bigJson(6 * 1024 * 1024));

    expect(res.status).toBe(413);
  });
});

describe('configureApp security headers', () => {
  const original = process.env.TRUST_PROXY_HOPS;
  const ORIGIN = 'http://localhost:3000';
  let app: NestExpressApplication;

  beforeAll(async () => {
    delete process.env.TRUST_PROXY_HOPS;
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (original === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = original;
    }
  });

  it('GET /api/v1/health carries the helmet headers and no X-Powered-By', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', ORIGIN);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });

    const csp = res.headers['content-security-policy'];
    expect(csp).toBeDefined();
    const directives = csp.split(';').map((d: string) => d.trim());
    expect(directives).toContain("script-src 'self'");
    expect(directives).toContain("default-src 'self'");
    expect(directives).toContain("object-src 'none'");
    expect(directives).toContain("frame-ancestors 'self'");
    const scriptSrc = directives.find((d: string) => d.startsWith('script-src '));
    expect(scriptSrc).not.toContain('unsafe-inline');
    expect(scriptSrc).not.toContain('unsafe-eval');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('keeps credentialed CORS for the web origin next to the helmet headers', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', ORIGIN);

    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('answers the CORS preflight with 204 and credentials allowed', async () => {
    const res = await request(app.getHttpServer())
      .options('/api/v1/health')
      .set('Origin', ORIGIN)
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not echo an unknown origin', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://evil.example.com');

    expect(res.headers['access-control-allow-origin']).not.toBe('http://evil.example.com');
  });
});

describe('configureApp CORS_ORIGIN list', () => {
  const originalHops = process.env.TRUST_PROXY_HOPS;
  const originalCors = process.env.CORS_ORIGIN;
  const ONE = 'https://web-one.example';
  const TWO = 'https://web-two.example';
  const EVIL = 'https://evil.example';
  const LOCAL = 'http://localhost:3000';

  const buildApp = async (corsOrigin: string): Promise<NestExpressApplication> => {
    delete process.env.TRUST_PROXY_HOPS;
    process.env.CORS_ORIGIN = corsOrigin;
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    const built = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(built);
    await built.init();
    return built;
  };

  const restoreEnv = () => {
    if (originalHops === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = originalHops;
    }
    if (originalCors === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCors;
    }
  };

  describe('two comma-separated origins', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await buildApp(`${ONE}, ${TWO}`);
    });

    afterAll(async () => {
      await app.close();
      restoreEnv();
    });

    it.each([ONE, TWO, LOCAL])('GET from %s gets the origin and credentials headers', async (origin) => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', origin);

      expect(res.status).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it.each([ONE, TWO, LOCAL])('preflight from %s gets 204 and both headers', async (origin) => {
      const res = await request(app.getHttpServer())
        .options('/api/v1/health')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('gives an unlisted origin no allow-origin header on a real request', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', EVIL);

      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('gives an unlisted origin no allow-origin header on the preflight', async () => {
      const res = await request(app.getHttpServer())
        .options('/api/v1/health')
        .set('Origin', EVIL)
        .set('Access-Control-Request-Method', 'POST');

      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('a single value without commas', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await buildApp(ONE);
    });

    afterAll(async () => {
      await app.close();
      restoreEnv();
    });

    it('allows that origin on a real request and on the preflight', async () => {
      const get = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', ONE);
      expect(get.headers['access-control-allow-origin']).toBe(ONE);
      expect(get.headers['access-control-allow-credentials']).toBe('true');

      const preflight = await request(app.getHttpServer())
        .options('/api/v1/health')
        .set('Origin', ONE)
        .set('Access-Control-Request-Method', 'POST');
      expect(preflight.status).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe(ONE);
      expect(preflight.headers['access-control-allow-credentials']).toBe('true');
    });

    it('still allows localhost and refuses a different origin', async () => {
      const local = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', LOCAL);
      expect(local.headers['access-control-allow-origin']).toBe(LOCAL);

      const other = await request(app.getHttpServer()).get('/api/v1/health').set('Origin', TWO);
      expect(other.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
