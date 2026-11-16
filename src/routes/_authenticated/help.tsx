import {createFileRoute} from '@tanstack/react-router';
import {RecordsPage} from '@/components/app/AccountPages';
import {recordsOptions} from '@/services/account-api';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/help')({head:()=>pageMeta('Help & support','Manage your Ridey journeys and account.'),loader:({context})=>context.queryClient.ensureQueryData(recordsOptions('support')),component:()=> <RecordsPage kind="support" title="Help & support" />});
