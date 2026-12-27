import { createRootRouteWithContext, createRoute, createRouter, Link, redirect } from '@tanstack/react-router'
import { Dictionary } from './Dictionary.tsx'
import { FeedbackPage } from './Feedback.tsx'
import { GroupPage } from './GroupPage.tsx'
import { StudentPage } from './GroupProgress.tsx'
import { Guide } from './Guide.tsx'
import { Home } from './Home.tsx'
import { ImportPage } from './ImportPage.tsx'
import { Layout } from './Layout.tsx'
import { Credits, Privacy } from './Legal.tsx'
import { ListPage } from './ListPage.tsx'
import { Match } from './Match.tsx'
import { MyWords, type WordFilter } from './MyWords.tsx'
import { Placement } from './Placement.tsx'
import { Practice } from './Practice.tsx'
import { Profile } from './Profile.tsx'
import { Stamps } from './Rewards.tsx'
import { Spelling } from './Spelling.tsx'
import { Sprint } from './Sprint.tsx'
import { WithWord, WordPage } from './WordPage.tsx'
import { t } from './lib/i18n.ts'

const root = createRootRouteWithContext<{ userId: string }>()({
  component: Layout,
  notFoundComponent: () => (
    <main>
      <h1>{t('There’s nothing here')}</h1>
      <p><Link to="/">{t('Go to Home')}</Link></p>
    </main>
  ),
})

const home = createRoute({
  getParentRoute: () => root,
  path: '/',
  component: function HomeRoute() {
    return <Home userId={home.useRouteContext().userId} />
  },
})

const group = createRoute({
  getParentRoute: () => root,
  path: '/groups/$groupId',
  component: function GroupRoute() {
    const navigate = group.useNavigate()
    return (
      <GroupPage
        id={group.useParams().groupId}
        userId={group.useRouteContext().userId}
        openList={(listId) => navigate({ to: '/lists/$listId', params: { listId } })}
        onLeft={() => navigate({ to: '/', replace: true })}
      />
    )
  },
})

const student = createRoute({
  getParentRoute: () => root,
  path: '/groups/$groupId/students/$studentId',
  component: function StudentRoute() {
    const navigate = student.useNavigate()
    const { groupId, studentId } = student.useParams()
    return (
      <StudentPage
        key={studentId}
        groupId={groupId}
        studentId={studentId}
        userId={student.useRouteContext().userId}
        onRemoved={() => navigate({ to: '/groups/$groupId', params: { groupId }, replace: true })}
      />
    )
  },
})

const importLists = createRoute({
  getParentRoute: () => root,
  path: '/groups/$groupId/import',
  component: function ImportRoute() {
    const navigate = importLists.useNavigate()
    const { groupId } = importLists.useParams()
    return (
      <ImportPage
        groupId={groupId}
        userId={importLists.useRouteContext().userId}
        onDone={() => navigate({ to: '/groups/$groupId', params: { groupId }, replace: true })}
      />
    )
  },
})

const list = createRoute({
  getParentRoute: () => root,
  path: '/lists/$listId',
  component: function ListRoute() {
    const navigate = list.useNavigate()
    const { listId } = list.useParams()
    return (
      <ListPage
        key={listId}
        id={listId}
        userId={list.useRouteContext().userId}
        openGroup={(groupId) => navigate({ to: '/groups/$groupId', params: { groupId }, replace: true })}
      />
    )
  },
})

const dictionary = createRoute({
  getParentRoute: () => root,
  path: '/dictionary',
  // The search is part of the address, so going back from a word returns to the results.
  validateSearch: (search: Record<string, unknown>): { q?: string } => (search.q ? { q: String(search.q) } : {}),
  component: function DictionaryRoute() {
    const navigate = dictionary.useNavigate()
    return (
      <Dictionary
        query={dictionary.useSearch().q ?? ''}
        onSearch={(q) => navigate({ search: q ? { q } : {}, replace: true })}
      />
    )
  },
})

