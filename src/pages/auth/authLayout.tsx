import type { ReactNode } from 'react'
import logoMark from '../../assets/erplogo-mark.png'

type AuthLayoutProps = {
  children: ReactNode
  /** replaces the logo on the left half, e.g. the registration walkthrough. Without it the logo shows */
  aside?: ReactNode
}

export function AuthLayout({ children, aside }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-content-background p-4 sm:p-6">
      <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_12px_36px_rgba(15,23,42,0.12)] sm:min-h-[28rem] sm:flex-row">
        {aside ? (
          // relative + overflow-hidden: a decorative background (watermark) inside stays clipped to this half
          <div className="relative overflow-hidden bg-brand-subtle p-6 sm:w-1/2 sm:p-10">{aside}</div>
        ) : (
          <div className="flex min-h-44 flex-col items-center justify-center gap-4 bg-brand-subtle p-8 sm:min-h-0 sm:w-1/2 sm:p-10">
            <img src={logoMark} alt="" className="h-24 w-24 object-contain sm:h-36 sm:w-36" />
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-900">
                Finance <span className="text-brand-dark">ERP</span>
              </div>
              <div className="mt-1 text-xs tracking-[0.2em] text-gray-500 uppercase">Lending · Finance · Control</div>
            </div>
          </div>
        )}
        <div className="flex w-full items-center p-6 sm:w-1/2 sm:p-10 lg:p-14">
          <div className="mx-auto w-full max-w-md">{children}</div>
        </div>
      </div>
    </div>
  )
}
