import { supabase } from './supabase';

export type AssistantFile = { name: string; mimeType: string; base64: string };

export function decodeAssistantFile(file: AssistantFile) {
  const binary = atob(file.base64);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

export async function storeAssistantFile(file: AssistantFile, cohortId: string, userId: string, bucket: 'course-notes' | 'hub-attachments') {
  if (!supabase) throw new Error('Sign in to share files.');
  const bytes = decodeAssistantFile(file);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = cohortId + '/' + userId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-' + safeName;
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType: file.mimeType, upsert: false });
  if (error) throw error;
  return { path, size: bytes.byteLength };
}
