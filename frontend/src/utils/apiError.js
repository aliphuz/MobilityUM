/** Turns any failed request into one readable sentence. Always returns a string. */
export function apiErrorText(error, fallback = 'Something went wrong. Please try again.') {
  if (error && !error.response && error.request) {
    return 'Unable to reach the server. Please check your connection and try again.'
  }
  if (error?.response?.status === 413) return 'The file is too large. Please upload a smaller file.'

  const data = error?.response?.data
  // Proxies may answer with an HTML error page, which must not be shown.
  if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) return data
  if (typeof data?.message === 'string' && data.message) return data.message
  return fallback
}

/** Field errors returned by the API as { field: ["message"] }, flattened to { field: "message" }. */
export function apiFieldErrors(error) {
  const errors = error?.response?.data?.errors
  if (!errors || typeof errors !== 'object') return {}
  return Object.fromEntries(
    Object.entries(errors).map(([field, messages]) => [field, Array.isArray(messages) ? messages[0] : String(messages)]),
  )
}
