import type { AuthUser } from "../types/auth";
import { apiRequest } from "./client";

export interface LoginData {
  user: AuthUser;
  token: string;
}

export interface MeData {
  user: AuthUser;
}

export function login(email: string, password: string) {
  return apiRequest<LoginData>("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function getCurrentUser(token: string) {
  return apiRequest<MeData>("/v1/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
}
