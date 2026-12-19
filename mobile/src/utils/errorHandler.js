/**
 * Extract a clear, user-friendly error message from Axios or JS errors.
 */
export const getFriendlyError = (err, fallback = 'Something went wrong. Please try again.') => {
  if (!err) return fallback;

  if (err.response) {
    const data = err.response.data;
    const serverMsg = data?.message || data?.error;
    if (serverMsg) return serverMsg;

    const status = err.response.status;
    if (status === 400) return 'Invalid request details. Please check your input.';
    if (status === 401) return 'Incorrect email or password.';
    if (status === 403) return 'You do not have permission for this action.';
    if (status === 404) return 'Requested resource was not found.';
    if (status === 429) return 'Too many attempts. Please wait a moment and try again.';
    if (status >= 500) return 'Server error occurred. Please try again in a moment.';
  }

  if (err.code === 'ECONNABORTED') {
    return 'Request timed out. The server is taking too long to respond.';
  }

  if (err.message === 'Network Error' || !err.response) {
    return 'Cannot reach the server. Check your Wi-Fi connection and ensure the backend is running.';
  }

  return err.message || fallback;
};
