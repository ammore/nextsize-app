import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization header' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Decode JWT to extract user ID
    const jwt = authHeader.replace('Bearer ', '');
    const parts = jwt.split('.');
    if (parts.length !== 3) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    let userId: string;
    try {
      const payload = JSON.parse(atob(parts[1]));
      userId = payload.sub;
      if (!userId) throw new Error('No sub claim');
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid token payload' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Plan gate via service role (bypasses RLS)
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: member } = await supabaseAdmin
      .from('household_member')
      .select('household_id, household(plan)')
      .eq('user_id', userId)
      .single();

    const plan = (member?.household as any)?.plan ?? 'free';
    if (plan !== 'pro') {
      return new Response(
        JSON.stringify({ error: 'upgrade_required', message: 'Voice logging requires a Pro plan.' }),
        { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { transcript } = await req.json();
    if (!transcript?.trim()) {
      return new Response(JSON.stringify({ error: 'Missing transcript' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
    const message = await anthropic.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 1024,
      messages: [{
        role: 'user',
        content: `You are helping a parent log their kids' clothing inventory. Parse the following spoken transcript into a list of clothing items.

For each item extract:
- name: item type (e.g. "Snow Suit", "Rain Jacket", "Leggings")
- brand: brand name if mentioned, otherwise null
- size: clothing size if mentioned (e.g. "4T", "6-12m", "size 8"), otherwise null
- source: where it came from if mentioned — one of: "Bought New", "Thrifted", "Poshmark", "eBay", "FB Marketplace", "Hand-me-down", "Gift", or null
- condition: one of "new", "like_new", "good", "fair", "poor" — infer from context if possible, default to "good"
- description: any additional details mentioned (color, pattern, style) as a short phrase, or null if none
- gender: infer from context if possible — one of "girls", "boys", "unisex", or null if unclear

Return ONLY valid JSON in this exact format, no explanation:
{"items": [{"name": "...", "brand": null, "size": null, "source": null, "condition": "good", "description": null, "gender": null}]}

Transcript: "${transcript}"`,
      }],
    });

    const content = message.content[0];
    if (content.type !== 'text') throw new Error('Unexpected response from Claude');
    const jsonMatch = content.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Could not parse Claude response');
    const parsed = JSON.parse(jsonMatch[0]);

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
