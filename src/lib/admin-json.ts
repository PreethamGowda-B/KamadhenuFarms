/** Admin endpoints must return JSON, never a dashboard or login HTML document. */
export async function adminJson<T>(res: Response): Promise<T> {
  if (res.redirected || !res.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The server returned a page instead of data. Sign in again or retry after deployment.');
  }
  let data: T & {message?: string;error?: string};
  try { data = await res.json(); } catch { throw new Error('The server returned an invalid response. Please retry.'); }
  if (!res.ok) throw new Error(data.message || data.error || (res.status === 401 || res.status === 403 ? 'Administrator sign-in required.' : 'Unable to complete the request.'));
  return data;
}
