import { createRootRouteWithContext, createRoute, createRouter, Link } from '@tanstack/react-router'
import { Dictionary } from './Dictionary.tsx'
import { GroupPage } from './GroupPage.tsx'
import { Home } from './Home.tsx'
import { Layout } from './Layout.tsx'
import { ListPage } from './ListPage.tsx'
import { Match } from './Match.tsx'
import { Practice } from './Practice.tsx'
import { Spelling } from './Spelling.tsx'
import { Sprint } from './Sprint.tsx'
import { WordPage } from './WordPage.tsx'

const root = createRootRouteWithContext<{ userId: string }>()({
  component: Layout,
  notFoundComponent: () => (
    <main>
      <h1>There’s nothing here</h1>
      <p><Link to="/">Go to your groups</Link></p>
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
    return <WordPage id={word.useParams().wordId} />
  },
})

const practice = createRoute({ getParentRoute: () => root, path: '/practice', component: Practice })
const sprint = createRoute({ getParentRoute: () => root, path: '/games/sprint', component: Sprint })
const match = createRoute({ getParentRoute: () => root, path: '/games/match', component: Match })
const spelling = createRoute({ getParentRoute: () => root, path: '/games/spelling', component: Spelling })

const routeTree = root.addChildren([home, group, list, dictionary, word, practice, sprint, match, spelling])

/** One per person: a router remembers who it was made for, so it can't be shared between accounts. */
export const createAppRouter = (userId: string) => createRouter({ routeTree, context: { userId }, scrollRestoration: true })

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
