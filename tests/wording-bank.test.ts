/*
 * The checks that find weak spots without anyone reporting them (owner,
 * 2026-12-18: "is there a way to test for this without me coming back and
 * giving you examples of where the site failed or is weak?").
 *
 * 1. No question falls through: every everyday wording in
 *    scripts/dev/wording-bank.ts, for every animal and place, is read as its
 *    kind of help, its animal and its place.
 * 2. The same answer everywhere: for each of those questions, the assistant's
 *    list and its "see all" link give exactly the places Find help's
 *    tick-boxes give, with the same count. (The lists at the foot of the
 *    guides are compared with the tick-boxes in tests/one-answer.test.ts.)
 * 3. Every listing can be found: for every listed place, for every kind of
 *    help it gives, every animal it names and every borough it serves, an
 *    everyday question brings it up. Makin' Biscuits, a Queens cat rescue,
 *    could not be reached by "cat rescues in Queens" until this existed.
 *
 * What none of this can tell: whether the advice is right. Putting ACC first
 * for a healthy found cat would pass every check here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LISTED_ORGS, ORGS_BY_ID } from '../src/data/orgs.ts';
import { hasNeed, matchesTopic } from '../src/data/topics.ts';
import { servesBoroughs, servesZip } from '../src/data/area.ts';
import { understand } from '../src/data/understand.ts';
import { Retriever, type Corpus } from '../src/chat/retrieve.ts';
import { listingsFor } from '../src/data/guide-listings.ts';
import { ANIMAL_WORDS } from '../scripts/dev/consistency-cases.ts';
import { WORDINGS, PLURAL, SPANISH, BANK_PLACES, type Wording } from '../scripts/dev/wording-bank.ts';

type Area = { boroughs?: string[]; zip?: string };
const inArea = (id: string, area: Area) => {
  const o = ORGS_BY_ID.get(id)!;
  if (area.zip) return servesZip(o, area.zip);
  return area.boroughs?.length ? servesBoroughs(o, area.boroughs) : true;
};
const boxes = (need: string | null, animals: string[], area: Area) =>
  new Set(LISTED_ORGS.filter((o) => (!need || hasNeed(o.needs, need)) && matchesTopic(o, { animals }) && inArea(o.id, area)).map((o) => o.id));
const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
const linkShows = (href: string) => {
  const p = new URL(href, 'https://x').searchParams;
  if (p.has('list') || p.has('anyneed')) return null;
  return boxes(p.get('need'), p.getAll('animal'), { zip: p.get('zip') ?? undefined, boroughs: p.getAll('borough') });
};

const SPANISH_WORDING = /[áéíóú]|\b(mi|quiero|rescate|comida|esterilizar|veterinario|no puedo|encontre)\b/i;
// `pets: true` wordings are about an animal someone keeps; a wild animal in
// the same words is rightly a wildlife question.
const WILD = ['bird-wild', 'pigeon', 'wildlife', 'marine'];

/** The animals some listed place gives this kind of help to, by name. */
function animalsFor(need: string): string[] {
  return Object.keys(ANIMAL_WORDS).filter((a) => LISTED_ORGS.some((o) => hasNeed(o.needs, need) && o.animals.includes(a as never)));
}

interface Asked { q: string; need: string; animal: string | null; place: (typeof BANK_PLACES)[number] }
function questions(): Asked[] {
  const out: Asked[] = [];
  for (const [need, list] of Object.entries(WORDINGS)) {
    for (const item of list) {
      const w: Wording = typeof item === 'string' ? { q: item } : item;
      const spanish = SPANISH_WORDING.test(w.q);
      const withAnimal = /\{as?\}/.test(w.q);
      let animals: Array<string | null> = [null];
      if (withAnimal) {
        animals = animalsFor(need);
        if (w.pets) animals = animals.filter((a) => !WILD.includes(a!));
        if (spanish) animals = animals.filter((a) => a! in SPANISH);
      }
      for (const animal of animals) {
        const word = animal ? (spanish ? SPANISH[animal]! : ANIMAL_WORDS[animal]!) : '';
        // A wording with no place in it is asked once.
        for (const place of w.q.includes('{p}') ? BANK_PLACES : BANK_PLACES.slice(0, 1)) {
          const q = w.q.replace('{as}', PLURAL[word] ?? `${word}s`).replace('{a}', word).replace('{p}', place.words);
          out.push({ q, need, animal, place });
        }
      }
    }
  }
  return out;
}

