import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { StreamRedactor, allowedFrom, redact } from '../src/chat/redact.ts';
import { telHref } from '../src/data/tel.ts';
import { extractSignals, primaryNeed, Retriever, type Corpus } from '../src/chat/retrieve.ts';
import { buildContext } from '../src/chat/system-prompt.ts';

const ORGS = [
  { phones: ['(646) 306-2862'], emails: ['help@wildbirdfund.org'], website: 'https://www.wildbirdfund.org', intake: null },
];
const allowed = allowedFrom(ORGS);

// --- the contact guarantee -------------------------------------------------

test('a retrieved phone number survives', () => {
  const text = 'Call the Wild Bird Fund on (646) 306-2862.';
  assert.equal(redact(text, allowed), text);
});

test('an invented phone number is removed', () => {
  const out = redact('Call them on (555) 123-4567.', allowed);
  assert.doesNotMatch(out, /555/);
  assert.match(out, /not listed here/);
});

/*
 * A replacement only ever fires for a contact that is NOT in the retrieved
 * set, and the cards are built from that same set -- so no replaced contact
 * can ever appear on a card. Pointing the reader at one sent them looking for
 * something that did not exist, which a reader in a hurry reads as "the number
 * is here somewhere".
 */
test('a removed contact never claims it can be found on a card', () => {
  const cases = [
    'Call the cruelty hotline at (555) 123-4567, ext. 4450.',
    'Email them at someone@invented.org.',
    'See invented-rescue.org for details.',
  ];
  for (const text of cases) {
    const out = redact(text, allowed);
    assert.doesNotMatch(out, /card/i, `must not promise a card: ${out}`);
    assert.match(out, /not listed here/, `must say what happened: ${out}`);
  }
});

test('the same number written differently is still allowed', () => {
  assert.match(redact('Call 646-306-2862 now.', allowed), /646-306-2862/);
  assert.match(redact('Call 6463062862 now.', allowed), /6463062862/);
});

test('an invented email is removed and a real one is kept', () => {
  assert.doesNotMatch(redact('Email rescue@example.org', allowed), /example\.org/);
  assert.match(redact('Email help@wildbirdfund.org', allowed), /help@wildbirdfund\.org/);
});

test('an invented web address is removed', () => {
  assert.doesNotMatch(redact('See nycbirdrescue.org for details.', allowed), /nycbirdrescue/);
  assert.match(redact('See wildbirdfund.org for details.', allowed), /wildbirdfund\.org/);
});

test('311 is always allowed', () => {
  assert.match(redact('You can also call 311.', allowed), /311/);
});

test('ordinary prose is left alone', () => {
  const text = 'Put the bird in a cardboard box with small air holes and keep it dark and quiet.';
  assert.equal(redact(text, allowed), text);
});

// --- streaming -------------------------------------------------------------

test('streaming produces the same result as redacting the whole text', () => {
  const full =
    'Take the bird to the Wild Bird Fund on (646) 306-2862. Do not call (555) 000-1111, that is not a real line. Their site is wildbirdfund.org.';
  const expected = redact(full, allowed);

  // Feed it in awkward chunks, splitting inside a phone number on purpose.
  const redactor = new StreamRedactor(allowed);
  let out = '';
  for (let i = 0; i < full.length; i += 7) out += redactor.push(full.slice(i, i + 7));
  out += redactor.flush();

  assert.equal(out, expected);
});

test('a number split across chunks is never emitted in pieces', () => {
  const redactor = new StreamRedactor(allowed);
  let out = '';
  for (const chunk of ['Please call ', '(555) ', '123', '-4567 right ', 'away for help with your bird today.']) {
    out += redactor.push(chunk);
  }
  out += redactor.flush();
  assert.doesNotMatch(out, /555/, 'a fabricated number must not slip through a chunk boundary');
});

// --- signals ---------------------------------------------------------------

test('a cat carrying a wild bird is an emergency even when it looks fine', () => {
  const s = extractSignals('my cat brought in a sparrow, it looks ok');
  assert.equal(s.emergency, true);
  assert.ok(s.needs.includes('wildlife-rehab'));
});

test('a rabbit that has stopped eating is an emergency', () => {
  const s = extractSignals("my rabbit isn't eating");
  assert.equal(s.emergency, true);
  assert.ok(s.needs.includes('exotic-vet'));
});

test('a neighbourhood implies its borough', () => {
  assert.deepEqual(extractSignals('a pigeon in park slope').boroughs, ['brooklyn']);
  assert.deepEqual(extractSignals('I am in astoria').boroughs, ['queens']);
});

test('an accented Spanish question is understood', () => {
  const s = extractSignals('encontré un pájaro herido en Queens');
  assert.ok(s.animals.includes('bird-wild') || s.animals.includes('bird-companion'));
  assert.deepEqual(s.boroughs, ['queens']);
});

test('a question with no location says so', () => {
  assert.equal(extractSignals('I found a cat').needsLocation, true);
  assert.equal(extractSignals('I found a cat in Harlem').needsLocation, false);
});

// --- the corpus the assistant can see --------------------------------------

const corpus = JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus;

test('closed and relocated organizations are not in the corpus', () => {
  const bad = corpus.orgs.filter((o) => o.status === 'retired' || o.status === 'relocated');
  assert.deepEqual(bad, [], 'the assistant must not be able to recommend a closed organization');
});

test('every corpus record has a name and an id', () => {
  for (const o of corpus.orgs) {
    assert.ok(o.id && o.name, `bad record: ${JSON.stringify(o).slice(0, 80)}`);
  }
});

