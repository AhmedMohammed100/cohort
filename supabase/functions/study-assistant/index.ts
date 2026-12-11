// AI requests run server-side so the provider API key never ships in the app.
// Deploy with: supabase functions deploy study-assistant
// Required Supabase function secret: GEMINI_API_KEY.
// Optional: GEMINI_MODEL (defaults to the low-latency gemini-3.5-flash-lite).
// @ts-nocheck
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return respond({ error: 'Use POST for study assistant requests.' }, 405);

  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return respond({ error: 'Sign in before using the study assistant.' }, 401);
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const providerKey = Deno.env.get('GEMINI_API_KEY');
    if (!supabaseUrl || !anonKey) return respond({ error: 'Supabase function configuration is incomplete.' }, 500);
    if (!providerKey) return respond({ error: 'The study assistant is not configured yet. Ask the project owner to add the AI provider key to Supabase function secrets.' }, 503);

    const token = authorization.slice('Bearer '.length);
    const client = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: authError } = await client.auth.getUser(token);
    if (authError || !user) return respond({ error: 'Your session has expired. Sign in again.' }, 401);

    const body = await request.json();
    const { courseKey, courseName, cohortId, mode, question, sourceText = '' } = body ?? {};
    if (!['explain', 'summarize', 'practice'].includes(mode)) return respond({ error: 'Choose Explain, Summarize, or Practice.' }, 400);
    if (typeof cohortId !== 'string' || typeof courseKey !== 'string' || typeof courseName !== 'string' || typeof question !== 'string') return respond({ error: 'Course and question details are required.' }, 400);
    if (!question.trim() || question.length > 2000) return respond({ error: 'Keep the question between 1 and 2,000 characters.' }, 400);
    if (typeof sourceText !== 'string' || sourceText.length > 12000) return respond({ error: 'Pasted class text must be 12,000 characters or less.' }, 400);
    if (mode === 'summarize' && !sourceText.trim()) return respond({ error: 'Paste the course material you want summarized.' }, 400);

    const { data: membership, error: membershipError } = await client.from('cohort_members').select('user_id').eq('cohort_id', cohortId).eq('user_id', user.id).maybeSingle();
    if (membershipError || !membership) return respond({ error: 'Your account is not a member of this cohort.' }, 403);

    const modeInstruction = mode === 'explain'
      ? 'Explain the requested topic clearly for a Diploma in Information Technology student. Start with a plain-language explanation, then give one small relevant example. If course text is supplied, prioritize it and distinguish any extra general explanation. Keep it concise.'
      : mode === 'summarize'
        ? 'Summarize only the supplied course text. Use short plain-text labels, key ideas, and a brief revision checklist. Do not invent content absent from the text.'
        : 'Create five short original practice questions about the requested topic, mixing recall and application. Put the answer key after the questions and explain each answer in one sentence. If course text is supplied, base the questions on that text.';
    const userPrompt = [
      `Course: ${courseKey} — ${courseName}`,
      `Student request: ${question.trim()}`,
      sourceText.trim() ? `Student-provided class text:\n${sourceText.trim()}` : 'No class text was supplied.',
    ].join('\n\n');
    const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': providerKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `You are a clear, concise study aid for a student at Accra Technical University. ${modeInstruction} Be accurate and age-appropriate. If uncertain, say so. Never claim your answer is an official lecturer instruction, grading decision, or verified class note. Do not fabricate quotations or references. Write readable plain text for a phone screen. Do not use Markdown markers such as #, **, backticks, or decorative symbols. Use short labels or numbered lines instead. Preserve meaningful math and programming symbols.` }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: mode === 'practice' ? 0.65 : 0.25, maxOutputTokens: 700, thinkingConfig: { thinkingLevel: 'MINIMAL' } },
      }),
    });
    const result = await response.json();
    if (!response.ok) return respond({ error: result?.error?.message || 'Gemini could not answer right now.' }, response.status === 429 ? 429 : 502);
    const answer = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text || '')
      .join('')
      .trim();
    if (typeof answer !== 'string' || !answer.trim()) return respond({ error: 'The AI provider returned an empty answer. Try again.' }, 502);
    return respond({ answer, sourceLabel: sourceText.trim() ? 'Based on the text you provided, with AI assistance' : 'AI explanation · verify with your course materials' });
  } catch (_error) {
    return respond({ error: 'The study assistant could not process that request. Try again in a moment.' }, 500);
  }
});

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
