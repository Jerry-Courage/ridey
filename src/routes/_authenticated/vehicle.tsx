import {createFileRoute} from '@tanstack/react-router';
import {RecordsPage} from '@/components/app/AccountPages';
import {recordsOptions} from '@/services/account-api';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/vehicle')({head:()=>pageMeta('Your vehicle','Manage your Ridey journeys and account.'),loader:({context})=>context.queryClient.ensureQueryData(recordsOptions('vehicle')),component:()=> <RecordsPage kind="vehicle" title="Your vehicle" />});
