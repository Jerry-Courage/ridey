import {createFileRoute} from '@tanstack/react-router';
import {WalletPage} from '@/components/app/AccountPages';
import {pageMeta} from '@/lib/page-meta';
export const Route=createFileRoute('/_authenticated/wallet')({head:()=>pageMeta('Wallet','View Ridey credits and payment availability.'),component:WalletPage});
