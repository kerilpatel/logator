export const LOG_LEVELS = ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface User {
  id: number;
  username: string;
  email: string;
  date_joined: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Service {
  id: number;
  name: string;
  description: string;
  api_key: string;
  created_at: string;
  updated_at: string;
  log_count: number;
}

/** Only returned on creation and rotation. */
export interface ServiceWithSecret extends Service {
  secret_key: string;
}

export interface LogEntry {
  id: number;
  timestamp: string;
  received_at: string;
  log_level: LogLevel;
  log_tag: string;
  message: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface TailResponse {
  results: LogEntry[];
  last_id: number;
}

export interface StatsSummary {
  total: number;
  errors: number;
  first_seen: string | null;
  last_seen: string | null;
  error_rate: number;
}

export type VolumeBucket = { bucket: string } & Record<LogLevel, number>;

export interface Stats {
  range: string;
  granularity: string;
  since: string;
  until: string;
  summary: StatsSummary;
  volume_over_time: VolumeBucket[];
  by_level: { log_level: LogLevel; count: number }[];
  by_tag: { log_tag: string; count: number }[];
}

export interface LogFilters {
  level?: LogLevel[];
  tag?: string;
  start?: string;
  end?: string;
  q?: string;
  page?: number;
  page_size?: number;
}

export const STATS_RANGES = ["1h", "6h", "24h", "7d", "30d"] as const;
export type StatsRange = (typeof STATS_RANGES)[number];
