// Pages anyone can read, also before signing up. They're shown outside the router then, so use plain links here.

import { LanguageSwitch } from './LanguageSwitch.tsx'
import { CreditsBg, PrivacyBg } from './LegalBg.tsx'
import { currentLanguage } from './lib/i18n.ts'
import { Logo } from './Logo.tsx'

/** Keep in step with what the app really stores and who can see it, and change the date when the meaning changes. The Bulgarian is in LegalBg.tsx. */
export function Privacy() {
  if (currentLanguage() === 'bg') return <PrivacyBg />
  return (
    <main className="legal">
      <h1>Privacy notice</h1>
      <p>Last changed on 27 December 2026</p>
      <p>Staywords helps students practise words from their lessons. We collect only what the app needs for that. There are no adverts and no tracking, and we don’t sell your information.</p>
      <p>Staywords is run by <b>Slavi Dimitrov</b>, who is responsible for your information. That’s who “we” means here.</p>

      <h2>What we keep</h2>
      <ul>
        <li><b>Your account:</b> your name, your email address, whether you’re a student or a teacher, the app’s language, and your level if you set one. Your password is stored scrambled, so nobody can read it.</li>
        <li><b>Your groups:</b> which groups you’re in. If you teach, also their names, word lists and your own words.</li>
        <li><b>Your practice:</b> the words you add yourself, every answer you give, whether it was right, and when. From this we work out which words to show you, your progress, scores and stamps.</li>
        <li><b>Your opinion of the app,</b> if you choose to give it on our form. We use it to improve Staywords, and email you about it only if you said we may.</li>
        <li><b>Technical records:</b> the companies that run our servers log things like your internet address (IP) and browser, to keep the service safe and working.</li>
      </ul>
      <p>Your browser also remembers that you’re signed in, your language, and whether you turned sounds off. We don’t use cookies to follow you.</p>

      <h2>Who can see it</h2>
      <ul>
        <li><b>Your teacher</b> sees your name, the days you practise, and how you’re doing with the words on your group’s lists, including your wrong answers. If a word you added yourself is on one of those lists, that includes your earlier answers on it. They can’t see your email, your level, your scores or your other words.</li>
        <li><b>Your students</b> see your name, your groups and your lists. They can’t see your email.</li>
        <li><b>Other students</b> in your group can’t see you.</li>
        <li><b>We</b> can see what’s stored when we need to fix a problem or answer a request. We also read what you write on our form, and count how the app is used. Nobody else in the app sees your answers on the form.</li>
      </ul>

      <h2>Who helps us run the app</h2>
      <ul>
        <li><b>Supabase</b> stores the accounts and answers, in London in the United Kingdom.</li>
        <li><b>Vercel</b> delivers the app to your browser.</li>
        <li><b>Resend</b> sends our emails to you.</li>
        <li><b>Porkbun</b> and <b>Google</b> (Gmail) bring us the emails you write to us.</li>
      </ul>
      <p>These companies may also handle some information in other countries, such as the United States.</p>

      <h2>Why we’re allowed to</h2>
      <p>We need your account and your answers to give you the service you signed up for. We keep technical records, count how the app is used and read your opinion because we have a legitimate interest in keeping the app safe and making it better.</p>

      <h2>How long we keep it</h2>
      <p>For as long as you have an account. When you ask us to delete it, we delete your account, answers, scores and opinion within a month. The companies above may keep technical records and backups for a short time after that.</p>

      <h2>Your rights</h2>
      <p>You can ask us for a copy of your information, and to correct it, delete it, or stop using it. You can change your name yourself in your profile. If you think we handle your information badly, you can also complain to the data protection authority in your country.</p>

      <h2>Age</h2>
      <p>Staywords is for people aged 16 or over.</p>

      <h2 id="contact">Contact us</h2>
      <p>Write to <a href="mailto:hello@staywords.app">hello@staywords.app</a>. Use the address you sign in with, so we know the account is yours.</p>
    </main>
  )
}

export function Credits() {
  if (currentLanguage() === 'bg') return <CreditsBg />
  return (
    <main className="legal">
      <h1>Credits and licences</h1>
      <p>Staywords is built on work that other people share freely. Thank you to all of them.</p>

      <h2>Words and meanings</h2>
      <p>
        From <a href="https://en-word.net/">Open English WordNet</a>, 2026 edition. Copyright © 2019–present, The Open English WordNet Team.
        Shared under the <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0 licence</a> (<a href="/licences/cc-by-4.0.txt">full text</a>).
      </p>
      <p>
        It’s based on <a href="https://wordnet.princeton.edu/">Princeton WordNet</a>, which also tells us how often each meaning is used.
        WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved (<a href="/licences/wordnet.txt">full licence</a>).
      </p>
      <p>We left out some words and meanings, corrected others, and chose which are good to teach. The people behind these sources haven’t checked or approved our changes.</p>

      <h2>Word levels</h2>
      <p>
        Estimated from <a href="https://github.com/hermitdave/FrequencyWords">FrequencyWords</a> by Hermit Dave, which counts words in film and TV subtitles from <a href="https://opus.nlpl.eu/">OpenSubtitles 2018</a>.
        Shared under the <a href="https://creativecommons.org/licenses/by-sa/4.0/">Creative Commons Attribution-ShareAlike 4.0 licence</a> (<a href="/licences/cc-by-sa-4.0.txt">full text</a>). You may use our word levels under the same licence.
      </p>

      <h2>Letters</h2>
      <p>
        The fonts are <a href="https://github.com/googlefonts/literata">Literata</a>, copyright 2017 The Literata Project Authors, and <a href="https://github.com/googlefonts/onest">Onest</a>, copyright 2021 The Onest Project Authors.
        Both are shared under the SIL Open Font License 1.1 (<a href="/licences/software.txt">full text</a>).
      </p>

      <h2>Software</h2>
      <p>The app uses React, TanStack, Supabase and other open-source software (<a href="/licences/software.txt">list with full licences</a>).</p>
    </main>
  )
}

/** One of the pages above, for someone who isn't signed in. */
export function PublicPage({ page: Page }: { page: () => React.JSX.Element }) {
  return (
    <>
      <header className="top"><a href="/"><Logo /></a><LanguageSwitch /></header>
      <Page />
    </>
  )
}
