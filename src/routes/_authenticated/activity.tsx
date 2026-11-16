import {createFileRoute} from '@tanstack/react-router';
import {RecordsPage} from '@/components/app/AccountPages';
import {recordsOptions} from '@/services/account-api';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/activity')({head:()=>pageMeta('Your activity','Manage your Ridey journeys and account.'),loader:({context})=>context.queryClient.ensureQueryData(recordsOptions('trip')),component:()=> <RecordsPage kind="trip" title="Your activity" />});
