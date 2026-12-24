// Deploy with: npx supabase functions deploy document-reader
// @ts-nocheck
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { unzipSync, strFromU8 } from 'npm:fflate@0.8.2';
import { getDocumentProxy, extractText } from 'npm:unpdf@1.6.2';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
const decodeXml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const xmlText = s => decodeXml(s.replace(/<\/(?:w:p|a:p)>/g, '\n').replace(/<[^>]+>/g, '')).trim();
function wordRuns(xml) {
  const runs = [];
  const paragraphs = [...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)];
  const defaults = { font: 'Arial', size: 12, bold: false, italic: false, underline: false, heading: 0 };
  paragraphs.forEach((paragraph, index) => {
    if (index) runs.push({ text: '\n', format: defaults });
    const heading = Number(paragraph[0].match(/w:pStyle[^>]*w:val="Heading([1-3])"/i)?.[1] || 0);
    for (const run of paragraph[0].matchAll(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g)) {
      const body = run[0], font = body.match(/w:rFonts[^>]*w:ascii="([^"]+)"/)?.[1];
      const size = Number(body.match(/w:sz\s+w:val="(\d+)"/)?.[1] || 24) / 2;
      const format = { ...defaults, font: font === 'Georgia' || font === 'Courier New' ? font : 'Arial', size, heading,
        bold: /<w:b\s*\/>|<w:b\s+w:val="(?:1|true)"/.test(body),
        italic: /<w:i\s*\/>|<w:i\s+w:val="(?:1|true)"/.test(body),
        underline: /<w:u\s+w:val="(?!none)[^"]+"/.test(body) };
      const text = [...body.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => decodeXml(m[1])).join('');
      if (text) runs.push({ text, format });
    }
  });
  return runs;
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
  try {
    const auth = request.headers.get('Authorization');
    const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_ANON_KEY');
    if (!auth?.startsWith('Bearer ') || !url || !key) return reply({ error: 'Sign in first.' }, 401);
    const client = createClient(url, key, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user }, error: authError } = await client.auth.getUser(auth.slice(7));
    if (authError || !user) return reply({ error: 'Sign in again.' }, 401);
    const { bucket, path, cohortId } = await request.json();
    if (!['course-notes', 'hub-attachments'].includes(bucket) || typeof path !== 'string' ||
      typeof cohortId !== 'string' || !path.startsWith(cohortId + '/')) return reply({ error: 'Invalid file.' }, 400);
    const { data: member } = await client.from('cohort_members').select('user_id').eq('cohort_id', cohortId).eq('user_id', user.id).maybeSingle();
    if (!member) return reply({ error: 'Access denied.' }, 403);
    const { data: file, error } = await client.storage.from(bucket).download(path);
    if (error || !file) return reply({ error: 'File unavailable.' }, 404);
    if (file.size > 20 * 1024 * 1024) return reply({ error: 'Reader supports files up to 20 MB.' }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = file.type.split(';')[0];
    const ext = path.split('.').pop()?.toLowerCase();
    if (mime === 'application/pdf' || ext === 'pdf') {
      // Cohort generated PDFs include the original formatting as a PDF comment.
      const tail = new TextDecoder().decode(bytes.slice(-1000000));
      const metadata = tail.match(/%COHORT_FORMAT:([A-Za-z0-9+/=]+)/);
      if (metadata) {
        try {
          const runs = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(metadata[1]), c => c.charCodeAt(0))));
          if (Array.isArray(runs) && runs.every(r => typeof r.text === 'string' && r.format)) return reply({ runs, pages: [runs.map(r => r.text).join('')] });
        } catch { /* Continue with PDF text extraction. */ }
      }
      const pdf = await getDocumentProxy(bytes);
      try {
        if (pdf.numPages > 150) return reply({ error: 'Reader supports PDFs up to 150 pages.' }, 400);
        const { text } = await extractText(pdf);
        return reply({ pages: (Array.isArray(text) ? text : [text]).map(t => t.slice(0, 100000)) });
      } finally { await pdf.loadingTask.destroy(); }
    }
    if (ext === 'docx' || ext === 'pptx' || mime.includes('openxmlformats')) {
      const files = unzipSync(bytes, { filter: f => f.originalSize <= 4000000 && (f.name === 'cohort-format.json' || f.name === 'word/document.xml' || /^ppt\/slides\/slide\d+\.xml$/.test(f.name)) });
      if (files['cohort-format.json']) {
        try {
          const runs = JSON.parse(strFromU8(files['cohort-format.json']));
          if (Array.isArray(runs) && runs.every(r => typeof r.text === 'string' && r.format)) return reply({ runs, pages: [runs.map(r => r.text).join('')] });
        } catch { /* Continue with document text extraction. */ }
      }
      if (files['word/document.xml']) {
        const runs = wordRuns(strFromU8(files['word/document.xml']));
        if (runs.length) return reply({ runs, pages: [runs.map(r => r.text).join('')] });
      }
      const names = Object.keys(files).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (!names.length) return reply({ error: 'No readable text found in this document.' }, 400);
      return reply({ pages: names.slice(0, 150).map(n => xmlText(strFromU8(files[n])).slice(0, 100000)) });
    }
    if (mime === 'text/plain' || ext === 'txt') return reply({ pages: [new TextDecoder().decode(bytes).slice(0, 100000)] });
    return reply({ error: 'This format is not supported in the reader. Convert legacy Word or PowerPoint files to DOCX or PDF.' }, 415);
  } catch {
    return reply({ error: 'Could not read this file. It may be encrypted, scanned or damaged.' }, 422);
  }
});
