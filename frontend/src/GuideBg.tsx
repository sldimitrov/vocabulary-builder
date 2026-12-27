// The Bulgarian of Guide.tsx. Printed, it has to fit on one A4 page too.
import logo from '../../brand/staywords-logo.svg'
import { Icon } from './Icon.tsx'
import { t, type Text } from './lib/i18n.ts'

/** A name from the teacher's screens, exactly as it's written there. */
const Name = ({ of }: { of: Text }) => <b>„{t(of)}“</b>

export function GuideBg() {
  return (
    <main className="legal guide">
      <img className="print-only" src={logo} alt="" width={2223} height={674} />
      <h1>Наръчник за учители</h1>
      <p>От вашия списък с думи до ученици, които упражняват, в четири стъпки.</p>
      <div className="no-print"><button type="button" onClick={() => window.print()}><Icon name="copy" />Отпечатайте или запазете като PDF</button></div>

      <ol>
        <li>
          <h2>Създайте група</h2>
          <p>Регистрирайте се като учител на <b>staywords.app</b>. В началото изберете <Name of="Create a group" /> и напишете име. Индивидуалният ученик е група от един човек.</p>
        </li>
        <li>
          <h2>Поканете учениците си</h2>
          <p>Изпратете им кода на групата, който изглежда така: <b>ABCD-2345</b>. Те се регистрират като ученици, избират <Name of="Join a group" /> и го въвеждат.</p>
        </li>
        <li>
          <h2>Добавете думи</h2>
          <p>Отворете групата. Учениците виждат всеки списък веднага щом го създадете.</p>
          <ul>
            <li><Name of="Create and add words" />: търсите дума и избирате значението, което преподавате, или пишете своя дума или израз.</li>
            <li><Name of="Paste a word table" />: копирате я от Word, Excel, Google Docs или PDF. Всяко заглавие става списък и първо проверявате всичко.</li>
          </ul>
        </li>
        <li>
          <h2>Вижте как върви</h2>
          <ul>
            <li><Name of="Practice this week" /> показва кой в кои дни е упражнявал.</li>
            <li><Name of="Regular mistakes" /> показва думите, които да преговорите в следващия урок.</li>
            <li><b>Отворете списък</b>, за да видите всяка дума при всеки ученик. <Name of="Ready" /> значи верни отговори в два различни дни, без грешка след това.</li>
          </ul>
        </li>
      </ol>

      <h2>Добре е да знаете</h2>
      <ul>
        <li>Едно упражнение дава до 5 нови думи, така че за 20 думи са нужни поне четири. Дайте ги отрано.</li>
        <li>Първо идват думите от списъците с най-близък срок.</li>
        <li>Виждате отговорите на учениците си за думите от вашите списъци. Не виждате другите им думи, резултатите и имейла им.</li>
        <li>Учениците трябва да са на 16 или повече години.</li>
      </ul>
      <p>Имате въпроси? Пишете на <a href="mailto:hello@staywords.app">hello@staywords.app</a>.</p>
    </main>
  )
}
