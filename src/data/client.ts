import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const KEY_ = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const hasSupabase = /^https?:\/\/.+/.test(URL_) && KEY_.length > 20;

export const supabase: SupabaseClient | null = hasSupabase
  ? createClient(URL_, KEY_, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export const DATA_MODE: 'supabase' | 'demo' = hasSupabase ? 'supabase' : 'demo';