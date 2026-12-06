// Centralized, sanitized messages for ordinary users. Never reflect raw server text.
export function apiMessage(error, fallback = 'Something went wrong. Please try again.') {
  const status = error?.response?.status;
  if (status === 401) return 'Your session has expired. Please log in again.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 404) return 'The requested item could not be found.';
  if ((status === 400 || status === 409) && error.response.data?.code === 'fitness_profile_validation') return error.response.data.message;
  if (status === 413) return 'The upload is too large.';
  if (status === 429) return 'Too many attempts. Please try again later.';
  if (status === 503) return 'This service is temporarily unavailable. Please try again later.';
  if (status >= 500 || !error?.response) return 'Something went wrong. Please try again later.';
  return fallback;
}
