import { createFileRoute } from '@tanstack/react-router';
import { OnboardingPage } from '@/components/app/AuthPages';
import { pageMeta } from '@/lib/page-meta';
export const Route = createFileRoute('/onboarding')({head:()=>pageMeta('Welcome','Join Ridey and get moving with your rider or driver account.'),component:()=> <OnboardingPage  />});
