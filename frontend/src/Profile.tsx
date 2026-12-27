import { Link } from '@tanstack/react-router'
import { useState, type SubmitEvent } from 'react'
import { Icon } from './Icon.tsx'
import { currentLanguage, LANGUAGES, t, tx, type Language } from './lib/i18n.ts'
import { monthOf } from './lib/dates.ts'
import { usePracticeSummary } from './lib/practice.ts'
import { useGroups, useMyWords, useProfile, useRename, useRewards, useSetLanguage, useSetLevel, useSetTeacher } from './lib/queries.ts'
import { supabase } from './lib/supabase.ts'
import { LEVELS } from './lib/words.ts'
import { RankBar } from './Rewards.tsx'
import { RoleChoice } from './RoleChoice.tsx'
import { Dots, Failed, Loader } from './Status.tsx'

export function Profile({ userId }: { userId: string }) {
  const profile = useProfile(userId)

  if (profile.isPending) return <main><Loader /></main>
  if (profile.isError) return <main><Failed retry={() => profile.refetch()}>{t('We couldn’t load your profile.')}</Failed></main>

  const { name, isTeacher, email, since } = profile.data
  return (
    <main className="stack profile">
      <header className="who">
        <span className="avatar" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
        <div>
          <h1>{name}</h1>
          <p>{t(isTeacher ? 'Teaching here since {month}' : 'Learning here since {month}', { month: monthOf(since) })}</p>
        </div>
      </header>
      <Numbers userId={userId} />
      <Rank userId={userId} />
      <MyGroups userId={userId} />
      <LanguageChoice userId={userId} />
      <Rename userId={userId} name={name} />
      <Level userId={userId} isTeacher={isTeacher} />
      <Role userId={userId} isTeacher={isTeacher} />
      <section className="panel" aria-labelledby="opinion-title">
        <h2 id="opinion-title">{t('Your opinion')}</h2>
        <p>{t('Tell us what helps you and what gets in the way.')}</p>
        <div><Link to="/feedback" className="button"><Icon name="pencil" />{t('Give your opinion')}</Link></div>
      </section>
      <section className="panel" aria-labelledby="account-title">
        <h2 id="account-title">{t('Account')}</h2>
        <p>{tx('You sign in as {email}. Nobody else in the app can see this address.', { email: <strong>{email}</strong> })}</p>
        <div>
          {/* 'local' keeps their other devices signed in */}
          <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })}><Icon name="exit" />{t('Sign out')}</button>
        </div>
        <div className="note">
          <h3><Icon name="bin" />{t('Deleting your account')}</h3>
          <p>{tx('You can’t do this here yet. Until then, {ask}, and we’ll delete your account, answers and scores.', { ask: <Link to="/privacy" hash="contact">{t('ask us')}</Link> })}</p>
        </div>
        <p><small><Link to="/guide">{t('Guide for teachers')}</Link> · <Link to="/privacy">{t('Privacy notice')}</Link> · <Link to="/credits">{t('Credits and licences')}</Link></small></p>
      </section>
    </main>
  )
}

function Numbers({ userId }: { userId: string }) {
  const words = useMyWords(userId)
  if (words.isPending) return <Dots label={t('Loading your words')} />
  if (words.isError) return <Failed retry={() => words.refetch()}>{t('We couldn’t load your words.')}</Failed>
  const known = words.data.filter((w) => w.known).length
  return (
    <section aria-label={t('Your words')} className="numbers">
      <Link to="/my-words" search={{ show: 'known' }}><Icon name="check" size={24} /><strong>{known}</strong>{t('known')}</Link>
      <Link to="/my-words" search={{ show: 'learning' }}><Icon name="repeat" size={24} /><strong>{words.data.filter((w) => w.started && !w.known).length}</strong>{t('learning')}</Link>
    </section>
  )
}

function Rank({ userId }: { userId: string }) {
  const { rewards } = useRewards(userId)
  if (!rewards) return null
  return (
    <section className="panel" aria-label={t('Your rank')}>
      <RankBar rewards={rewards} />
      <div><Link to="/stamps" className="button"><Icon name="stamp" />{t('Your stamps')}</Link></div>
    </section>
  )
}

