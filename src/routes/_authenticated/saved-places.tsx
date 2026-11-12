import {createFileRoute} from '@tanstack/react-router';
import {RecordsPage,recordsOptions} from '@/components/app/AccountPages';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/saved-places')({head:()=>pageMeta('Saved places','Manage your Ridey journeys and account.'),loader:({context})=>context.queryClient.ensureQueryData(recordsOptions('place')),component:()=> <RecordsPage kind="place" title="Saved places" />});
