export type ISODate = string;

export interface ApiMeta {
  requestId?: string;
  timestamp: ISODate;
  path?: string;
  version?: string;
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiPage {
  page: number;
  per_page: number;
  total_items: number;
  total_pages: number;
}

export interface ApiListMeta extends ApiMeta {
  paging?: ApiPage;
  sort?: { by: string; dir: 'asc' | 'desc' | 'ASC' | 'DESC' }[];
  filter?: Record<string, unknown>;
  filters?: Record<string, unknown>;
  summary?: {
    total: number;
    disponibles: number;
    reservados: number;
  };
}

export interface ApiResponse<T> {
  ok: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiListResponse<T> {
  ok: true;
  data: T[];
  meta: ApiListMeta;
}

export interface ApiErrorResponse {
  ok: false;
  data?: null;
  error: ApiError;
  meta: ApiMeta;
}
