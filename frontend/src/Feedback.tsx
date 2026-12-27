import { Link } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { EASE, isTimeToAsk, putOff, QUESTIONS, tidy, wasPutOff, type Answers, type Feedback, type Form } from './lib/feedback.ts'
import { t } from './lib/i18n.ts'
import { useFeedback, useProfile, useSendFeedback } from './lib/queries.ts'
import { Failed, Loader } from './Status.tsx'

export function FeedbackPage({ userId }: { userId: string }) {
  const profile = useProfile(userId)
  const form = profile.data?.isTeacher ? 'teacher' : 'student'
  const sent = useFeedback(userId, form, profile.isSuccess)

  if (profile.isError || sent.isError) return <main><Failed retry={() => (profile.isError ? profile : sent).refetch()}>{t('We couldn’t load the questions.')}</Failed></main>
  if (profile.isPending || sent.isPending) return <main><Loader /></main>
  return <FeedbackForm userId={userId} form={form} sent={sent.data} />
}

const SCALE = [1, 2, 3, 4, 5]

/** `sent` is what they answered before, to look over and change. */
function FeedbackForm({ userId, form, sent }: { userId: string; form: Form; sent: Feedback | null }) {
  const send = useSendFeedback(userId, form)
  const [ease, setEase] = useState(sent?.ease ?? 0)
  const [answers, setAnswers] = useState<Answers>(sent?.answers ?? {})
  const [mayContact, setMayContact] = useState(sent?.mayContact ?? false)

  const answer = (id: string, value: string | string[]) => setAnswers((before) => ({ ...before, [id]: value }))
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    send.mutate({ ease, answers: tidy(answers), mayContact }, { onSuccess: () => window.scrollTo(0, 0) })
  }

  if (send.isSuccess) {
    return (
      <main className="stack feedback-form">
        <section className="today done" role="status">
          <span className="badge"><Icon name="check" size={28} /></span>
          <div>
            <h1>{t('Thank you!')}</h1>
            <p>{t('We read every answer. You can change yours at any time from your profile.')}</p>
          </div>
        </section>
        <div><Link to="/" className="button primary"><Icon name="home" />{t('Go to Home')}</Link></div>
      </main>
    )
  }
  return (
    <main className="stack feedback-form">
      <div>
        <h1>{t('What do you think of Staywords?')}</h1>
        <p>{t('It takes about 2 minutes. Only the first question needs an answer.')} {t(form === 'student' ? 'Your teacher can’t see what you write.' : 'Your students can’t see what you write.')}</p>
      </div>
      <form className="stack" onSubmit={submit}>
        <fieldset className="roles scale">
          <legend>{t(EASE[form])}</legend>
          {SCALE.map((n) => (
            <label key={n}>
              <input type="radio" name="ease" required checked={ease === n} onChange={() => setEase(n)} />
              <span>{n}</span>
            </label>
          ))}
          <small>{t('1 is very hard')}</small><small>{t('5 is very easy')}</small>
        </fieldset>
        {QUESTIONS[form].map((question) => {
          const given = answers[question.id] ?? ''
          if (question.kind === 'text') {
            return (
              <label key={question.id}>
                {t(question.text)}
                <textarea rows={3} maxLength={1000} value={given} onChange={(e) => answer(question.id, e.target.value)} />
              </label>
            )
          }
          const many = question.kind === 'many'
          const picked = [given].flat()
          return (
            <fieldset key={question.id} className="roles picks">
              <legend>{t(question.text)}{many && <small>{t('Choose as many as you like')}</small>}</legend>
              {question.options.map(({ id, text }) => (
                <label key={id}>
                  <input
                    type={many ? 'checkbox' : 'radio'} name={question.id} checked={picked.includes(id)}
                    onChange={(e) => answer(question.id, !many ? id : e.target.checked ? [...picked.filter(Boolean), id] : picked.filter((p) => p !== id))}
                  />
                  <span>{t(text)}</span>
                  <Icon name="check" />
                </label>
              ))}
            </fieldset>
          )
        })}
        <fieldset className="roles picks">
          <legend>{t('May we email you?')}</legend>
          <label>
            <input type="checkbox" checked={mayContact} onChange={(e) => setMayContact(e.target.checked)} />
            <span>{t('Yes, if you have a question about my answers')}</span>
            <Icon name="check" />
          </label>
        </fieldset>
        {send.isError && <p className="error" role="alert">{t('We couldn’t send your answers. Try again.')}</p>}
        <div className="buttons">
          <button type="submit" className="primary" disabled={send.isPending}><Icon name="check" />{t('Send')}</button>
        </div>
      </form>
    </main>
  )
}

/** On Home, until they answer or say not now. `used` is whether they've done anything worth asking about. */
export function FeedbackInvite({ userId, used }: { userId: string; used: boolean }) {
  const profile = useProfile(userId).data
  const [hidden, setHidden] = useState(() => wasPutOff(userId))
  const form = profile?.isTeacher ? 'teacher' : 'student'
  const ask = !hidden && !!profile && isTimeToAsk(form, profile.since, used)
  const sent = useFeedback(userId, form, ask)
  if (!ask || sent.data !== null) return null
  return (
    <section className="panel" aria-labelledby="feedback-title">
      <div>
        <h2 id="feedback-title">{t('What do you think of Staywords?')}</h2>
        <p>{t('Your answers decide what we improve next. It takes about 2 minutes.')}</p>
      </div>
      <div className="buttons">
        <Link to="/feedback" className="button primary"><Icon name="pencil" />{t('Give your opinion')}</Link>
        <button type="button" onClick={() => { putOff(userId); setHidden(true) }}>{t('Not now')}</button>
      </div>
    </section>
  )
}
