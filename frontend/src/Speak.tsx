import { Icon } from './Icon.tsx'
import { t } from './lib/i18n.ts'

export function Speak({ text }: { text: string }) {
  if (!('speechSynthesis' in window)) return null
  const say = () => {
    const speech = new SpeechSynthesisUtterance(text.replaceAll(' / ', ', '))
    speech.lang = 'en-US'
    const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('en'))
    if (voice) speech.voice = voice
    speechSynthesis.cancel()
    speechSynthesis.speak(speech)
  }
  return (
    <button type="button" className="icon" onClick={say} aria-label={t('Hear “{text}”', { text })} title={t('Hear it')}>
      <Icon name="sound" size={22} />
    </button>
  )
}
