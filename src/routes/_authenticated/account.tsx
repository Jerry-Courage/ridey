import {createFileRoute} from '@tanstack/react-router';
import {AccountPage} from '@/components/app/AccountPages';
import {profileOptions} from '@/services/account-api';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/account')({head:()=>pageMeta('Your account','Manage your Ridey profile and preferences.'),loader:({context})=>context.queryClient.ensureQueryData(profileOptions),component:AccountPage});
