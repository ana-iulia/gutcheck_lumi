import MobileFrame from './components/MobileFrame'
import { t } from './lib/i18n'

export default function App() {
  return (
    <MobileFrame>
      <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <h1 className="text-3xl font-semibold">{t('appName')}</h1>
        <p className="mt-3 text-aubergine-soft">{t('tagline')}</p>
        <button
          type="button"
          className="mt-8 w-full min-h-12 rounded-control bg-marigold hover:bg-marigold-deep text-white font-medium px-6 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aubergine transition-colors"
        >
          {t('logToday')}
        </button>
        <p className="mt-6 text-sm text-aubergine-soft">{t('scaffoldNote')}</p>
      </main>
    </MobileFrame>
  )
}
