export async function ticketRequest(path = '', { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(`/api/tickets${path}`, {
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
    });
  }
  return data;
}
