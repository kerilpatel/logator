/**
 * DRF tokens live in localStorage, which is readable by any injected script.
 * A cookie-less SPA with opaque tokens has no better option without adding
 * refresh-token machinery; the tradeoff is documented in the README rather
 * than papered over.
 */
const TOKEN_KEY = "logator.token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* private browsing */
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private browsing */
  }
}
