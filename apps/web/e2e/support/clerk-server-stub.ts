import { NextResponse } from 'next/server';

// Replaces @clerk/nextjs/server for the contract suite. next.config.ts uses it only in `next dev`.
const session = {
  userId: 'user_contract',
  isAuthenticated: true,
  getToken: async (): Promise<string> => 'contract-session-token',
};

export const auth = Object.assign(async () => session, { protect: async () => session });

export const createRouteMatcher = () => (): boolean => false;

export const clerkMiddleware = () => () => NextResponse.next();
