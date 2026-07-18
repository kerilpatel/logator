import { api } from "@/lib/api-client";
import type { AuthResponse, User } from "@/types/api";

export const authApi = {
  login: (username: string, password: string) =>
    api.post<AuthResponse>("/auth/login/", { username, password }),


  logout: () => api.post<void>("/auth/logout/"),

  me: () => api.get<User>("/auth/me/"),
};
