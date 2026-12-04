import { createClient } from "@supabase/supabase-js";

// Both values are PUBLIC by design (project URL + publishable key); they are safe to commit. Row level security
// protects the data. They are baked in so hosts like Lovable need no env vars; VITE_* variables override them.
const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || "https://pewruqgbiblmaedbkkuf.supabase.co";
const KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || "sb_publishable_tZyh34m11e5rkHWoeNSFJw_LmBxwIyi";

export const supabase = createClient(URL, KEY);
export const FUNCTIONS_URL = `${URL}/functions/v1`;
