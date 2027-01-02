// One page, several views. The part after # names the view.

import { Component, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { experiment, incident, lesson, OLD, stage } from './kit/content';
import { Button, ColorModeButton, SiteHeader, Toaster, toast } from './kit/design';
import { Band, Bird } from './kit/ui';
import { HomePage } from './pages/home';
import { LearnPage } from './pages/learn';
import { ExperimentsPage, IncidentsPage } from './pages/lists';
import { remember, settle } from './scroll.js';
import { ontrouble } from './store.js';

// The first page and the path come at once. The others load when they are opened.
const CheckPage = lazy(() => import('./pages/check').then((m) => ({ default: m.CheckPage })));
const DoorPage = lazy(() => import('./pages/door').then((m) => ({ default: m.DoorPage })));
const ExperimentPage = lazy(() => import('./pages/experiment').then((m) => ({ default: m.ExperimentPage })));
const IncidentPage = lazy(() => import('./pages/incident').then((m) => ({ default: m.IncidentPage })));
const LessonPage = lazy(() => import('./pages/lesson').then((m) => ({ default: m.LessonPage })));
const LogbookPage = lazy(() => import('./pages/logbook').then((m) => ({ default: m.LogbookPage })));
const MapPage = lazy(() => import('./pages/map').then((m) => ({ default: m.MapPage })));
const RequestPage = lazy(() => import('./pages/request').then((m) => ({ default: m.RequestPage })));
const SandboxPage = lazy(() => import('./pages/sandbox').then((m) => ({ default: m.SandboxPage })));
const WordsPage = lazy(() => import('./pages/words').then((m) => ({ default: m.WordsPage })));

const NAV = [
  { href: '#learn', label: 'Learn' },
  { href: '#map', label: 'The map' },
  { href: '#experiments', label: 'Experiments' },
  { href: '#incidents', label: 'Incidents' },
  { href: '#sandbox', label: 'Sandbox' },
  { href: '#logbook', label: 'Logbook' },
];

const MORE = [
  ['#words', 'Every word, explained'],
  ['#request', 'Follow a request'],
  ['#front-door', 'The front door'],
];

type Route = { title?: string; nav: string; page: ReactNode };
const PAGES: Record<string, Route> = {
  learn: { title: 'Learn', nav: 'learn', page: <LearnPage /> },
  start: { title: 'Learn', nav: 'learn', page: <LearnPage /> },
  words: { title: 'Words', nav: 'learn', page: <WordsPage /> },
  map: { title: 'The map', nav: 'map', page: <MapPage /> },
  request: { title: 'Follow a request', nav: 'map', page: <RequestPage /> },
  experiments: { title: 'Experiments', nav: 'experiments', page: <ExperimentsPage /> },
  'front-door': { title: 'The front door', nav: 'experiments', page: <DoorPage /> },
  incidents: { title: 'Incidents', nav: 'incidents', page: <IncidentsPage /> },
  sandbox: { title: 'Sandbox', nav: 'sandbox', page: <SandboxPage /> },
  logbook: { title: 'Logbook', nav: 'logbook', page: <LogbookPage /> },
};

function route(id: string): Route {
  const [, kind, name] = id.match(/^(learn|start|check)-(.+)$/) || [];
  const L = kind && kind !== 'check' ? lesson(OLD[name] || name) : undefined;
  if (L) return { title: L.title, nav: 'learn', page: <LessonPage id={L.id} /> };
  const S = kind === 'check' ? stage(name) : undefined;
  if (S?.check.length) return { title: `Check: ${S.name}`, nav: 'learn', page: <CheckPage id={name} /> };
  const I = id.startsWith('incident-') ? incident(id.slice(9)) : undefined;
  if (I) return { title: I.title, nav: 'incidents', page: <IncidentPage id={I.id} /> };
  const E = experiment(id);
  if (E) return { title: E.title, nav: 'experiments', page: <ExperimentPage id={id} /> };
  if (Object.hasOwn(PAGES, id)) return PAGES[id];
  if (id !== 'home') return { title: 'Not here', nav: '', page: <Lost title="There is no page with this address." /> };
  return { nav: '', page: <HomePage /> };
}
const address = () => {
  try {
    return decodeURIComponent(location.hash.slice(1)) || 'home';
  } catch {
    return location.hash; // not a real address, so it finds nothing
  }
};

function Lost({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Band className="grid justify-items-start gap-4 py-16">
      <h1 className="type-title">{title}</h1>
      {children}
      <p className="text">
        <a className="link" href="#learn">
          Go to the path
        </a>{' '}
        or{' '}
        <a className="link" href="#home">
          to the first page
        </a>
        .
      </p>
    </Band>
  );
}
/** If a page breaks, the rest of the site and the logbook go on. */
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <Lost title="This page broke.">
        <p className="text">
          That is our mistake, not yours. Your logbook is safe. Loading the page again often helps.
        </p>
        <Button onClick={() => location.reload()}>Load it again</Button>
      </Lost>
    );
  }
}

export function App() {
  // The number makes a page start afresh, also when the address stays the same.
  const [[id, turn], go] = useState<[string, number]>(() => [address(), 0]);
  const main = useRef<HTMLElement>(null);
  useEffect(remember, []);
  useEffect(() => {
    const on = () => go(([, n]) => [address(), n + 1]);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(
    () =>
      ontrouble(() =>
        toast.error('This browser is not saving your logbook. Copy it from the Logbook page before you leave.'),
      ),
    [],
  );
  const { title, nav, page } = route(id);
  useEffect(() => {
    document.title = title ? `${title} · Wakeful` : 'Wakeful';
    settle();
    if (!turn) return;
    main.current?.focus({ preventScroll: true });
  }, [title, turn]);
  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:z-60 focus:bg-card focus:p-3"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to content
      </a>
      {/* Going back closes the menu on a phone, because every page brings its own header. */}
      <SiteHeader
        key={`header${turn}`}
        homeHref="#home"
        currentPath={`#${nav}`}
        nav={NAV}
        actions={<ColorModeButton />}
        brand={
          <span className="flex items-center gap-2.5 type-heading">
            <Bird size={42} />
            Wakeful
          </span>
        }
      />
      <main id="main" ref={main} tabIndex={-1} key={turn}>
        <Safe>
          <Suspense fallback={<div className="min-h-dvh" />}>{page}</Suspense>
        </Safe>
      </main>
      <footer data-tone="desk" className="band type-small flex flex-wrap justify-between gap-x-7 gap-y-1 py-6">
        <span>Wakeful. Nightjar and everyone who works there are made up.</span>
        <nav aria-label="More pages" className="flex flex-wrap gap-x-5 gap-y-1">
          {MORE.map(([href, label]) => (
            <a key={href} className="link inline-flex items-center" href={href}>
              {label}
            </a>
          ))}
        </nav>
        <span>
          Open source, MIT.{' '}
          <a className="link" href="./licenses.txt">
            Licences of what it uses
          </a>
        </span>
      </footer>
      <Toaster />
    </>
  );
}
