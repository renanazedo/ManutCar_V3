import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY')!;
const APP_BASE_URL = Deno.env.get('APP_BASE_URL') || 'https://manutcarv3.vercel.app';

const STRIPE_PRICE_MONTHLY_CARD = Deno.env.get('STRIPE_PRICE_MONTHLY_CARD')!;
const STRIPE_PRICE_MONTHLY_PIX = Deno.env.get('STRIPE_PRICE_MONTHLY_PIX')!;
const STRIPE_PRICE_ANNUAL_CARD = Deno.env.get('STRIPE_PRICE_ANNUAL_CARD')!;
const STRIPE_PRICE_ANNUAL_PIX = Deno.env.get('STRIPE_PRICE_ANNUAL_PIX')!;

interface CheckoutRequest {
  plan: 'monthly' | 'annual';
  method: 'card' | 'pix';
  returnUrl?: string;
}

interface StripeCustomer {
  id: string;
  email?: string;
}

interface StripeSession {
  id: string;
  url: string | null;
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

function getPriceId(plan: 'monthly' | 'annual', method: 'card' | 'pix'): { priceId: string; mode: 'subscription' | 'payment'; days: number } {
  if (plan === 'monthly' && method === 'card') {
    return { priceId: STRIPE_PRICE_MONTHLY_CARD, mode: 'subscription', days: 30 };
  }
  if (plan === 'monthly' && method === 'pix') {
    return { priceId: STRIPE_PRICE_MONTHLY_PIX, mode: 'payment', days: 30 };
  }
  if (plan === 'annual' && method === 'card') {
    return { priceId: STRIPE_PRICE_ANNUAL_CARD, mode: 'subscription', days: 365 };
  }
  return { priceId: STRIPE_PRICE_ANNUAL_PIX, mode: 'payment', days: 365 };
}

function decodeJwtPayload(token: string): { iss?: string; exp?: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1]));
    return { iss: payload.iss, exp: payload.exp };
  } catch {
    return null;
  }
}

async function getOrCreateStripeCustomer(userId: string, email: string | undefined, supabaseAdmin: ReturnType<typeof createClient>): Promise<string> {
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('stripe_customer_id')
    .eq('id', userId)
    .single();

  if (profile?.stripe_customer_id) {
    return profile.stripe_customer_id;
  }

  const params = new URLSearchParams();
  if (email) {
    params.append('email', email);
  }
  params.append('metadata[supabase_user_id]', userId);

  const customerRes = await fetch('https://api.stripe.com/v1/customers', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });

  if (!customerRes.ok) {
    const err = await customerRes.json();
    throw new Error(`Failed to create Stripe customer: ${err.error?.message || 'Unknown error'}`);
  }

  const customer: StripeCustomer = await customerRes.json();

  await supabaseAdmin
    .from('profiles')
    .update({ stripe_customer_id: customer.id })
    .eq('id', userId);

  return customer.id;
}

async function createCheckoutSession(
  customerId: string,
  userId: string,
  priceId: string,
  mode: 'subscription' | 'payment',
  method: 'card' | 'pix',
  plan: 'monthly' | 'annual',
  days: number,
  returnUrl: string
): Promise<string> {
  const successUrl = `${returnUrl}?checkout=success`;
  const cancelUrl = `${returnUrl}?checkout=cancel`;

  const params = new URLSearchParams({
    customer: customerId,
    client_reference_id: userId,
    mode,
    'allowed_payment_method_types[0]': method,
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': '1',
    'metadata[supabase_user_id]': userId,
    'metadata[plan]': plan,
    'metadata[method]': method,
    'metadata[days]': String(days),
    success_url: successUrl,
    cancel_url: cancelUrl,
  });

  if (mode === 'subscription') {
    params.append('subscription_data[metadata][supabase_user_id]', userId);
    params.append('subscription_data[metadata][plan]', plan);
    params.append('subscription_data[metadata][days]', String(days));
  }

  const sessionRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });

  if (!sessionRes.ok) {
    const err = await sessionRes.json();
    throw new Error(`Failed to create checkout session: ${err.error?.message || 'Unknown error'}`);
  }

  const session: StripeSession = await sessionRes.json();

  if (!session.url) {
    throw new Error('Checkout session created without URL');
  }

  return session.url;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders() });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: corsHeaders(),
    });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Missing authorization header' }), {
        status: 401,
        headers: corsHeaders(),
      });
    }

    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const decoded = decodeJwtPayload(token);

    const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: { user }, error: userError } = await authClient.auth.getUser(token);

    if (userError || !user) {
      console.error('Auth failed:', {
        message: userError?.message,
        status: userError?.status,
        tokenIss: decoded?.iss,
        expectedUrl: SUPABASE_URL,
      });
      return new Response(JSON.stringify({ error: `Token invalido: ${userError?.message || 'sessao expirada'}` }), {
        status: 401,
        headers: corsHeaders(),
      });
    }

    const body: CheckoutRequest = await req.json();
    const { plan, method, returnUrl } = body;

    if (!plan || !method) {
      return new Response(JSON.stringify({ error: 'Missing plan or method' }), {
        status: 400,
        headers: corsHeaders(),
      });
    }

    if (!['monthly', 'annual'].includes(plan) || !['card', 'pix'].includes(method)) {
      return new Response(JSON.stringify({ error: 'Invalid plan or method' }), {
        status: 400,
        headers: corsHeaders(),
      });
    }

    const sanitizedReturnUrl = returnUrl && returnUrl.startsWith('http') ? returnUrl : APP_BASE_URL;
    const { priceId, mode, days } = getPriceId(plan, method);

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const customerId = await getOrCreateStripeCustomer(user.id, user.email, supabaseAdmin);
    const sessionUrl = await createCheckoutSession(
      customerId,
      user.id,
      priceId,
      mode,
      method,
      plan,
      days,
      sanitizedReturnUrl
    );

    return new Response(JSON.stringify({ url: sessionUrl }), {
      status: 200,
      headers: corsHeaders(),
    });
  } catch (err) {
    console.error('create-checkout error:', err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal server error' }), {
      status: 500,
      headers: corsHeaders(),
    });
  }
});
