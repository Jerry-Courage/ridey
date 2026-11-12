import { createFileRoute } from '@tanstack/react-router';
import { AuthPage } from '@/components/app/AuthPages';
import { pageMeta } from '@/lib/page-meta';
export const Route = createFileRoute('/driver-login')({head:()=>pageMeta('Driver log in','Join Ridey and get moving with your rider or driver account.'),component:()=> <AuthPage driver />});
