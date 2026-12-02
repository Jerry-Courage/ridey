import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";

export type AccountRecordKind = Tables<"account_records">["kind"];
export type AccountRecord = Tables<"account_records">;
export type AccountUser = {
  id: string;
  email: string;
  display_name: string;
  is_driver: boolean;
};

export async function getCurrentAccountUser(): Promise<AccountUser | null> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const user = sessionData.session?.user;
  if (!user) return null;

  const [profileResult, roleResult] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (roleResult.error) throw roleResult.error;

  return {
    id: user.id,
    email: user.email ?? "",
    display_name: profileResult.data?.display_name ?? String(user.user_metadata["display_name"] ?? ""),
    is_driver: roleResult.data.some(({ role }) => role === "driver"),
  };
}

export async function updateLocalProfile(display_name: string, phone: string, quiet_mode: boolean) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("Please log in.");
  const result = await supabase
    .from("profiles")
    .update({ display_name, phone, quiet_mode })
    .eq("id", data.user.id);
  if (result.error) throw result.error;
}

export const profileOptions = queryOptions({
  queryKey: ["profile"],
  queryFn: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error("Please log in.");
    const result = await supabase.from("profiles").select("*").eq("id", data.user.id).single();
    if (result.error) throw result.error;
    return result.data;
  },
});

export async function fetchRecords(kind: AccountRecordKind): Promise<AccountRecord[]> {
  const { data, error } = await supabase
    .from("account_records")
    .select("*")
    .eq("kind", kind)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export const recordsOptions = (kind: AccountRecordKind) =>
  queryOptions({
    queryKey: ["records", kind],
    queryFn: () => fetchRecords(kind),
  });

export async function saveRecord(kind: AccountRecordKind, details: AccountRecord["details"]) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("Please log in.");
  const record: TablesInsert<"account_records"> = {
    user_id: data.user.id,
    kind,
    details,
  };
  const result = await supabase.from("account_records").insert(record).select("*").single();
  if (result.error) throw result.error;
  return result.data;
}

export async function deleteRecord(id: string) {
  const { error } = await supabase.from("account_records").delete().eq("id", id);
  if (error) throw error;
}
