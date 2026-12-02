import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const STRIPE_WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET')!;

interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
  created: number;
}

interface CheckoutSession {
  id: string;
  client_reference_id: string | null;
  payment_status: string;
  metadata: Record<string, string>;
  customer: string;
  subscription?: string;
}

interface Invoice {
  id: string;
  billing_reason: string;
  customer: string;
  subscription?: string;
  subscription_details?: {
    metadata: Record<string, string>;
  };
  parent?: {
    subscription_details?: {
      metadata: Record<string, string>;
    };
  };
}

interface Subscription {
  id: string;
  customer: string;
  status: string;
  metadata: Record<string, string>;
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'stripe-signature, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

async function verifyStripeSignature(payload: string, signature: string, secret: string): Promise<boolean> {
  const elements = signature.split(',');
  let timestamp = '';
  let v1 = '';

  for (const element of elements) {
    const [key, value] = element.split('=');
    if (key === 't') timestamp = value;
    if (key === 'v1') v1 = value;
  }

  if (!timestamp || !v1) {
    return false;
  }

  const now = Math.floor(Date.now() / 1000);
  const tolerance = 300; // 5 minutes
  if (Math.abs(now - parseInt(timestamp, 10)) > tolerance) {
    return false;
  }

  const signedPayload = `${timestamp}.${payload}`;
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const messageData = encoder.encode(signedPayload);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, messageData);
  const expectedSignature = Array.from(new Uint8Array(signatureBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  return expectedSignature === v1;
}

async function insertStripeEvent(supabase: ReturnType<typeof createClient>, eventId: string, eventType: string): Promise<{ duplicate: boolean }> {
  const { error } = await supabase
    .from('stripe_events')
    .insert({ event_id: eventId, event_type: eventType });

  if (error && error.code === '23505') {
    return { duplicate: true };
  }

  if (error) {
    throw new Error(`Failed to insert stripe event: ${error.message}`);
  }

  return { duplicate: false };
}

async function grantProDays(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  days: number,
  plan: 'monthly' | 'annual',
  stripeCustomerId: string
): Promise<void> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('pro_until')
    .eq('id', userId)
    .single();

  const currentProUntil = profile?.pro_until ? new Date(profile.pro_until) : null;
  const now = new Date();
  const baseDate = currentProUntil && currentProUntil > now ? currentProUntil : now;
  const newProUntil = new Date(baseDate);
  newProUntil.setDate(newProUntil.getDate() + days);

  await supabase
    .from('profiles')
    .update({
      pro_until: newProUntil.toISOString(),
      stripe_customer_id: stripeCustomerId,
      subscription_status: 'active',
      subscription_plan: plan,
    })
    .eq('id', userId);
}

async function handleCheckoutSessionCompleted(
  supabase: ReturnType<typeof createClient>,
  session: CheckoutSession
): Promise<void> {
  if (session.payment_status !== 'paid') {
    return;
  }

  const userId = session.client_reference_id || session.metadata.user_id;
  const days = parseInt(session.metadata.days || '30', 10);
  const plan = (session.metadata.plan as 'monthly' | 'annual') || 'monthly';

  if (!userId) {
    console.error('No user_id found in checkout session');
    return;
  }

  await grantProDays(supabase, userId, days, plan, session.customer);
}

async function handleInvoicePaid(
  supabase: ReturnType<typeof createClient>,
  invoice: Invoice
): Promise<void> {
  if (invoice.billing_reason !== 'subscription_cycle') {
    return;
  }

  const subscriptionMetadata = invoice.subscription_details?.metadata || invoice.parent?.subscription_details?.metadata;
  if (!subscriptionMetadata) {
    return;
  }

  const userId = subscriptionMetadata.user_id;
  const days = parseInt(subscriptionMetadata.days || '30', 10);
  const plan = (subscriptionMetadata.plan as 'monthly' | 'annual') || 'monthly';

  if (!userId) {
    console.error('No user_id found in invoice subscription metadata');
    return;
  }

  await grantProDays(supabase, userId, days, plan, invoice.customer);
}

async function handleSubscriptionUpdated(
  supabase: ReturnType<typeof createClient>,
  subscription: Subscription
): Promise<void> {
  await supabase
    .from('profiles')
    .update({ subscription_status: subscription.status })
    .eq('stripe_customer_id', subscription.customer);
}

async function handleSubscriptionDeleted(
  supabase: ReturnType<typeof createClient>,
  subscription: Subscription
): Promise<void> {
  await supabase
    .from('profiles')
    .update({ subscription_status: 'canceled' })
    .eq('stripe_customer_id', subscription.customer);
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
    const signature = req.headers.get('Stripe-Signature');
    if (!signature) {
      return new Response(JSON.stringify({ error: 'Missing Stripe-Signature header' }), {
        status: 400,
        headers: corsHeaders(),
      });
    }

    const payload = await req.text();
    const isValid = await verifyStripeSignature(payload, signature, STRIPE_WEBHOOK_SECRET);

    if (!isValid) {
      return new Response(JSON.stringify({ error: 'Invalid signature' }), {
        status: 400,
        headers: corsHeaders(),
      });
    }

    const event: StripeEvent = JSON.parse(payload);
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { duplicate } = await insertStripeEvent(supabase, event.id, event.type);
    if (duplicate) {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: corsHeaders(),
      });
    }

    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as CheckoutSession;
        await handleCheckoutSessionCompleted(supabase, session);
        break;
      }
      case 'invoice.paid': {
        const invoice = event.data.object as Invoice;
        await handleInvoicePaid(supabase, invoice);
        break;
      }
      case 'customer.subscription.updated': {
        const subscription = event.data.object as Subscription;
        await handleSubscriptionUpdated(supabase, subscription);
        break;
      }
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Subscription;
        await handleSubscriptionDeleted(supabase, subscription);
        break;
      }
      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: corsHeaders(),
    });
  } catch (err) {
    console.error('stripe-webhook error:', err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Internal server error' }), {
      status: 500,
      headers: corsHeaders(),
    });
  }
});
