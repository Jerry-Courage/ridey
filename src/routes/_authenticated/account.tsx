import {createFileRoute} from '@tanstack/react-router';
import {AccountPage,profileOptions} from '@/components/app/AccountPages';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/account')({head:()=>pageMeta('Your account','Manage your Ridey profile and preferences.'),loader:({context})=>context.queryClient.ensureQueryData(profileOptions),component:AccountPage});
