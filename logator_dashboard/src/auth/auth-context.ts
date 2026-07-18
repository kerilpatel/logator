import { createContext } from "react";

import type { User } from "@/types/api";

export interface AuthState {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

// Kept apart from AuthProvider so that file only exports components and
// react-refresh can hot-reload it.
export const AuthContext = createContext<AuthState | null>(null);
