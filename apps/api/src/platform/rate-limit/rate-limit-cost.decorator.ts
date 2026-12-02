import { SetMetadata } from '@nestjs/common';
import type { Request } from 'express';

export const rateLimitCostKey = 'ecosuitability:rate-limit-cost';

export type RateLimitCost = (request: Request) => number;

/** Charges a request more than one point, for example a batch by its size. */
export const RateLimitCostOf = (cost: RateLimitCost) =>
  SetMetadata(rateLimitCostKey, cost);
