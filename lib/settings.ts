import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_PLATFORM_SETTINGS, type PlatformSettings } from "@/lib/types";

/** The admin's project limits. Falls back to safe defaults until the settings row exists. */
export async function loadPlatformSettings(client: unknown): Promise<PlatformSettings> {
  try {
    const { data } = await (client as SupabaseClient)
      .from("platform_settings")
      .select("min_runtime_minutes, max_runtime_minutes, min_funding_minutes, max_funding_minutes, max_investor_share_pct")
      .eq("id", 1)
      .maybeSingle();
    if (!data) return DEFAULT_PLATFORM_SETTINGS;
    const row = data as Record<string, unknown>;
    return {
      min_runtime_minutes: Number(row.min_runtime_minutes ?? DEFAULT_PLATFORM_SETTINGS.min_runtime_minutes),
      max_runtime_minutes: Number(row.max_runtime_minutes ?? DEFAULT_PLATFORM_SETTINGS.max_runtime_minutes),
      min_funding_minutes: Number(row.min_funding_minutes ?? DEFAULT_PLATFORM_SETTINGS.min_funding_minutes),
      max_funding_minutes: Number(row.max_funding_minutes ?? DEFAULT_PLATFORM_SETTINGS.max_funding_minutes),
      max_investor_share_pct: Number(row.max_investor_share_pct ?? DEFAULT_PLATFORM_SETTINGS.max_investor_share_pct),
    };
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}
