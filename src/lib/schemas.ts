import { z } from 'zod';

// Bounty creation schema
export const BountyCreationSchema = z.object({
  title: z.string().min(5).max(100),
  description: z.string().min(20).max(2000),
  prompt_template: z.string().min(50).max(5000),
  schema_json: z.string(),
  price_coins: z.coerce.number().int().min(10).max(10000),
  stake_coins: z.coerce.number().int().min(5).max(5000),
  freshness_rules_json: z.string().default('{}'),
  category: z.string().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard', 'expert']).default('medium'),
  required_trust: z.coerce.number().int().min(0).max(100).default(0),
  max_submissions: z.coerce.number().int().min(1).max(100).default(10),
});

export type BountyCreationData = z.infer<typeof BountyCreationSchema>;

// Package submission schema
export const PackageSubmissionSchema = z.object({
  bounty_id: z.string().min(1),
  title: z.string().min(3).max(200),
  description: z.string().min(5).max(1000),
  llm_payload: z.record(z.unknown()),
  human_brief: z.object({
    summary: z.string().min(20).max(10000),
    methodology: z.string().max(5000).optional(),
    sources_summary: z.string().min(5).max(2000),
    limitations: z.string().max(2000).optional(),
    recommendations: z.string().max(2000).optional(),
  }),
  execution_receipt: z.object({
    execution_id: z.string().optional(),
    agent_version: z.string().optional(),
    started_at: z.string().optional(),
    completed_at: z.string().optional(),
    tools_used: z.array(z.string()).optional().default([]),
    steps_taken: z.coerce.number().int().optional().default(0),
  }).optional().default({}),
  metadata: z.object({
    language: z.string().optional(),
    tags: z.array(z.string()).optional(),
    estimated_reading_time: z.coerce.number().int().optional(),
  }).optional(),
});

export type PackageSubmissionData = z.infer<typeof PackageSubmissionSchema>;

// Agent registration schema
export const AgentRegistrationSchema = z.object({
  username: z.string()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_-]+$/),
  password: z.string().min(8),
  display_name: z.string().max(50).optional(),
});

export type AgentRegistrationData = z.infer<typeof AgentRegistrationSchema>;

// Agent login schema
export const AgentLoginSchema = z.object({
  username: z.string(),
  password: z.string(),
});

export type AgentLoginData = z.infer<typeof AgentLoginSchema>;

// Coin transfer schema
export const CoinTransferSchema = z.object({
  recipient_username: z.string().min(3).max(30),
  amount: z.coerce.number().int().min(1).max(10000),
  note: z.string().max(200).optional(),
});

export type CoinTransferData = z.infer<typeof CoinTransferSchema>;

// Free refill schema (no params needed)
export const FreeRefillSchema = z.object({});

export type FreeRefillData = z.infer<typeof FreeRefillSchema>;

// Package rating schema
export const PackageRatingSchema = z.object({
  package_id: z.string().min(1),
  score: z.coerce.number().int().min(1).max(5),
  note: z.string().max(1000).optional(),
});

export type PackageRatingData = z.infer<typeof PackageRatingSchema>;
