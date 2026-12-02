import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { AuthenticatedRateLimitGuard } from './authenticated-rate-limit.guard';
import { RateLimitCostOf } from './rate-limit-cost.decorator';

class Handlers {
  public single(): void {}

  @RateLimitCostOf(
    (request) => (request.body as { datasets: unknown[] }).datasets.length / 4,
  )
  public batch(): void {}
}

const context = (handler: () => void, body: unknown = {}) => ({
  getHandler: () => handler,
  switchToHttp: () => ({
    getRequest: () => ({
      principal: { userId: 'user_1' },
      ip: '127.0.0.1',
      body,
    }),
    getResponse: () => ({ setHeader: vi.fn() }),
  }),
});

describe('AuthenticatedRateLimitGuard', () => {
  it('charges one point by default and a batch by its size', async () => {
    const consume = vi.fn().mockResolvedValue(undefined);
    const guard = new AuthenticatedRateLimitGuard(
      { consume, retryAfterSeconds: vi.fn() } as never,
      new Reflector(),
    );

    await guard.canActivate(context(Handlers.prototype.single) as never);
    expect(consume).toHaveBeenCalledWith('authenticated-user', 'user_1', 1);

    consume.mockClear();
    await guard.canActivate(
      context(Handlers.prototype.batch, {
        datasets: Array(19).fill({}),
      }) as never,
    );
    expect(consume).toHaveBeenCalledWith('authenticated-user', 'user_1', 5);
    expect(consume).toHaveBeenCalledWith('authenticated-ip', '127.0.0.1', 5);
  });
});