test('the prompt context stays small enough to be affordable', () => {
  const retriever = new Retriever(corpus);
  const worst = [
    'my cat was hit by a car in queens and is bleeding badly what do I do right now',
    'I found three newborn kittens with their eyes closed under a car in bushwick',
  ]
    .map((q) => {
      const r = retriever.retrieve(q, 10);
      return buildContext(r.orgs, r.guide).length;
    })
    .reduce((a, b) => Math.max(a, b));

  // Roughly four characters to a token; the whole prompt needs to stay near
  // 2,500 tokens for the free daily allocation to stretch across a day.
  assert.ok(worst < 9000, `context was ${worst} characters (about ${Math.round(worst / 4)} tokens)`);
});

/*
 * `tel:+1311` does not connect. Ten-digit numbers need the country code so
 * they dial from anywhere; civic short codes only work dialled as they are.
 * This shipped briefly: the Call button on the 311 record — the number the
 * abuse guide sends people to — could not place the call.
 */
test('a short code dials as itself, a full number gets the country code', () => {
  assert.equal(telHref('311'), 'tel:311');
  assert.equal(telHref('988'), 'tel:988');
  assert.equal(telHref('7186776700'), 'tel:+17186776700');
  assert.equal(telHref('8884264435'), 'tel:+18884264435');
});

/*
 * Six cards is a screen-size choice, not the whole answer (owner, 2026-11-15:
 * "free cat food in the Bronx" showed six of over a dozen places, with nothing
 * saying there were more). The link to the rest must follow the question's
 * real need: "free" also matches low-cost vets, and food is what was asked.
 */
test('a list question knows how many places match, for the "see all" link', () => {
  const corpus = JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus;
  const signals = extractSignals('where can I get free cat food in the Bronx');
  assert.equal(primaryNeed(signals.needs, signals.abuse), 'food-assistance');
  const count = new Retriever(corpus).countMatching('food-assistance', signals.animals, signals.boroughs);
  assert.ok(count > 6, `only ${count} places for cat food in the Bronx`);
});

/*
 * One map of help across the site (owner, 2026-11-16): the home page, Find
 * help and the assistant's starting points all use the 26 numbered guide
 * lines. Asked a guide's own name, the assistant must answer from that guide.
 * Before this, half of them landed elsewhere: "a disaster putting your pet at
 * risk" on the shelter's at-risk list, "leave an abusive home" on rehoming
 * exotic pets.
 */
test('asked a guide line by name, the assistant answers from that guide', async () => {
  const { LINES_BY_TIER } = await import('../src/data/guides.ts');
  const corpus = JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus;
  const r = new Retriever(corpus);
  const wrong: string[] = [];
  for (const t of LINES_BY_TIER) for (const l of t.lines) {
    const got = r.retrieve(l.label, 10).guide?.slug;
    if (got !== l.guide.slug) wrong.push(`${l.number} "${l.label}" -> ${got}`);
  }
  assert.deepEqual(wrong, []);
});

test('a person bitten by a wild or stray animal is told the city\'s advice: a doctor and 311', () => {
  // Owner, 2026-12-09: one line in the wildlife guide, not a guide of its own.
  const corpus = JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus;
  const r = new Retriever(corpus);
  for (const q of ['a bat bit me', 'a raccoon scratched my son', 'I was bitten by a squirrel', 'a stray cat bit me']) {
    const g = r.retrieve(q, 10).guide;
    assert.equal(g?.slug, 'found-wildlife', q);
    assert.match(g?.heading ?? '', /^If an animal bites or scratches you/, q);
    assert.match(g?.text ?? '', /doctor/, q);
    assert.match(g?.text ?? '', /311/, q);
  }
  // Someone's dog, or one's own pet, keeps its own guide.
  assert.equal(r.retrieve('a dog bit my daughter', 10).guide?.slug, 'dog-behavior-and-legal');
  assert.doesNotMatch(r.retrieve('my dog bit me', 10).guide?.heading ?? '', /^If an animal bites/);
});

test('a person bitten gets 311 as the whole answer, with no "see all"', () => {
  const corpus = JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus;
  const r = new Retriever(corpus);
  for (const q of ['a stray cat bit me', 'a bat bit me']) {
    const got = r.retrieve(q, 10);
    assert.deepEqual(got.orgs.map((o) => o.id), ['nyc-311'], q);
    assert.equal(got.complete, true, q);
  }
});

test('a building evacuated, or someone to look after a pet: somewhere for the pet meanwhile', () => {
  const corpus = JSON.parse(readFileSync('data/chat-corpus.json', 'utf8')) as Corpus;
  const r = new Retriever(corpus);
  // 2026-12-18: this went to the hurricane guide with the emergency vets and
  // poison control, and "I can pay" read as help with vet bills.
  for (const q of [
    'my building was evacuated, I need someone to take care of my two cats in Sunset Park, I can pay',
    "there was a fire in my building and I can't go home, my cats",
    'I need someone to look after my dog for two weeks',
  ]) {
    const got = r.retrieve(q, 10);
    assert.equal(got.guide?.slug, 'keep-your-pet-if-you-lose-your-home', q);
    assert.match(got.guide?.heading ?? '', /^Somewhere safe for your pet/, q);
    assert.equal(got.orgs[0]?.id, 'animal-haven-community-engagement', q);
    assert.ok(!got.orgs.some((o) => /poison|ambuvet|bluepearl/i.test(o.id)), q);
  }
  // A declared evacuation is still the disaster guide.
  assert.equal(r.retrieve('hurricane evacuation with my dog', 10).guide?.slug, 'pets-in-a-disaster');
});
