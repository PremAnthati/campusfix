export async function apiRequest(path = '', { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Could not reach CampusFix. Check your connection and try again.');
  }

  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw Object.assign(new Error(data?.message || 'CampusFix returned an unexpected response.'), {
      fields: data?.fields ?? {},
      status: response.status,
    });
  }
  return data;
}

export async function ticketRequest(path = '', options) {
  try {
    return await apiRequest(`/tickets${path}`, options);
  } catch (error) {
    if (error.status === 401) window.dispatchEvent(new Event('campusfix-session-ended'));
    throw error;
  }
}
