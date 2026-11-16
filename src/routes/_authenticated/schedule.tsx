import {createFileRoute} from '@tanstack/react-router';
import {RecordsPage} from '@/components/app/AccountPages';
import {recordsOptions} from '@/services/account-api';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/schedule')({head:()=>pageMeta('Schedule a ride','Manage your Ridey journeys and account.'),loader:({context})=>context.queryClient.ensureQueryData(recordsOptions('schedule')),component:()=> <RecordsPage kind="schedule" title="Schedule a ride" />});
