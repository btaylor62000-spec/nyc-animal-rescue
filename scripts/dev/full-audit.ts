/**
 * What a person actually gets, for every everyday wording, animal and place.
 *
 * Owner, 2026-12-18, the third time of asking: check everything, not the three
 * examples given. tests/wording-bank.test.ts proved the assistant and Find
 * help gave the same places and count, and still passed while "found a stray
 * dog" opened the cat TNR guide and "I found a friendly dog" opened "Lost a
 * dog". Same places is not the right advice. This checks what the counts did
 * not:
 *
 *  1. the guide fits the animal asked about (no cat guide for a dog);
 *  2. a found animal opens the found side of a lost-and-found guide, a lost
 *     one the lost side;
 *  3. ACC comes after every other place in the city, in every list where it
 *     is the last resort (rescue, surrender, wildlife rehab), in the guide's
 *     order and the assistant's;
 *  4. which boroughs have no place for a kind of help the city has (a note,
 *     not a failure: these are gaps in what exists, not in the reading);
 *  5. the guide has a list for what was asked, or the pair is reported for a
 *     person to judge.
 *
 * Run: npx tsx scripts/dev/full-audit.ts   (exits 1 on any failure in 1-3).
 * tests/full-audit.test.ts runs the same checks with every test run.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LISTED_ORGS, ORGS_BY_ID } from '../../src/data/orgs.ts';
import { hasNeed, matchesTopic, lastResort, LAST_RESORT } from '../../src/data/topics.ts';
import { servesBoroughs, servesZip } from '../../src/data/area.ts';
import { understand } from '../../src/data/understand.ts';
import { Retriever, type Corpus } from '../../src/chat/retrieve.ts';
import { listingsFor } from '../../src/data/guide-listings.ts';
import { ANIMAL_WORDS } from './consistency-cases.ts';
import { WORDINGS, PLURAL, SPANISH, BANK_PLACES, type Wording } from './wording-bank.ts';

const CAT = ['starting-tnr', 'lost-and-found-cat', 'cats-with-special-needs', 'found-kittens-outside', 'keeping-your-cat', 'low-cost-clinics-and-trap-banks'];
const DOG = ['lost-and-found-dog', 'dog-behavior-and-legal', 'keeping-your-dog', 'low-cost-dog-care', 'breed-specific-dog-rescue'];
const EXOTIC = ['exotic-boarding-and-planning', 'exotic-pet-emergency', 'lost-and-found-exotic', 'rehoming-an-exotic-pet'];
const WILDG = ['found-an-injured-bird', 'found-wildlife'];
const EXOTIC_ANIMALS = ['rabbit', 'small-mammal', 'bird-companion', 'reptile', 'amphibian', 'fish', 'invertebrate', 'farm', 'equine'];
const WILD_ANIMALS = ['bird-wild', 'pigeon', 'wildlife', 'marine'];

/** Which animals a guide is written for; null means any. */
function guideAnimals(slug: string): string[] | null {
  if (CAT.includes(slug)) return ['cat'];
  if (DOG.includes(slug)) return ['dog'];
  if (EXOTIC.includes(slug)) return EXOTIC_ANIMALS;
  if (WILDG.includes(slug)) return WILD_ANIMALS;
  return null;
}

type Area = { boroughs?: string[]; zip?: string };
const inArea = (id: string, area: Area) => {
  const o = ORGS_BY_ID.get(id)!;
  if (area.zip) return servesZip(o, area.zip);
  return area.boroughs?.length ? servesBoroughs(o, area.boroughs) : true;
};
const boxes = (need: string | null, animals: string[], area: Area) =>
  LISTED_ORGS.filter((o) => (!need || hasNeed(o.needs, need)) && matchesTopic(o, { animals }) && inArea(o.id, area));
const isAcc = (id: string) => /^(acc-|animal-care-centers-of-nyc)/.test(id);

const SPANISH_WORDING = /[áéíóú]|\b(mi|quiero|rescate|comida|esterilizar|veterinario|no puedo|encontre)\b/i;
function animalsFor(need: string): string[] {
  return Object.keys(ANIMAL_WORDS).filter((a) => LISTED_ORGS.some((o) => hasNeed(o.needs, need) && o.animals.includes(a as never)));
}

export interface AuditResult { asked: number; lists: number; failures: Record<string, string[]>; notes: Record<string, string[]>; pairs: Array<[string, number, string]> }

