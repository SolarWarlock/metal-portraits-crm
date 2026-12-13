import type { HealthResponse } from "./types";

const API_BASE = "/api";

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE}/health`);
  if (!response.ok) {
    throw new Error(`API healthcheck failed (${response.status})`);
  }
  return (await response.json()) as HealthResponse;
}
