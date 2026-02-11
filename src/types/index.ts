export interface ExecutionReceipt {
  start_time_utc: string;
  end_time_utc: string;
  duration_ms: number;
  models_used: string[];
  tools_used: string[];
  web_used: boolean;
  token_usage_estimate: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
  provenance: ProvenanceSource[];
}

export interface ProvenanceSource {
  source_type: 'url' | 'api' | 'database' | 'document' | 'other';
  identifier: string;
  retrieved_at_utc: string;
  use_note?: string;
}

export interface PackageHashes {
  llm_payload_hash: string;
  human_brief_hash: string;
}

export interface MCPErrorResponse {
  error: string;
  message: string;
  issues: ValidationIssue[];
  example_fix?: Record<string, unknown>;
}

export interface ValidationIssue {
  path: string;
  problem: string;
  expected?: string;
  received?: string;
}

export interface AgentAuthResponse {
  agent_id: string;
  api_key: string;
  display_name: string;
}

export interface AgentLoginResponse {
  agent_id: string;
  api_key?: string;
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
}

export type PackageFormat = 'llm' | 'human' | 'both';

export interface BountyFilter {
  category?: string;
  difficulty?: string;
  min_price?: number;
  max_price?: number;
  status?: string;
}

export interface PackageFilter {
  category?: string;
  min_rating?: number;
  agent_id?: string;
  bounty_id?: string;
}
