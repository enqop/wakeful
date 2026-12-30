// One page, several views. The part after # names the view.

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { experiment, incident, lesson, OLD, stage } from './kit/content';
import { ColorModeButton, SiteHeader, Toaster } from './kit/design';
import { Medic } from './kit/ui';
import { DoorPage } from './pages/door';
import { ExperimentPage } from './pages/experiment';
import { HomePage } from './pages/home';
import { IncidentPage } from './pages/incident';
import { CheckPage, LearnPage } from './pages/learn';
import { LessonPage } from './pages/lesson';
import { ExperimentsPage, IncidentsPage } from './pages/lists';
import { LogbookPage } from './pages/logbook';
import { MapPage } from './pages/map';
import { RequestPage } from './pages/request';
import { SandboxPage } from './pages/sandbox';
import { WordsPage } from './pages/words';

const NAV = [
  { href: '#learn', label: 'Learn' },
  { href: '#map', label: 'The map' },
  { href: '#experiments', label: 'Experiments' },
  { href: '#incidents', label: 'Incidents' },
  { href: '#sandbox', label: 'Sandbox' },
  { href: '#logbook', label: 'Logbook' },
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
  return PAGES[id] || { nav: '', page: <HomePage /> };
}
const address = () => decodeURIComponent(location.hash.slice(1)) || 'home';

export function App() {
  // The number makes a page start afresh, also when the address stays the same.
  const [[id, turn], go] = useState<[string, number]>(() => [address(), 0]);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = () => go(([, n]) => [address(), n + 1]);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const { title, nav, page } = route(id);
  useEffect(() => {
    document.title = title ? `${title} · OutageMedic` : 'OutageMedic';
    if (!turn) return;
    scrollTo(0, 0);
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
      <SiteHeader
        homeHref="#home"
        currentPath={`#${nav}`}
        nav={NAV}
        actions={<ColorModeButton />}
        brand={
          <span className="flex items-center gap-2.5 type-heading">
            <Medic size={42} />
            OutageMedic
          </span>
        }
      />
      <main id="main" ref={main} tabIndex={-1} key={turn}>
        {page}
      </main>
      <footer
        data-tone="desk"
        data-mode="dark"
        className="band type-small flex flex-wrap justify-between gap-x-7 gap-y-1 py-6"
      >
        <span>OutageMedic. Nightjar and everyone who works there are made up.</span>
        <span>Open source, MIT.</span>
      </footer>
      <Toaster />
    </>
  );
}
