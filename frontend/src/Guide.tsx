// Anyone can read this, also before signing up, so use plain links here. Printed, it has to fit on one A4 page.
import logo from '../../brand/staywords-logo.svg'
import { GuideBg } from './GuideBg.tsx'
import { Icon } from './Icon.tsx'
import { currentLanguage } from './lib/i18n.ts'

/** Uses the words on the teacher's own screens: when a button changes its name, change it here. The Bulgarian is in GuideBg.tsx. */
export function Guide() {
  if (currentLanguage() === 'bg') return <GuideBg />
  return (
    <main className="legal guide">
      {/* The logo at the top follows the screen's colours, and paper is always white. */}
      <img className="print-only" src={logo} alt="" width={2223} height={674} />
      <h1>Guide for teachers</h1>
      <p>From your word list to students practising, in four steps.</p>
      <div className="no-print"><button type="button" onClick={() => window.print()}><Icon name="copy" />Print or save as PDF</button></div>

      <ol>
        <li>
          <h2>Create a group</h2>
          <p>Sign up as a teacher at <b>staywords.app</b>. On Home, choose <b>Create a group</b> and give it a name. A one-to-one student is a group of one.</p>
        </li>
        <li>
          <h2>Invite your students</h2>
          <p>Send them the group’s code, which looks like <b>ABCD-2345</b>. They sign up as students, choose <b>Join a group</b> and enter it.</p>
        </li>
        <li>
          <h2>Add words</h2>
          <p>Open the group. Students see every list as soon as you create it.</p>
          <ul>
            <li><b>Create and add words:</b> look words up and pick the meaning you teach, or write your own word or phrase.</li>
            <li><b>Paste a word table:</b> copy it from Word, Excel, Google Docs or a PDF. Each heading becomes a list, and you check everything first.</li>
          </ul>
        </li>
        <li>
          <h2>See how it’s going</h2>
          <ul>
            <li><b>Practice this week</b> shows who practised on which days.</li>
            <li><b>Regular mistakes</b> shows the words to go over in your next lesson.</li>
            <li><b>Open a list</b> to see every word for every student. <b>Ready</b> means they got it right on two different days, with no mistake since.</li>
          </ul>
        </li>
      </ol>

      <h2>Good to know</h2>
      <ul>
        <li>A session brings up to 5 new words, so 20 words take at least four sessions. Give them early.</li>
        <li>Words on lists with the nearest date come first.</li>
        <li>You see your students’ answers on your lists. You don’t see their other words, scores or email address.</li>
        <li>Students need to be 16 or over.</li>
      </ul>
      <p>Questions? Write to <a href="mailto:hello@staywords.app">hello@staywords.app</a>.</p>
    </main>
  )
}
