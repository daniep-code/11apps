import { auth } from './firebase';

/**
 * Wrapper around fetch() that automatically attaches the current user's
 * Firebase ID token as an Authorization Bearer header for protected /api/* routes.
 * If the token has just expired (HTTP 401), forces one refresh and retries once.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const buildHeaders = (token: string | null): Headers => {
    const headers = new Headers(init.headers);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  const currentUser = auth.currentUser;
  const initialToken = currentUser ? await currentUser.getIdToken() : null;

  const response = await fetch(input, {
    ...init,
    headers: buildHeaders(initialToken),
  });

  if (response.status === 401 && currentUser) {
    try {
      const refreshedToken = await currentUser.getIdToken(true);
      if (refreshedToken && refreshedToken !== initialToken) {
        return await fetch(input, {
          ...init,
          headers: buildHeaders(refreshedToken),
        });
      }
    } catch {
      // Return original 401 response if token refresh fails
    }
  }

  return response;
}
