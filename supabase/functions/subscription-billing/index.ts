import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function isAuthorized(req: Request): boolean {
  const expected = Deno.env.get('CRON_SECRET');
  const provided = req.headers.get('x-cron-secret') ?? '';
  if (!expected || !provided || expected.length !== provided.length) return false;

  let difference = 0;
  for (let i = 0; i < expected.length; i++) {
    difference |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return difference === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!isAuthorized(req)) return new Response('Unauthorized', { status: 401 });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return new Response('Server configuration error', { status: 500 });

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  try {
    const now = new Date();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
    const psStr = periodStart.toISOString().slice(0, 10);
    const peStr = periodEnd.toISOString().slice(0, 10);

    const { data: subscriptions, error: subscriptionsError } = await supabase
      .from('subscriptions')
      .select('id, user_id, plan_fee, per_doc_fee')
      .in('status', ['active', 'grace'])
      .eq('auto_renew', true);
    if (subscriptionsError) throw subscriptionsError;

    let created = 0;
    let skipped = 0;

    for (const subscription of subscriptions ?? []) {
      const { data: existing, error: existingError } = await supabase
        .from('subscription_invoices')
        .select('id')
        .eq('user_id', subscription.user_id)
        .eq('period_start', psStr)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        skipped++;
        continue;
      }

      const { count: documents, error: documentsError } = await supabase
        .from('faturas')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', subscription.user_id)
        .eq('incluir_saft', true)
        .gte('data_emissao', psStr)
        .lte('data_emissao', peStr);
      if (documentsError) throw documentsError;

      const planFee = Number(subscription.plan_fee);
      const perDocFee = Number(subscription.per_doc_fee);
      const documentCount = documents ?? 0;
      if (!Number.isFinite(planFee) || !Number.isFinite(perDocFee) || planFee < 0 || perDocFee < 0) {
        throw new Error('Invalid subscription pricing configuration');
      }

      const documentsFee = documentCount * perDocFee;
      const { data: invoice, error: invoiceError } = await supabase
        .from('subscription_invoices')
        .insert({
          subscription_id: subscription.id,
          user_id: subscription.user_id,
          period_start: psStr,
          period_end: peStr,
          plan_fee: planFee,
          documents_count: documentCount,
          documents_fee: documentsFee,
          total: planFee + documentsFee,
          status: 'pending',
        })
        .select('id')
        .single();
      if (invoiceError) {
        if (invoiceError.code === '23505') {
          skipped++;
          continue;
        }
        throw invoiceError;
      }

      const { error: notificationError } = await supabase.from('notifications').insert({
        user_id: subscription.user_id,
        type: 'warning',
        title: 'Mensalidade disponível para pagamento',
        message: `A fatura da subscrição de ${psStr.slice(0, 7)} está disponível para pagamento.`,
      });
      if (notificationError) {
        console.error('Could not notify subscription owner', invoice.id, notificationError);
      }
      created++;
    }

    return new Response(JSON.stringify({ ok: true, created, skipped }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Subscription billing run failed', error);
    return new Response(JSON.stringify({ ok: false, error: 'Billing run failed' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
