const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

async function request<T>(path: string, options?: RequestInit): Promise<{ data: T | null; error: { code: string; message: string } | null }> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  const json = await res.json();
  return json;
}

export const api = {
  extractHoles: (body: { center_id: string; raw_text: string; client_type: string }) =>
    request('/api/holes/extract', { method: 'POST', body: JSON.stringify(body) }),
  saveHoles: (body: { request_id: string; holes: unknown[] }) =>
    request('/api/holes', { method: 'POST', body: JSON.stringify(body) }),
  updateHole: (id: string, body: Record<string, unknown>) =>
    request(`/api/holes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  getCenterCapacity: (centerId: string, fiscalYear?: number) =>
    request(`/api/centers/${centerId}/capacity${fiscalYear ? `?fiscal_year=${fiscalYear}` : ''}`),
  generateDocument: (requestId: string) =>
    request(`/api/requests/${requestId}/document`, { method: 'POST' }),
  getUnfilledHoles: (params?: { job_group?: string; area?: string; period_months?: number }) => {
    const q = new URLSearchParams();
    if (params?.job_group) q.set('job_group', params.job_group);
    if (params?.area) q.set('area', params.area);
    if (params?.period_months) q.set('period_months', String(params.period_months));
    return request(`/api/holes/unfilled?${q.toString()}`);
  },
};
