-- Migration: Stripe Checkout Integration
-- Description: Adiciona colunas de assinatura Stripe em profiles e cria tabela de eventos Stripe
-- Date: 2026-12-02

-- ============================================================================
-- 1. ADICIONAR COLUNAS DE STRIPE NA TABELA PUBLIC.PROFILES
-- ============================================================================
-- Adiciona colunas nullable para armazenar informações de assinatura do Stripe
-- IF NOT EXISTS garante idempotência da migration

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS stripe_customer_id text;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS subscription_status text;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS subscription_plan text;

-- Comentários nas colunas para documentação
COMMENT ON COLUMN public.profiles.stripe_customer_id IS 'ID do cliente no Stripe (customer_id)';
COMMENT ON COLUMN public.profiles.subscription_status IS 'Status da assinatura: active, canceled, past_due, trialing, etc.';
COMMENT ON COLUMN public.profiles.subscription_plan IS 'Identificador do plano/price_id do Stripe';

-- ============================================================================
-- 2. ÍNDICE ÚNICO PARA STRIPE_CUSTOMER_ID (APENAS VALORES NÃO NULOS)
-- ============================================================================
-- Garante que cada customer_id do Stripe seja único na tabela profiles
-- WHERE stripe_customer_id IS NOT NULL permite múltiplos NULLs (padrão PostgreSQL)

CREATE UNIQUE INDEX IF NOT EXISTS profiles_stripe_customer_id_unique
ON public.profiles (stripe_customer_id)
WHERE stripe_customer_id IS NOT NULL;

-- ============================================================================
-- 3. CRIAR TABELA PUBLIC.STRIPE_EVENTS PARA IDEMPOTÊNCIA DE WEBHOOKS
-- ============================================================================
-- Armazena eventos processados do Stripe para evitar processamento duplicado
-- Apenas service_role (Edge Functions) tem acesso via RLS

CREATE TABLE IF NOT EXISTS public.stripe_events (
    event_id text PRIMARY KEY,
    event_type text NOT NULL,
    processed_at timestamptz NOT NULL DEFAULT now()
);

-- Comentários na tabela e colunas
COMMENT ON TABLE public.stripe_events IS 'Log de eventos Stripe processados para idempotência de webhooks';
COMMENT ON COLUMN public.stripe_events.event_id IS 'ID único do evento no Stripe (evt_xxx)';
COMMENT ON COLUMN public.stripe_events.event_type IS 'Tipo do evento (ex: checkout.session.completed, customer.subscription.updated)';
COMMENT ON COLUMN public.stripe_events.processed_at IS 'Timestamp de quando o evento foi processado';

-- ============================================================================
-- 4. HABILITAR ROW LEVEL SECURITY (RLS) EM STRIPE_EVENTS
-- ============================================================================
-- Apenas service_role (Edge Functions) pode ler/escrever
-- NENHUMA policy pública é criada - acesso restrito ao backend

ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. GRANT PERMISSIONS PARA SERVICE_ROLE (EDGE FUNCTIONS)
-- ============================================================================
-- Garante que o service_role tenha acesso total à tabela stripe_events
-- O service_role bypassa RLS automaticamente, mas grants explícitos são boa prática

GRANT ALL ON public.stripe_events TO service_role;
GRANT USAGE ON SCHEMA public TO service_role;

-- ============================================================================
-- NOTAS IMPORTANTES:
-- ============================================================================
-- 1. A tabela stripe_events NÃO possui policies públicas - apenas service_role acessa
-- 2. Edge Functions usam service_role key para ler/escrever em stripe_events
-- 3. O índice único parcial em profiles.stripe_customer_id permite múltiplos usuários
--    sem customer_id (NULL) mas garante unicidade quando preenchido
-- 4. Colunas em profiles são nullable para não quebrar usuários existentes
-- 5. Migration é idempotente (IF NOT EXISTS) - pode ser executada múltiplas vezes
