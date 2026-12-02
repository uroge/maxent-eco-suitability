import type { ReactNode } from 'react';

// Replaces @clerk/nextjs for the contract suite. next.config.ts uses it only in `next dev`.
const getToken = async (): Promise<string> => 'contract-session-token';

const session = { getToken, isLoaded: true, isSignedIn: true, userId: 'user_contract' };

export const useAuth = () => session;

type ClerkProviderProps = { children: ReactNode };

export const ClerkProvider: React.FC<ClerkProviderProps> = ({ children }) => children;

export const SignIn: React.FC = () => null;

export const UserButton: React.FC = () => null;

export const SignUp: React.FC = () => null;
