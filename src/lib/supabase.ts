import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
declare const process: { env: Record<string, string | undefined> };
const url=process.env.EXPO_PUBLIC_SUPASEBASE_URL; const publishableKey=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const isSupabaseConfigured=Boolean(url&&publishableKey);
export const supabase=isSupabaseConfigured?createClient(url!,publishableKey!,{auth:{storage:AsyncStorage,autoRefreshToken:true,persistSession:true,detectSessionInUrl:false}}):null;