const retriever = new Retriever(JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus);

test('every everyday wording is read as its kind of help, animal and place, and the assistant gives the same places', () => {
  const misread: string[] = [];
  const differ: string[] = [];
  const asked = questions();
  for (const { q, need, animal, place } of asked) {
    const u = understand(q);
    const placeOk = u.zip === place.zip && [...u.boroughs].sort().join() === [...place.boroughs].sort().join();
    if (u.need !== need || (animal && !u.animals.includes(animal)) || !placeOk) {
      misread.push(`"${q}" read as ${u.need ?? 'a word search'} [${u.animals.join(',')}] ${u.zip ?? u.boroughs.join(',')}; expected ${need}${animal ? ` [${animal}]` : ''}`);
      continue;
    }
    const expected = boxes(u.need, u.animals, { zip: u.zip ?? undefined, boroughs: u.boroughs });
    const r = retriever.retrieve(q, 10);
    const shown = r.topic ? linkShows(r.topic.href) : null;
    if (!shown || !same(shown, expected)) differ.push(`Ask "${q}": ${shown?.size ?? 'no list'}; Find help: ${expected.size}`);
    else if (r.topic!.count !== expected.size) differ.push(`Ask "${q}" says ${r.topic!.count}, Find help shows ${expected.size}`);
    else for (const o of r.orgs) if (!expected.has(o.id)) differ.push(`Ask "${q}" shows ${o.name}, which Find help does not`);
  }
  assert.ok(asked.length > 3000, `only ${asked.length} questions`);
  assert.deepEqual(misread.slice(0, 25), [], `${misread.length} of ${asked.length} questions misread`);
  assert.deepEqual(differ.slice(0, 25), [], `${differ.length} of ${asked.length} questions answered differently`);
});

test('every listing can be found by an everyday question for each kind of help, animal and borough it covers', () => {
  const missing: string[] = [];
  const cache = new Map<string, Set<string>>();
  const found = (q: string) => {
    let s = cache.get(q);
    if (!s) {
      const u = understand(q);
      s = u.need ? boxes(u.need, u.animals, { zip: u.zip ?? undefined, boroughs: u.boroughs }) : new Set();
      cache.set(q, s);
    }
    return s;
  };
  const BOROUGH_WORDS: Record<string, string> = { queens: ' in Queens', bronx: ' in the Bronx', brooklyn: ' in Brooklyn', manhattan: ' in Manhattan', 'staten-island': ' on Staten Island' };
  let checks = 0;
  for (const o of LISTED_ORGS) {
    for (const need of o.needs) {
      const list = WORDINGS[need];
      if (!list) continue;
      // The first plain English wording that names an animal, else the first.
      // A place that names no animal serves them all: ask without one, or for
      // the first animal the wordings are asked for.
      const items = list.map((w): Wording => (typeof w === 'string' ? { q: w } : w)).filter((w) => !SPANISH_WORDING.test(w.q));
      const chosen = (o.animals.length ? items.find((w) => w.q.includes('{a}')) : items.find((w) => !w.q.includes('{a}'))) ?? items[0]!;
      const wording = chosen.q;
      const named = o.animals.filter((a) => a in ANIMAL_WORDS && animalsFor(need).includes(a) && !(chosen.pets && WILD.includes(a)));
      const animals = wording.includes('{a}') ? (o.animals.length ? named : animalsFor(need).slice(0, 1)) : [];
      const places = o.citywide || o.outside_nyc || !o.boroughs.length ? [''] : o.boroughs.map((b) => BOROUGH_WORDS[b]!);
      for (const animal of animals.length ? animals : [null]) {
        for (const p of places) {
          const word = animal ? ANIMAL_WORDS[animal]! : '';
          const q = wording.replace('{as}', PLURAL[word] ?? `${word}s`).replace('{a}', word).replace('{p}', p);
          checks++;
          if (!found(q).has(o.id)) missing.push(`${o.name}: "${q}"`);
        }
      }
    }
  }
  assert.ok(checks > 1000, `only ${checks} checks`);
  assert.deepEqual(missing.slice(0, 25), [], `${missing.length} of ${checks} listings not found`);
});

