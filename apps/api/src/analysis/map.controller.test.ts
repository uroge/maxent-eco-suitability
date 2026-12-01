import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTHENTICATION_VERIFIER,
  type AuthenticationVerifier,
} from '../platform/auth/authentication-verifier';
import { AuthenticationGuard } from '../platform/auth/authentication.guard';
import { ApiException } from '../platform/errors/api.exception';
import { AuthenticatedRateLimitGuard } from '../platform/rate-limit/authenticated-rate-limit.guard';
import { MapRateLimitGuard } from '../platform/rate-limit/map-rate-limit.guard';
import { RateLimitService } from '../platform/rate-limit/rate-limit.service';
import { MapController } from './map.controller';
import { MapService } from './map.service';

const limits = new Map([
  ['authenticated-user', 120],
  ['authenticated-ip', 240],
  ['map-user', 600],
  ['map-ip', 1200],
]);

const mapPath = '/analyses/an_0123456789abcdef0123456789abcdef/map';

const layerId = 'ar_00000000000000000000000000000004';

const tilePath = `${mapPath}/tiles/${layerId}/1/0/0`;

// Two scores and two NoData cells, repeated across a display tile.
const scores = new Uint8Array(
  Float32Array.from({ length: 65_536 }, (_, index) =>
    index % 4 < 2 ? NaN : (index % 7) / 7,
  ).buffer,
);

const image = async () => ({
  body: Uint8Array.of(1),
  contentType: 'image/png',
});

const setup = async (): Promise<{
  app: NestExpressApplication;
  used: Map<string, number>;
}> => {
  const used = new Map<string, number>();
  const rateLimit = {
    consume: vi.fn(async (scope: string) => {
      const count = (used.get(scope) ?? 0) + 1;
      used.set(scope, count);
      if (count > (limits.get(scope) ?? Infinity)) {
        throw { msBeforeNext: 1500 };
      }
    }),
    retryAfterSeconds: () => 2,
  };
  const verifier: AuthenticationVerifier = {
    verify: async (authorization) => {
      if (authorization !== 'Bearer valid') {
        throw new ApiException(
          401,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.',
        );
      }
      return { userId: 'user_1', sessionId: 'session_1', role: 'user' };
    },
  };
  const maps = {
    tile: image,
    terrain: image,
    suitabilityWindow: async () => scores,
    capabilities: async () => ({}),
    vector: async () => Buffer.from('{}'),
    inspect: async () => ({}),
  };
  const module = await Test.createTestingModule({
    controllers: [MapController],
    providers: [
      { provide: MapService, useValue: maps },
      { provide: RateLimitService, useValue: rateLimit },
      { provide: AUTHENTICATION_VERIFIER, useValue: verifier },
      AuthenticationGuard,
      AuthenticatedRateLimitGuard,
      MapRateLimitGuard,
    ],
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  await app.listen(0, '127.0.0.1');
  return { app, used };
};

describe('map request limits', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  const get = (authorization?: string, path = tilePath) => {
    const pending = request(app!.getHttpServer()).get(path);
    return authorization
      ? pending.set('Authorization', authorization)
      : pending;
  };

  it('serves map use beyond the general limit without consuming it', async () => {
    const context = await setup();
    app = context.app;
    for (let index = 0; index < 600; index += 1) {
      expect((await get('Bearer valid')).status).toBe(200);
    }
    expect(context.used.get('map-ip')).toBe(600);
    expect(context.used.has('authenticated-user')).toBe(false);
    expect(context.used.has('authenticated-ip')).toBe(false);

    const limited = await get('Bearer valid');
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBe('2');
  }, 30_000);

  it('rejects unauthenticated map use before consuming map limits', async () => {
    const context = await setup();
    app = context.app;
    expect((await get()).status).toBe(401);
    expect(context.used.has('map-user')).toBe(false);
    expect(context.used.has('map-ip')).toBe(false);
  });

  it.each([
    ['terrain/1/0/0', false],
    ['suitability-window?z=1&x=0&y=0', false],
    ['capabilities', true],
    [`vectors/${layerId}`, true],
    ['inspect?longitude=1&latitude=1', true],
  ])(
    'applies the general limit to %s only when it is not a tile request',
    async (path, general) => {
      const context = await setup();
      app = context.app;
      expect((await get('Bearer valid', `${mapPath}/${path}`)).status).toBe(
        200,
      );
      expect(context.used.get('map-user')).toBe(1);
      expect(context.used.has('authenticated-user')).toBe(general);
    },
  );

  it('compresses scores for clients that accept gzip without changing their bytes', async () => {
    const context = await setup();
    app = context.app;
    const fetchScores = async (encoding: string) => {
      const response = await fetch(
        `${await context.app.getUrl()}${mapPath}/suitability-window?z=1&x=0&y=0`,
        {
          headers: {
            Authorization: 'Bearer valid',
            'Accept-Encoding': encoding,
          },
        },
      );
      return {
        headers: response.headers,
        body: new Uint8Array(await response.arrayBuffer()),
      };
    };
    const compressed = await fetchScores('gzip');
    const plain = await fetchScores('gzip;q=0, identity');
    expect(compressed.headers.get('content-encoding')).toBe('gzip');
    expect(Number(compressed.headers.get('content-length'))).toBeLessThan(
      131_072,
    );
    expect(compressed.headers.get('vary')).toContain('Accept-Encoding');
    expect(compressed.headers.get('cache-control')).toBe('private, no-store');
    expect(Buffer.from(compressed.body).equals(scores)).toBe(true);
    expect(plain.headers.get('content-encoding')).toBeNull();
    expect(Buffer.from(plain.body).equals(scores)).toBe(true);
  });
});
