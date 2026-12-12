export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

async function request(service, path, { method = 'GET', body, query } = {}) {
  const url = new URL(`/api/${service}${path}`, window.location.origin);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, value);
      }
    }
  }
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Nao foi possivel conectar ao servidor');
  }
  if (response.status === 204) {
    return null;
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, data?.message ?? 'Falha na comunicacao com o servidor', data?.fields ?? {});
  }
  return data;
}

export const catalogApi = {
  list: (resource, query) => request('catalog', `/${resource}`, { query }),
  get: (resource, id) => request('catalog', `/${resource}/${id}`),
  create: (resource, body) => request('catalog', `/${resource}`, { method: 'POST', body }),
  update: (resource, id, body) => request('catalog', `/${resource}/${id}`, { method: 'PUT', body }),
  remove: (resource, id) => request('catalog', `/${resource}/${id}`, { method: 'DELETE' }),
  all: async (resource, query = {}) => {
    const page = await request('catalog', `/${resource}`, { query: { size: 500, sort: 'name,asc', ...query } });
    return page.content;
  },
};

export const schedulingApi = {
  list: (query) => request('scheduling', '/appointments', { query }),
  get: (id) => request('scheduling', `/appointments/${id}`),
  create: (body) => request('scheduling', '/appointments', { method: 'POST', body }),
  update: (id, body) => request('scheduling', `/appointments/${id}`, { method: 'PUT', body }),
  changeStatus: (id, status) => request('scheduling', `/appointments/${id}/status`, { method: 'PATCH', body: { status } }),
  remove: (id) => request('scheduling', `/appointments/${id}`, { method: 'DELETE' }),
  stats: () => request('scheduling', '/appointments/stats'),
  availability: (query) => request('scheduling', '/availability', { query }),
};
