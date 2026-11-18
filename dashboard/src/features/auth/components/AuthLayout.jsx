import { Link } from 'react-router-dom'
import { ArrowLeft, KeyRound, LockKeyhole } from 'lucide-react'

const AuthLayout = ({ children }) => (
  <main className="min-h-screen bg-neutral-50 lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
    <aside className="relative hidden min-h-screen overflow-hidden bg-neutral-950 px-10 py-9 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
      <div className="absolute -right-36 -top-32 size-112 rounded-full border border-white/10" aria-hidden="true" />
      <div className="absolute -right-20 -top-16 size-80 rounded-full border border-white/10" aria-hidden="true" />
      <div className="absolute -bottom-48 -left-32 size-120 rounded-full border border-white/10" aria-hidden="true" />

      <Link to="/login" className="relative inline-flex w-fit items-center gap-2.5" aria-label="Keynest Admin home">
        <img src="/keynest white.png" alt="" className="size-11 object-contain" />
        <span>
          <span className="block text-lg font-space font-semibold tracking-tight">Keynest</span>
          <span className="block text-[12px] font-jakarta font-semibold text-neutral-400">Admin console</span>
        </span>
      </Link>

      <div className="relative my-16 max-w-xl font-space">
        <p className="text-sm font-medium text-neutral-300">Administrator access</p>
        <h1 className="mt-5 text-4xl font-bold leading-tight tracking-[-0.04em] xl:text-5xl">
          Manage your platform with confidence.
        </h1>
        <p className="mt-5 max-w-md text-base leading-7 text-neutral-300">
          Sign in to review accounts, manage users, and keep your admin tools up to date.
        </p>
        <ul className="mt-9 space-y-4">
          {[
            'View and manage all registered users',
            'Delete accounts and audit platform activity',
            'Protected session available to admins only',
          ].map((point) => (
            <li key={point} className="flex items-start gap-3 text-sm leading-6 text-neutral-200">
              <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border border-white/30">
                <span className="size-1.5 rounded-full bg-white" />
              </span>
              {point}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative flex items-center gap-2 border-t border-white/15 pt-5 text-xs leading-5 text-neutral-400">
        <LockKeyhole size={14} aria-hidden="true" />
        Your session is protected and only available to admin accounts.
      </div>
    </aside>

    <section className="flex min-h-screen flex-col px-5 py-5 sm:px-8 sm:py-8">
      <header className="flex items-center justify-between lg:justify-end">
        <Link to="/login" className=" font-space inline-flex items-center gap-1 text-sm font-semibold text-neutral-950 lg:hidden">
          <span className="flex size-10 items-center justify-center rounded-xl">
            <img src="/keynest.png" alt="" className="size-13 object-contain" />
          </span>
          <span className='font-bold'>Keynest<br />Admin</span> 
        </Link>
      
      </header>

      <div className="flex flex-1 items-center justify-center py-10 sm:py-14">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </section>
  </main>
)

export default AuthLayout