function MyGroups({ userId }: { userId: string }) {
  const groups = useGroups(userId)
  if (!groups.data?.length) return null
  return (
    <section className="panel" aria-labelledby="my-groups-title">
      <h2 id="my-groups-title">{t('Groups')}</h2>
      <ul className="rows">
        {groups.data.map((group) => (
          <li key={group.id}>
            <Link to="/groups/$groupId" params={{ groupId: group.id }}>
              <Icon name={group.teaching ? 'teach' : 'people'} />
              <span>{group.name}</span>
              <small>{group.teaching ? t('You teach') : t('You learn')}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Level({ userId, isTeacher }: { userId: string; isTeacher: boolean }) {
  const summary = usePracticeSummary(userId)
  const save = useSetLevel(userId)
  // Someone who teaches only needs one if they started learning too.
  if (!summary.data || (isTeacher && !summary.data.level)) return null
  return (
    <section className="panel" aria-labelledby="level-title">
      <h2 id="level-title">{t('Your level')}</h2>
      <label>
        {t('Level')}
        <select value={(save.isPending ? save.variables : summary.data.level) ?? ''} onChange={(e) => save.mutate(Number(e.target.value))}>
          {!summary.data.level && <option value="" disabled>{t('Not set')}</option>}
          {LEVELS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select>
        <small>{t('Decides which new words and games you get. Only you see it.')}</small>
      </label>
      {save.isError && <p className="error" role="alert">{t('We couldn’t save that. Try again.')}</p>}
      <div className="buttons">
        <Link to="/placement" className="button"><Icon name="target" />{t('Find my level')}</Link>
        <span role="status">{save.isSuccess && t('Saved')}</span>
      </div>
    </section>
  )
}

function LanguageChoice({ userId }: { userId: string }) {
  const save = useSetLanguage(userId)
  return (
    <section className="panel" aria-labelledby="language-title">
      {/* Also in the other language, for someone who can't read this one. */}
      <h2 id="language-title">{currentLanguage() === 'bg' ? 'Език (Language)' : 'Language (Език)'}</h2>
      <label>
        {t('Language')}
        <select value={save.isPending ? save.variables : currentLanguage()} onChange={(e) => save.mutate(e.target.value as Language)}>
          {LANGUAGES.map(({ id, name }) => <option key={id} value={id} lang={id}>{name}</option>)}
        </select>
        <small>{t('For the app’s buttons and texts. The words you learn stay in English.')}</small>
      </label>
      {save.isError && <p className="error" role="alert">{t('We couldn’t save that. Try again.')}</p>}
    </section>
  )
}

function Role({ userId, isTeacher }: { userId: string; isTeacher: boolean }) {
  const save = useSetTeacher(userId)
  return (
    <section className="panel" aria-label={t('Student or teacher')}>
      <RoleChoice legend={t('Student or teacher')} isTeacher={save.isPending ? save.variables : isTeacher} onChange={(next) => save.mutate(next)} />
      <p><small>{t('Teachers can create groups. Changing this keeps the groups you’re already in.')}</small></p>
      {save.isError && <p className="error" role="alert">{t('We couldn’t save that. Try again.')}</p>}
      <span role="status" hidden={!save.isSuccess}>{save.isSuccess && t('Saved')}</span>
    </section>
  )
}

function Rename({ userId, name }: { userId: string; name: string }) {
  const rename = useRename(userId)
  const [text, setText] = useState(name)

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    rename.mutate(text.trim(), { onSuccess: () => setText(text.trim()) })
  }
  return (
    <form className="panel" onSubmit={submit}>
      <h2>{t('Your name')}</h2>
      <label>
        {t('Name')}
        <input value={text} onChange={(e) => { setText(e.target.value); rename.reset() }} autoComplete="name" required maxLength={60} pattern=".*\S.*" title={t('Enter your name')} />
        <small>{t('Your teachers and students see this.')}</small>
      </label>
      {rename.isError && <p className="error" role="alert">{t('We couldn’t save your name. Try again.')}</p>}
      <div className="buttons">
        <button type="submit" className="primary" disabled={rename.isPending || text.trim() === name}><Icon name="check" />{t('Save name')}</button>
        <span role="status">{rename.isSuccess && t('Saved')}</span>
      </div>
    </form>
  )
}
