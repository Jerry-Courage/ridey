import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
export async function fetchProfile(){const {data,error}=await supabase.from('profiles').select('*').single();if(error)throw error;return data;}
export async function updateProfile(display_name:string,phone:string,quiet_mode:boolean){const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error('Please log in.');const {error}=await supabase.from('profiles').update({display_name,phone,quiet_mode}).eq('id',user.id);if(error)throw error;}
export async function fetchRecords(kind:string){const {data,error}=await supabase.from('account_records').select('*').eq('kind',kind).order('created_at',{ascending:false});if(error)throw error;return data;}
export async function saveRecord(kind:string,details:Json){const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error('Please log in.');const {error}=await supabase.from('account_records').insert({user_id:user.id,kind,details});if(error)throw error;}
export async function deleteRecord(id:string){const {error}=await supabase.from('account_records').delete().eq('id',id);if(error)throw error;}
