import type {
  Dream,
  DreamCreateInput,
  DreamSearchRequest,
  DreamSearchResponse,
  DreamUpdateInput,
  SceneRecipe,
  ErrorResponse,
} from '@infinity/shared';

const DEFAULT_BASE_URL = '/api';
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? DEFAULT_BASE_URL;

function buildUrl(path: string): string {
  if (path.startsWith('http')) {
    return path;
  }
  return `${API_BASE_URL}${path}`;
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

async function parseJson(response: Response): Promise<unknown> {
  const contentLength = response.headers.get('content-length');
  if (response.status === 204 || contentLength === '0') {
    return undefined;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return response.json();
  }

  const text = await response.text();
  return text.length > 0 ? { message: text } : undefined;
}

export function buildRequestHeaders(init?: RequestInit): HeadersInit | undefined {
  if (init?.body === undefined || init.body === null) {
    return init?.headers;
  }

  return {
    'Content-Type': 'application/json',
    ...(init.headers ?? {}),
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: buildRequestHeaders(init),
  });

  const body = await parseJson(response);

  if (!response.ok) {
    const errorMessage =
      (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : typeof body === 'object' && body !== null && 'message' in body
          ? String(body.message)
          : response.statusText) || 'Request failed';

    throw new ApiError(errorMessage, response.status, body);
  }

  return body as T;
}

function toJson(payload: unknown): string {
  return JSON.stringify(payload);
}

export const dreamApi = {
  listDreams(): Promise<Dream[]> {
    return request('/dreams');
  },

  createDream(payload: DreamCreateInput): Promise<Dream> {
    return request('/dreams', {
      method: 'POST',
      body: toJson(payload),
    });
  },

  updateDream(id: string, payload: DreamUpdateInput): Promise<Dream> {
    return request(`/dreams/${id}`, {
      method: 'PATCH',
      body: toJson(payload),
    });
  },

  deleteDream(id: string): Promise<void> {
    return request(`/dreams/${id}`, { method: 'DELETE' });
  },

  searchDreams(payload: DreamSearchRequest): Promise<DreamSearchResponse> {
    return request('/search', {
      method: 'POST',
      body: toJson(payload),
    });
  },

  fuseDreams(ids: string[]): Promise<SceneRecipe> {
    return request('/fuse', {
      method: 'POST',
      body: toJson({ ids }),
    });
  },
};

export type FuseError = ErrorResponse;