const word = createRoute({
  getParentRoute: () => root,
  path: '/words/$wordId',
  component: function WordRoute() {
    return <WordPage id={word.useParams().wordId} userId={word.useRouteContext().userId} />
  },
})

const myWords = createRoute({
  getParentRoute: () => root,
  path: '/my-words',
  validateSearch: ({ q, show, sort }: Record<string, unknown>): WordFilter => ({
    ...(q ? { q: String(q) } : {}),
    ...(show === 'learning' || show === 'known' || show === 'waiting' ? { show } : {}),
    ...(sort === 'new' ? { sort } : {}),
  }),
  component: function MyWordsRoute() {
    const navigate = myWords.useNavigate()
    return <MyWords userId={myWords.useRouteContext().userId} filter={myWords.useSearch()} onFilter={(search) => navigate({ search, replace: true, resetScroll: false })} />
  },
})

const profile = createRoute({
  getParentRoute: () => root,
  path: '/profile',
  component: function ProfileRoute() {
    return <Profile userId={profile.useRouteContext().userId} />
  },
})

const stamps = createRoute({
  getParentRoute: () => root,
  path: '/stamps',
  component: function StampsRoute() {
    return <Stamps userId={stamps.useRouteContext().userId} />
  },
})

const feedback = createRoute({
  getParentRoute: () => root,
  path: '/feedback',
  component: function FeedbackRoute() {
    return <FeedbackPage userId={feedback.useRouteContext().userId} />
  },
})

// Where people sign in. Once they have, there's only Home to show.
const toHome = () => { throw redirect({ to: '/', replace: true }) }
const signIn = createRoute({ getParentRoute: () => root, path: '/sign-in', beforeLoad: toHome })
const signUp = createRoute({ getParentRoute: () => root, path: '/sign-up', beforeLoad: toHome })
const guide = createRoute({ getParentRoute: () => root, path: '/guide', component: Guide })
const privacy = createRoute({ getParentRoute: () => root, path: '/privacy', component: Privacy })
const credits = createRoute({ getParentRoute: () => root, path: '/credits', component: Credits })
const practice = createRoute({
  getParentRoute: () => root,
  path: '/practice',
  // The group's words, unless the address asks for one list or their own.
  validateSearch: ({ words, list }: Record<string, unknown>): { words?: 'own'; list?: string } => (list ? { list: String(list) } : words === 'own' ? { words } : {}),
  component: function PracticeRoute() {
    const { words = 'group', list } = practice.useSearch()
    return <Practice key={list ?? words} words={words} list={list} />
  },
})
const placement = createRoute({
  getParentRoute: () => root,
  path: '/placement',
  component: function PlacementRoute() {
    const navigate = placement.useNavigate()
    return <Placement userId={placement.useRouteContext().userId} onDone={() => navigate({ to: '/', replace: true })} />
  },
})
const openWord = ({ word }: Record<string, unknown>): { word?: string } => (word ? { word: String(word) } : {})
const sprint = createRoute({
  getParentRoute: () => root,
  path: '/games/sprint',
  validateSearch: openWord,
  component: function SprintRoute() {
    return <WithWord id={sprint.useSearch().word} userId={sprint.useRouteContext().userId} host="/games/sprint"><Sprint /></WithWord>
  },
})
const match = createRoute({
  getParentRoute: () => root,
  path: '/games/match',
  validateSearch: openWord,
  component: function MatchRoute() {
    return <WithWord id={match.useSearch().word} userId={match.useRouteContext().userId} host="/games/match"><Match /></WithWord>
  },
})
const spelling = createRoute({ getParentRoute: () => root, path: '/games/spelling', component: Spelling })

const routeTree = root.addChildren([home, group, student, importLists, list, dictionary, word, myWords, profile, stamps, feedback, signIn, signUp, guide, privacy, credits, practice, placement, sprint, match, spelling])

/** One per person: a router remembers who it was made for, so it can't be shared between accounts. */
export const createAppRouter = (userId: string) => createRouter({ routeTree, context: { userId }, scrollRestoration: true })

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
