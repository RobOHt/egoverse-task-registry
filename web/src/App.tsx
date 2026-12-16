import { day, REPO_URL, useData } from './data';
import { Ingest } from './pages/Ingest';
import { Method } from './pages/Method';
import { Overview } from './pages/Overview';
import { Search } from './pages/Search';
import { TaskPage } from './pages/TaskPage';
import { Spinner, useHashRoute } from './ui';

const TABS = [
  { path: '', label: 'Overview' },
  { path: 'search', label: 'Search' },
  { path: 'ingest', label: 'Ingest mapper' },
  { path: 'method', label: 'Method and evaluation' },
];

export function App() {
  const route = useHashRoute();
  const { data, error } = useData();
  const page = route[0] ?? '';

  let body;
  if (error) body = <div className="panel">Could not load the registry data: {error}</div>;
  else if (!data) body = <div className="panel"><Spinner text="Loading the registry (30,712 labels)" /></div>;
  else if (page === 'search') body = <Search data={data} />;
  else if (page === 'task') body = <TaskPage data={data} id={Number(route[1])} />;
  else if (page === 'ingest') body = <Ingest data={data} />;
  else if (page === 'method') body = <Method data={data} />;
  else body = <Overview data={data} />;

  return (
    <>
      <header className="top">
        <div className="shell">
          <a className="brand" href="#/">
            <span className="logo" aria-hidden>
              <svg width="16" height="16" viewBox="0 0 32 32"><path d="M8 9h16M8 16h10M8 23h13" stroke="white" strokeWidth="3.5" strokeLinecap="round" /></svg>
            </span>
            EgoVerse Task Registry <small>independent demo</small>
          </a>
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <a key={t.path} href={`#/${t.path}`} className={page === t.path || (page === 'task' && t.path === 'search') ? 'active' : ''}>{t.label}</a>
            ))}
          </nav>
          <span className="spacer" />
          <a className="gh" href={REPO_URL} target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>
      </header>
      <main>
        <div className="shell">{body}</div>
      </main>
      <footer>
        <div className="shell stack" style={{ gap: 6 }}>
          <p>
            Independent demo by Robin Zhong, not affiliated with Mecka AI or the EgoVerse consortium. It uses only metadata the public
            EgoVerse Research Workbench serves to every visitor: task label strings and aggregate episode counts.
          </p>
          {data && (
            <p className="faint">
              Live catalog snapshot {day(data.meta.sources.catalogFetchedAt)}, typeahead snapshot {day(data.meta.sources.typeaheadFetchedAt)},
              semantic index generated {day(data.meta.index.generatedAt)}. Registry built {day(data.meta.builtAt)}.
            </p>
          )}
        </div>
      </footer>
    </>
  );
}
