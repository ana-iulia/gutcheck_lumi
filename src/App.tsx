import { t } from './lib/i18n'

export default function App() {
  return (
    <main className="min-h-dvh bg-sand text-aubergine flex items-center justify-center p-6">
      <section className="max-w-md w-full bg-white rounded-card shadow-soft p-8 text-center">
        <h1 className="text-3xl font-semibold">{t('appName')}</h1>
        <p className="mt-3 text-aubergine-soft">{t('tagline')}</p>
        <button
          type="button"
          className="mt-8 w-full min-h-12 rounded-control bg-marigold hover:bg-marigold-deep text-white font-medium px-6 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aubergine transition-colors"
        >
          {t('logToday')}
        </button>
        <p className="mt-6 text-sm text-aubergine-soft">{t('scaffoldNote')}</p>
      </section>
    </main>
  )
}
