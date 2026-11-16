import { useQueryClient } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { getStoredUser } from "@/lib/local-auth";
import {
  fetchProfile as fetchProfileFn,
  updateProfile as updateProfileFn,
  fetchRecords as fetchRecordsFn,
  saveRecord as saveRecordFn,
  deleteRecord as deleteRecordFn,
} from "@/services/api";

export async function fetchProfile() {
  const user = getStoredUser();
  if (!user) throw new Error("Please log in.");
  return fetchProfileFn({ data: { user_id: user.id } });
}

export const profileOptions = queryOptions({
  queryKey: ["profile"],
  queryFn: fetchProfile,
});

export async function updateLocalProfile(display_name: string, phone: string, quiet_mode: boolean) {
  const user = getStoredUser();
  if (!user) throw new Error("Please log in.");
  await updateProfileFn({ data: { user_id: user.id, display_name, phone, quiet_mode } });
}

export async function fetchRecords(kind: string) {
  const user = getStoredUser();
  if (!user) throw new Error("Please log in.");
  return fetchRecordsFn({ data: { user_id: user.id, kind } });
}

export const recordsOptions = (kind: string) =>
  queryOptions({
    queryKey: ["records", kind],
    queryFn: () => fetchRecords(kind),
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function saveRecord(kind: string, details: any) {
  const user = getStoredUser();
  if (!user) throw new Error("Please log in.");
  return saveRecordFn({ data: { user_id: user.id, kind, details } });
}
export async function deleteRecord(id: string) {
  const user = getStoredUser();
  if (!user) throw new Error("Please log in.");
  await deleteRecordFn({ data: { user_id: user.id, id } });
}
