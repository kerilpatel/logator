import { api } from "@/lib/api-client";
import type { AuthResponse, User } from "@/types/api";

export const authApi = {
  login: (username: string, password: string) =>
    api.post<AuthResponse>("/auth/login/", { username, password }),

  register: (username: string, email: string, password: string) =>
    api.post<AuthResponse>("/auth/register/", { username, email, password }),

  logout: () => api.post<void>("/auth/logout/"),

  me: () => api.get<User>("/auth/me/"),
};