test('the owner\'s case: a friendly cat found in Queens reaches every Queens cat rescue group, Makin\' Biscuits among them', () => {
  for (const q of ['cat rescues in Queens', 'I found a friendly cat in Queens, where can I take it?']) {
    const u = understand(q);
    assert.equal(u.need, 'rescue', q);
    const ids = boxes(u.need, u.animals, { boroughs: u.boroughs });
    assert.ok(ids.has('makin-biscuits-nyc'), q);
    const r = retriever.retrieve(q, 10);
    assert.equal(r.topic?.count, ids.size, q);
  }
  // ACC is in, as the city's shelter, and last (owner, 2026-12-18: "they
  // can't refuse animals it's just not the first place I would go").
  const order = listingsFor({ heading: '', need: 'rescue', animals: ['cat'] }).map((o) => o.id);
  const firstAcc = order.findIndex((id) => /^(acc-|animal-care-centers)/.test(id));
  assert.ok(firstAcc > 0, 'ACC is in the rescue list');
  const inCity = order.filter((id) => !ORGS_BY_ID.get(id)!.outside_nyc);
  assert.ok(inCity.slice(inCity.findIndex((id) => /^(acc-|animal-care-centers)/.test(id))).every((id) => /^(acc-|animal-care-centers)/.test(id)), 'ACC closes the in-city list');
  const asked = retriever.retrieve('I found a friendly dog in Brooklyn, where can I take it?', 50);
  assert.ok(!/^(acc-|animal-care-centers)/.test(asked.orgs[0]!.id), 'the assistant does not lead with ACC');
  // The found-cat guide comes with it, at its found side; a plain list of
  // rescues gets no guide rather than a wrong one.
  assert.equal(retriever.retrieve('I found a friendly cat in Queens, where can I take it?', 10).guide?.heading, 'Found a cat');
  assert.equal(retriever.retrieve('cat rescues in Queens', 10).guide, null);
});

test('dogs as well as cats: a dog rescue, or a friendly dog found, in every borough (owner, 2026-12-18)', () => {
  for (const b of ['Manhattan', 'Brooklyn', 'Queens', 'the Bronx', 'Staten Island']) {
    for (const q of [`dog rescue in ${b}`, `dog rescues in ${b}`, `I found a friendly dog in ${b}, where should I take it?`, `found a stray dog in ${b}`, `I found a dog in ${b}, who will take it?`]) {
      const u = understand(q);
      assert.deepEqual(u.animals, ['dog'], q);
      const ids = boxes(u.need, u.animals, { boroughs: u.boroughs });
      assert.ok(ids.size > 0, q);
      const r = retriever.retrieve(q, 10);
      assert.equal(r.topic?.count, ids.size, q);
      assert.ok(r.orgs.every((o) => ids.has(o.id)), q);
      // Never the community-cat guide, and a found dog opens the found side.
      assert.notEqual(r.guide?.slug, 'starting-tnr', q);
      if (/found/.test(q)) assert.equal(r.guide?.heading, 'Found a dog', q);
    }
  }
  const order = listingsFor({ heading: '', need: 'rescue', animals: ['dog'] }).map((o) => o.id);
  assert.ok(order.some((id) => /^(acc-|animal-care-centers)/.test(id)), 'ACC is in the dog rescue list');
});

test('an injured pigeon: the places that take pigeons, ACC last', () => {
  // The Wild Bird Fund "can still take rock pigeons and domestic pigeons"
  // (NYC Bird Alliance's list, 2026-12-18); the Animal Medical Center's ER
  // takes critically ill birds (owner rang it, 2026-11-15); Volunteers for
  // Wildlife "can take anything" though not usually pigeons, and refers;
  // ACC is "the last resort".
  const all = [...boxes('wildlife-rehab', ['pigeon'], {})];
  for (const id of ['the-wild-bird-fund', 'new-york-city-pigeon-rescue-central', 'animal-medical-center', 'volunteers-for-wildlife-wildlife-center-of-long-island', 'animal-care-centers-of-nyc']) assert.ok(all.includes(id), id);
  const u = understand('injured pigeon in Brooklyn');
  const ids = [...boxes(u.need, u.animals, { boroughs: u.boroughs })];
  for (const id of ['the-wild-bird-fund', 'new-york-city-pigeon-rescue-central', 'animal-care-centers-of-nyc']) assert.ok(ids.includes(id), id);
  const r = retriever.retrieve('injured pigeon in Brooklyn', 10);
  assert.equal(r.orgs.at(-1)?.id, 'animal-care-centers-of-nyc');
});
