export interface SavedItem {
  id: string;
  source_type: 'note' | 'url';
  title: string;
  url: string | null;
  raw_content: string;
  chunk_count: number;
  created_at: string;
}

export interface Citation {
  chunk_id: string;
  item_id: string;
  item_title: string;
  source_type: 'note' | 'url';
  url: string | null;
  chunk_index: number;
  snippet: string;
  similarity_score: number;
}

export interface QueryResponse {
  question: string;
  answer: string;
  citations: Citation[];
  retrieval_count: number;
  model_used: string;
  execution_time_ms: number;
}

export interface IngestResponse {
  id: string;
  source_type: string;
  title: string;
  url: string | null;
  chunks_created: number;
  created_at: string;
  message: string;
}

export interface HealthResponse {
  status: string;
  items_count: number;
  chunks_count: number;
  embedding_model: string;
  chat_model: string;
  openrouter_configured: boolean;
  error?: string;
}

export interface AdminLoginResponse {
  access_token: string;
  token_type: string;
  username: string;
  expires_in: number;
}

export interface AdminMeResponse {
  username: string;
  authenticated: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  model_used?: string;
  execution_time_ms?: number;
  isStreaming?: boolean;
  error?: string;
}
