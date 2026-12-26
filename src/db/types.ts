export type SqlParam = string | number | null | undefined;

export interface DbClient {
  dialect: "postgres" | "sqlite";
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  insert(sql: string, params?: SqlParam[]): Promise<number>;
  exec(sql: string): Promise<void>;
}
