import { createFileRoute } from '@tanstack/react-router';
import { OnboardingPage } from '@/components/app/AuthPages';
import { pageMeta } from '@/lib/page-meta';
export const Route = createFileRoute('/driver-onboarding')({head:()=>pageMeta('Welcome, drivers','Join Ridey and get moving with your rider or driver account.'),component:()=> <OnboardingPage driver />});
