import type { SavedItem, QueryResponse, IngestResponse, HealthResponse, Citation } from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

class ApiService {
  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const url = `${API_BASE}${endpoint}`;
    try {
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...options?.headers,
        },
        ...options,
      });

      if (!response.ok) {
        let errorDetail = `Request failed with status ${response.status}`;
        try {
          const errorJson = await response.json();
          if (errorJson.detail) {
            errorDetail = typeof errorJson.detail === 'string' 
              ? errorJson.detail 
              : JSON.stringify(errorJson.detail);
          }
        } catch {
          // Response was not JSON
        }
        throw new Error(errorDetail);
      }

      return await response.json();
    } catch (err: any) {
      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        throw new Error('Unable to connect to backend server. Please check that the backend API is running and reachable.');
      }
      throw err;
    }
  }

  async getHealth(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/health');
  }

  async getItems(): Promise<{ items: SavedItem[]; total: number }> {
    return this.request<{ items: SavedItem[]; total: number }>('/items');
  }

  async ingestNote(content: string, title?: string): Promise<IngestResponse> {
    return this.request<IngestResponse>('/ingest', {
      method: 'POST',
      body: JSON.stringify({
        source_type: 'note',
        content,
        title: title?.trim() || undefined,
      }),
    });
  }

  async ingestUrl(url: string, title?: string): Promise<IngestResponse> {
    return this.request<IngestResponse>('/ingest', {
      method: 'POST',
      body: JSON.stringify({
        source_type: 'url',
        url,
        title: title?.trim() || undefined,
      }),
    });
  }

  async deleteItem(id: string): Promise<{ id: string; message: string }> {
    return this.request<{ id: string; message: string }>(`/items/${id}`, {
      method: 'DELETE',
    });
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
            errorDetail = typeof errorJson.detail === 'string' 
              ? errorJson.detail 
              : JSON.stringify(errorJson.detail);
          }
        } catch {}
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
    } catch (err: any) {
      callbacks.onError(err.message || 'Stream connection error');
    }
  }
}

export const api = new ApiService();
