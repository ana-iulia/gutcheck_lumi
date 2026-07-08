import type { ReactNode } from 'react'

// GutCheck is a mobile app delivered through the browser. Every screen
// renders inside this frame, never outside it. On phones the frame is
// the whole viewport. On larger screens it becomes a centred phone-width
// column on the deep sand backdrop, so the app reads as a mobile app
// wherever it is shown. No desktop layouts exist.
export default function MobileFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-sand-deep flex justify-center sm:items-center sm:p-6">
      <div className="app-frame flex w-full min-h-dvh flex-col overflow-y-auto bg-sand text-aubergine sm:h-[calc(100dvh-3rem)] sm:min-h-0 sm:max-h-[880px] sm:max-w-[430px] sm:rounded-card sm:shadow-soft">
        {children}
      </div>
    </div>
  )
}
