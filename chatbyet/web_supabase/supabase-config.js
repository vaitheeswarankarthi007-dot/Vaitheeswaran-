window.CHATBYET_SUPABASE_CONFIG = {
  url: 'YOUR_SUPABASE_PROJECT_URL',
  anonKey: 'YOUR_SUPABASE_ANON_KEY',
};

window.createChatbyetSupabaseClient = function () {
  const cfg = window.CHATBYET_SUPABASE_CONFIG;
  if (!window.supabase || !cfg.url.startsWith('https://')) {
    return null;
  }
  return window.supabase.createClient(cfg.url, cfg.anonKey);
};