/** Every check; `failures` must be empty, `notes` and `pairs` are for a person. */
export function runAudit(): AuditResult {
  const retriever = new Retriever(JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus);
  const failures: Record<string, string[]> = {};
  const fail = (kind: string, line: string) => (failures[kind] ??= []).push(line);
  const notes: Record<string, string[]> = {};
  const note = (kind: string, line: string) => (notes[kind] ??= []).push(line);
  const pairs = new Map<string, number>();
  const sample = new Map<string, string>();
  const corpus = JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus;
  const guideNeeds = new Map<string, Set<string>>();
  for (const t of corpus.topics ?? []) if (t.need) (guideNeeds.get(t.guide) ?? guideNeeds.set(t.guide, new Set()).get(t.guide)!).add(t.need);

  let asked = 0;
  for (const [need, list] of Object.entries(WORDINGS)) {
    for (const item of list) {
      const w: Wording = typeof item === 'string' ? { q: item } : item;
      const spanish = SPANISH_WORDING.test(w.q);
      let animals: Array<string | null> = [null];
      if (/\{as?\}/.test(w.q)) {
        animals = animalsFor(need);
        if (w.pets) animals = animals.filter((a) => !WILD_ANIMALS.includes(a!));
        if (spanish) animals = animals.filter((a) => a! in SPANISH);
      }
      for (const animal of animals) {
        const word = animal ? (spanish ? SPANISH[animal]! : ANIMAL_WORDS[animal]!) : '';
        for (const place of w.q.includes('{p}') ? BANK_PLACES : BANK_PLACES.slice(0, 1)) {
          const q = w.q.replace('{as}', PLURAL[word] ?? `${word}s`).replace('{a}', word).replace('{p}', place.words);
          asked++;
          const u = understand(q);
          const r = retriever.retrieve(q, 50);
          const slug = r.guide?.slug ?? null;
          // 1. The guide fits the animal.
          if (slug && animal) {
            const fits = guideAnimals(slug);
            if (fits && !fits.includes(animal)) fail('guide is for another animal', `${q}  =>  ${slug}`);
          }
          // Trapping and TNR are about cats, breed rescue about dogs, whoever asks.
          const byNature = (CAT.includes(slug ?? '') && ['tnr', 'trap-bank', 'colony-care', 'working-cat', 'neonatal'].includes(u.need ?? '')) || (DOG.includes(slug ?? '') && u.need === 'breed-specific');
          if (slug && !animal && !byNature && (CAT.includes(slug) || DOG.includes(slug)) && !/\b(cats?|dogs?|kitt\w*|pupp\w*|gat[oa]s?|perr[oa]s?)\b/i.test(q))
            fail('no animal named, cat or dog guide given', `${q}  =>  ${slug}`);
          // 2. Found side or lost side.
          if (slug?.startsWith('lost-and-found-') && slug !== 'lost-and-found-exotic' && r.guide) {
            const found = /\b(found|encontr\w*|took in|stray)\b/i.test(q) && !/\b(lost|missing|perd\w*)\b/i.test(q);
            const lost = /\b(lost|missing|perd\w*|ran away|escaped)\b/i.test(q);
            if (found && !/^Found/.test(r.guide.heading)) fail('found animal, lost side shown', `${q}  =>  ${r.guide.heading}`);
            if (lost && /^Found/.test(r.guide.heading)) fail('lost animal, found side shown', `${q}  =>  ${r.guide.heading}`);
          }
          // 3. ACC last, in the assistant's cards, where it is the last resort.
          if (u.need && u.need in LAST_RESORT) {
            const ids = r.orgs.map((o) => o.id);
            const firstAcc = ids.findIndex(isAcc);
            const later = firstAcc < 0 ? [] : ids.slice(firstAcc).filter((id) => !isAcc(id) && !ORGS_BY_ID.get(id)?.outside_nyc);
            if (later.length) fail('ACC before other places (assistant)', `${q}  =>  ${ids.slice(0, firstAcc + 2).join(', ')}`);
          }
          // 5. The guide has a list for what was asked.
          if (slug && u.need && !guideNeeds.get(slug)?.has(u.need)) {
            const k = `${u.need} -> ${slug}`;
            pairs.set(k, (pairs.get(k) ?? 0) + 1);
            if (!sample.has(k)) sample.set(k, q);
          }
        }
      }
    }
  }

  // 3, the guides' and Find help's own order, and 4, empty borough lists.
  const BOROUGHS = ['manhattan', 'brooklyn', 'queens', 'bronx', 'staten-island'];
  let lists = 0;
  const allNeeds = [...new Set(LISTED_ORGS.flatMap((o) => o.needs))];
  for (const need of allNeeds) {
    for (const animal of Object.keys(ANIMAL_WORDS)) {
      const city = boxes(need, [animal], {});
      if (!city.some((o) => o.animals.includes(animal as never))) continue;
      lists++;
      if (need in LAST_RESORT) {
        const order = listingsFor({ heading: '', need, animals: [animal as never] }).map((o) => o.id);
        const firstAcc = order.findIndex(isAcc);
        if (firstAcc >= 0 && order.slice(firstAcc).some((id) => !isAcc(id) && !ORGS_BY_ID.get(id)!.outside_nyc))
          fail('ACC before other places (guide and Find help order)', `${need} / ${animal}`);
        if (firstAcc >= 0 && !order.slice(firstAcc).every((id) => isAcc(id) || ORGS_BY_ID.get(id)!.outside_nyc || lastResort(id, [need])))
          fail('ACC before other places (guide and Find help order)', `${need} / ${animal}`);
      }
      for (const b of BOROUGHS) {
        const here = boxes(need, [animal], { boroughs: [b] });
        if (!here.length) note('empty in a borough though the city has places', `${need} / ${animal} / ${b}  (city: ${city.length})`);
      }
    }
  }

  return { asked, lists, failures, notes, pairs: [...pairs].sort((x, y) => y[1] - x[1]).map(([k, n]) => [k, n, sample.get(k)!]) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { asked, lists, failures, notes, pairs } = runAudit();
  console.log(`${asked} questions asked; ${lists} need-and-animal lists checked in 5 boroughs.`);
  for (const [kind, lines] of Object.entries(failures)) {
    console.log(`\n## FAIL ${kind}: ${lines.length}`);
    for (const l of [...new Set(lines)].slice(0, 400)) console.log('  ' + l);
  }
  for (const [kind, lines] of Object.entries(notes)) {
    console.log(`\n## Note: ${kind}: ${lines.length}`);
    for (const l of lines) console.log('  ' + l);
  }
  console.log('\n## For a person to judge: guide given has no list for what was asked');
  for (const [k, n, q] of pairs) console.log(`  ${k}  (${n})  e.g. "${q}"`);
  process.exitCode = Object.keys(failures).length ? 1 : 0;
}
