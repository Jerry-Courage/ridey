import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { Moon, Sun, Car, Home, Clock, UserRound, ArrowUpRight, Wallet, LifeBuoy } from 'lucide-react';
import type { ReactNode, ButtonHTMLAttributes } from 'react';
import { useRide } from '@/context/ride-context';
import { useAccount } from '@/context/account-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
export function Brand(){return <Link to="/" className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground"><ArrowUpRight className="h-6 w-6" /></span><span className="font-display text-2xl font-bold">Ridey<span className="text-primary">.</span></span></Link>;}
export function AppShell({map,children}:{map:ReactNode;children:ReactNode}){
  const {mode,setMode,theme,toggleTheme}=useRide();const {user}=useAccount();const nav=useNavigate();const loc=useLocation();
  const items=mode==='driver'?[{to:'/driver',label:'Drive',icon:Car},{to:'/activity',label:'Activity',icon:Clock},{to:'/vehicle',label:'Vehicle',icon:Car},{to:'/account',label:'Account',icon:UserRound}] as const:[{to:'/',label:'Ride',icon:Home},{to:'/activity',label:'Activity',icon:Clock},{to:'/wallet',label:'Wallet',icon:Wallet},{to:'/account',label:'Account',icon:UserRound}] as const;
  return <div className="flex h-dvh flex-col bg-background text-foreground">
    <header className="relative z-30 flex h-[72px] shrink-0 items-center justify-between gap-3 border-b bg-card px-4 md:px-7"><Brand />
      <div className="hidden items-center gap-1 md:flex">{items.map(({to,label,icon:Icon})=><Button key={to} variant={loc.pathname===to?'secondary':'ghost'} asChild><Link to={to}><Icon />{label}</Link></Button>)}</div>
      <div className="flex items-center gap-2"><Button variant="ghost" size="icon" title="Help" aria-label="Help" asChild><Link to="/help"><LifeBuoy /></Link></Button><Button variant="ghost" size="icon" aria-label="Toggle theme" title="Toggle theme" onClick={toggleTheme}>{theme==='dark'?<Sun />:<Moon />}</Button>{user?<Button variant="outline" size="icon" aria-label="Account" asChild><Link to="/account"><UserRound /></Link></Button>:<Button variant="outline" asChild><Link to={mode==='driver'?'/driver-login':'/login'}>Log in</Link></Button>}</div>
    </header>
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <section className="order-2 z-10 flex min-h-0 flex-1 flex-col border-t bg-card md:order-1 md:w-[400px] md:flex-none md:border-r md:border-t-0 xl:w-[440px]">
        <div className="flex items-center justify-between border-b px-5 py-3"><div className="flex rounded-lg bg-muted p-1">{(['rider','driver'] as const).map(m=><Button key={m} size="sm" variant={mode===m?'secondary':'ghost'} onClick={()=>{setMode(m);void nav({to:m==='driver'?'/driver':'/'});}} className={cn('capitalize',mode===m&&'bg-card text-foreground shadow-sm')}>{m==='rider'?'Ride':'Drive'}</Button>)}</div><span className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-primary" />San Francisco</span></div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-5 animate-slide-up" key={loc.pathname}>{children}</div>
      </section>
      <div className="relative order-1 h-[32dvh] shrink-0 md:order-2 md:h-auto md:min-w-0 md:flex-1">{map}<span className="absolute left-4 top-4 rounded-md border bg-card/90 px-2.5 py-1.5 text-[10px] font-semibold text-muted-foreground">DEMO RIDES · LIVE MAP</span></div>
    </div>
    <nav className="grid shrink-0 grid-cols-4 border-t bg-card p-1 md:hidden">{items.map(({to,label,icon:Icon})=><Link key={to} to={to} className={cn('flex flex-col items-center gap-1 py-2 text-[10px] font-semibold',loc.pathname===to?'text-primary':'text-muted-foreground')}><Icon className="h-4 w-4" />{label}</Link>)}</nav>
  </div>;
}
export function Panel({className,children}:{className?:string;children:ReactNode}){return <div className={cn('rounded-lg border bg-background/40 p-4',className)}>{children}</div>;}
export function PrimaryButton({className,...props}:ButtonHTMLAttributes<HTMLButtonElement>){return <Button {...props} className={cn('tactile h-auto min-h-12 w-full whitespace-normal rounded-lg px-4 py-3 font-display font-semibold',className)} />;}
