// Every word, in alphabetical order, with something to search in.

import { Search } from 'lucide-react';
import { useState } from 'react';
import { WORDS } from '../kit/content';
import { Empty, Field, Input } from '../kit/design';
import { Band, Lead, Opening } from '../kit/ui';
import { WordList } from '../kit/words';

const ALL = Object.entries(WORDS).sort((a, b) => a[1][0].localeCompare(b[1][0], 'en'));

export function WordsPage() {
  const [q, setQ] = useState('');
  const hit = ALL.filter(([, [name, what, , also = []]]) =>
    [name, what, ...also].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <Opening title="Words">
        <Lead>{ALL.length} words that people in this trade use without explaining them. Here is what they mean.</Lead>
        <Field label="Find a word" className="max-w-sm">
          <Input type="search" autoComplete="off" leading={<Search />} value={q} onValueChange={setQ} />
        </Field>
      </Opening>
      <Band>
        {hit.length ? (
          <WordList ids={hit.map(([k]) => k)} columns lessons />
        ) : (
          <Empty title="Nothing here with that name" description="Try a shorter word, or a part of it." />
        )}
      </Band>
    </>
  );
}
