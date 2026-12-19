import type {
  SavedItem,
  QueryResponse,
  IngestResponse,
  HealthResponse,
  Citation,
  AdminLoginResponse,
  AdminMeResponse,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const ADMIN_TOKEN_KEY = 'aki_admin_token';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

class ApiService {
  getAdminToken(): string | null {
    try {
      return localStorage.getItem(ADMIN_TOKEN_KEY);
    } catch {
      return null;
    }
  }

  setAdminToken(token: string | null): void {
    try {
      if (token) {
        localStorage.setItem(ADMIN_TOKEN_KEY, token);
      } else {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
      }
    } catch {
      // Ignore storage failures
    }
  }

  adminLogout(): void {
    this.setAdminToken(null);
  }

  private async request<T>(
    endpoint: string,
    options?: RequestInit,
    requireAuth: boolean = false
  ): Promise<T> {
    const url = `${API_BASE}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    if (options?.headers) {
      const extra = options.headers as Record<string, string>;
      Object.assign(headers, extra);
    }

    if (requireAuth) {
      const token = this.getAdminToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      if (!response.ok) {
        let errorDetail = `Request failed with status ${response.status}`;
        try {
          const errorJson = await response.json();
          if (errorJson.detail) {
            errorDetail =
              typeof errorJson.detail === 'string'
                ? errorJson.detail
                : JSON.stringify(errorJson.detail);
          }
        } catch {
          // Response was not JSON
        }
        if (response.status === 401 && requireAuth) {
          this.setAdminToken(null);
        }
        throw new ApiError(errorDetail, response.status);
      }

      return await response.json();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        throw err;
      }
      if (err instanceof TypeError && err.message.includes('fetch')) {
        throw new ApiError(
          'Unable to connect to backend server. Please check that the backend API is running and reachable.',
          0
        );
      }
      throw err instanceof Error ? err : new Error('Unexpected request error');
    }
  }

  async getHealth(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/health');
  }

  async adminLogin(username: string, password: string): Promise<AdminLoginResponse> {
    const res = await this.request<AdminLoginResponse>('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    this.setAdminToken(res.access_token);
    return res;
  }

  async getAdminMe(): Promise<AdminMeResponse> {
    return this.request<AdminMeResponse>('/admin/me', undefined, true);
  }

  async getItems(): Promise<{ items: SavedItem[]; total: number }> {
    return this.request<{ items: SavedItem[]; total: number }>('/items', undefined, true);
  }

  async ingestNote(content: string, title?: string): Promise<IngestResponse> {
    return this.request<IngestResponse>(
      '/ingest',
      {
        method: 'POST',
        body: JSON.stringify({
          source_type: 'note',
          content,
          title: title?.trim() || undefined,
        }),
      },
      true
    );
  }

  async ingestUrl(url: string, title?: string): Promise<IngestResponse> {
    return this.request<IngestResponse>(
      '/ingest',
      {
        method: 'POST',
        body: JSON.stringify({
          source_type: 'url',
          url,
          title: title?.trim() || undefined,
        }),
      },
      true
    );
  }

  async deleteItem(id: string): Promise<{ id: string; message: string }> {
    return this.request<{ id: string; message: string }>(
      `/items/${id}`,
      {
        method: 'DELETE',
      },
      true
    );
  }

  async queryKnowledge(
    question: string,
    top_k: number = 4,
    min_similarity: number = 0.0
  ): Promise<QueryResponse> {
    return this.request<QueryResponse>('/query', {
      method: 'POST',
      body: JSON.stringify({
        question,
        top_k,
        min_similarity,
      }),
    });
  }

  async queryKnowledgeStream(
    question: string,
    top_k: number = 4,
    min_similarity: number = 0.0,
    callbacks: {
      onCitations: (citations: Citation[], model: string) => void;
      onToken: (token: string) => void;
      onDone: (executionTimeMs: number) => void;
      onError: (error: string) => void;
    }
  ): Promise<void> {
    const url = `${API_BASE}/query/stream`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify({
          question,
          top_k,
          min_similarity,
        }),
      });

      if (!response.ok) {
        let errorDetail = `Request failed with status ${response.status}`;
        try {
          const errorJson = await response.json();
          if (errorJson.detail) {
            errorDetail =
              typeof errorJson.detail === 'string'
                ? errorJson.detail
                : JSON.stringify(errorJson.detail);
          }
        } catch {
          // Non-JSON response
        }
        callbacks.onError(errorDetail);
        return;
      }

      if (!response.body) {
        callbacks.onError('ReadableStream not supported by browser');
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            try {
              const event = JSON.parse(trimmed.slice(6));
              if (event.type === 'citations') {
                callbacks.onCitations(event.citations || [], event.model || 'OpenRouter');
              } else if (event.type === 'token') {
                callbacks.onToken(event.content || '');
              } else if (event.type === 'done') {
                callbacks.onDone(event.execution_time_ms || 0);
              } else if (event.type === 'error') {
                callbacks.onError(event.message || 'Streaming error');
              }
            } catch {
              // Ignore malformed JSON chunks
            }
          }
        }
      }
    } catch (err: unknown) {
      callbacks.onError(err instanceof Error ? err.message : 'Stream connection error');
    }
  }
}

export const api = new ApiService();
