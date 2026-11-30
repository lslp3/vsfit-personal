import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const KEY_ = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const hasSupabase = /^https?:\/\/.+/.test(URL_) && KEY_.length > 20;

// O client foi criado sem `flowType`, portanto usa o padrão do auth-js: implicit.
// Deixar isso explícito evita aceitar um callback PKCE que este client não iniciou.
export const AUTH_FLOW_TYPE: 'implicit' | 'pkce' = 'implicit';

export const supabase: SupabaseClient | null = hasSupabase
  ? createClient(URL_, KEY_, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: AUTH_FLOW_TYPE,
      },
    })
  : null;

export const DATA_MODE: 'supabase' | 'demo' = hasSupabase ? 'supabase' : 'demo';