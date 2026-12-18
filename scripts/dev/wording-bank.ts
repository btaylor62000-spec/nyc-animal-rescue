/**
 * Everyday ways of asking for each kind of help, for tests/wording-bank.test.ts.
 *
 * Owner, 2026-12-18: someone asked for "cat rescues in Queens" for a friendly
 * cat they had found, and Makin' Biscuits, a Queens cat rescue, was in no list
 * they could reach. The 7,008 questions in tests/one-answer.test.ts all used
 * one wording per kind of help, written by us, so they passed while the way
 * people really ask fell through to a word search. This is the wider net:
 * several wordings per kind of help, the words people type rather than the
 * names of the tick-boxes, some Spanish and some common misspellings.
 *
 * In a wording, {a} is one animal ("cat"), {as} several ("cats") and {p} the
 * place (" in Queens", or nothing). A wording with an animal is asked for
 * every animal some listed place gives that kind of help to, unless `pets`
 * limits it to animals people keep (a dog hit by a car is an emergency; a
 * squirrel hit by a car is a wildlife question, rightly).
 *
 * Add a wording whenever a real question is misread, and fix the reader
 * (src/data/understand.ts) until the test passes.
 */
export interface Wording { q: string; pets?: boolean }

export const WORDINGS: Record<string, Array<string | Wording>> = {
  'emergency-vet': [
    'emergency vet for my {a}{p}',
    'where is the nearest emergency vet{p}',
    '24 hour vet{p}',
    'animal hospital open now{p}',
    { q: 'my {a} was hit by a car{p}', pets: true },
    { q: 'my {a} is bleeding and I need help{p}', pets: true },
    { q: 'my {a} cant breathe{p}', pets: true },
    { q: 'I found an injured {a}{p}, where can I take it', pets: true },
    { q: 'my {a} is having a seizure{p}', pets: true },
    'emergancy vet{p}',
    'veterinario de emergencia{p}',
  ],
  'poison-control': [
    'poison control for my {a}',
    { q: 'my {a} ate chocolate{p}', pets: true },
    { q: 'my {a} ate a lily{p}', pets: true },
    { q: 'my {a} swallowed rat poison{p}', pets: true },
    'pet poison hotline',
    { q: 'mi {a} comió veneno{p}', pets: true },
  ],
  'wildlife-rehab': [
    'wildlife rehabber{p}',
    'I found a baby squirrel{p}',
    'there is an injured pigeon{p}',
    'a bird hit our window{p}',
    'found a baby bird on the sidewalk{p}',
    'raccoon that looks sick{p}',
    'pigeon rescue{p}',
    'a hurt hawk{p}',
    'encontré un pájaro herido{p}',
    'encontre una paloma herida{p}',
  ],
  adoption: [
    'adopt a {a}{p}',
    'I want to adopt a {a}{p}',
    'where can I adopt {as}{p}',
    '{a} adoption{p}',
    'quiero adoptar un {a}{p}',
  ],
  surrender: [
    'I have to give up my {a}{p}',
    { q: 'I can no longer keep my {a}{p}', pets: true },
    'rehome my {a}{p}',
    'who will take my {a}, I cant keep him{p}',
    'surrender a {a}{p}',
    'I need to find my {a} a new home{p}',
    'no puedo quedarme con mi {a}{p}',
  ],
  foster: [
    'foster a {a}{p}',
    'I want to foster {as}{p}',
    'fostering {as}{p}',
  ],
  // The owner's own case, 2026-12-18.
  rescue: [
    { q: '{a} rescues{p}', pets: true },
    { q: '{a} rescue groups{p}', pets: true },
    { q: 'rescue group for my {a}{p}', pets: true },
    'no kill shelter{p}',
    'animal shelters{p}',
    { q: '{a} shelter{p}', pets: true },
    { q: 'I found a friendly {a}{p}, where can I take it?', pets: true },
    { q: 'found a stray {a}{p}, who will take it', pets: true },
    { q: 'is there a rescue{p} for a {a} I found', pets: true },
    { q: 'I took in a stray {a}{p} but I cant keep it, any rescues?', pets: true },
    'rescate de {as}{p}',
  ],
  tnr: [
    'TNR help{p}',
    'trap neuter return{p}',
    'feral cats in my yard{p}',
    'community cats{p}',
    'stray cats living in my backyard{p}',
  ],
  'colony-care': ['help with a cat colony{p}', 'I feed a feral colony{p}', 'colony care{p}'],
  'trap-bank': ['borrow a trap{p}', 'where can I rent a humane trap{p}', 'trap bank{p}', 'I need a trap{p}'],
  'spay-neuter': [
    'spay my {a}{p}',
    'where can I get my {a} neutered{p}',
    'low cost spay neuter for {as}{p}',
    { q: 'fix my {a}{p}', pets: true },
    'esterilizar mi {a}{p}',
  ],
  'low-cost-vet': [
    'low cost vet for my {a}{p}',
    'cheap vet{p}',
    'affordable vet clinic{p}',
    'free vet care{p}',
    'veterinario barato{p}',
  ],
  'exotic-vet': [
    'exotic vet{p}',
    'vet for my rabbit{p}',
    'my parrot is sick{p}',
    'avian vet{p}',
    'reptile vet{p}',
    'my guinea pig is not eating{p}',
  ],
  neonatal: [
    'newborn kittens{p}',
    'I found kittens outside{p}',
    'bottle baby kittens{p}',
    'a pregnant stray cat{p}',
    'found a litter of kittens{p}',
  ],
  'medical-special-needs': ['rescue for a {a} with special needs{p}', 'my {a} is disabled{p}', 'special needs {a}{p}'],
  senior: ['senior {a} rescue{p}', 'rescue that takes senior {as}{p}', { q: 'help for my elderly {a}{p}', pets: true }],
  retrovirus: ['FIV positive cat{p}', 'FeLV cat rescue{p}', 'my cat has FIV{p}'],
  'lost-found': [
    'I lost my {a}{p}',
    'my {a} is missing{p}',
    'lost {a}{p}',
    'my {a} ran away{p}',
    { q: 'I found a friendly {a}{p}', pets: true },
    { q: 'found a stray {a}{p}', pets: true },
    'perdí mi {a}{p}',
  ],
  microchip: ['microchip scan{p}', { q: 'where can I scan a {a} for a chip{p}', pets: true }, 'microchip my {a}{p}'],
  'behavior-training': [
    { q: 'help training my {a}{p}', pets: true },
    'dog training help{p}',
    'my dog is aggressive{p}',
    'my dog bites people{p}',
    'my cat pees outside the litter box{p}',
    'trainer for my reactive dog{p}',
  ],
  'financial-aid': [
    'help paying vet bills{p}',
    'I cant afford my vet bill{p}',
    'I cant afford surgery for my {a}{p}',
    'grants for vet care{p}',
    'no puedo pagar el veterinario{p}',
  ],
  'food-assistance': [
    'free pet food{p}',
    'free {a} food{p}',
    'pet food pantry{p}',
    'I cant afford to feed my {a}{p}',
    'comida para mi {a}{p}',
  ],
  'owner-support': ['help keeping my {a}{p}', { q: 'I want to keep my {a} but I need help{p}', pets: true }],
  boarding: [
    'pet boarding{p}',
    'pet sitter{p}',
    { q: 'someone to look after my {a}{p}', pets: true },
    { q: 'my building was evacuated and I need someone to take care of my {as}{p}', pets: true },
    'kennel for my {a}{p}',
  ],
  sanctuary: ['animal sanctuary{p}', 'sanctuary for a {a}{p}'],
  'working-cat': ['working cat program{p}', 'barn cats{p}'],
  transport: ['pet transport{p}', 'pet taxi{p}', 'pet ambulance{p}'],
  legal: ['legal help for my {a}{p}', 'my landlord says no pets{p}', 'lawyer for a pet custody case{p}', 'I am being evicted because of my {a}{p}'],
  'breed-specific': ['breed rescue{p}', 'pit bull rescue{p}', 'husky rescue{p}', 'breed specific dog rescue{p}'],
  education: ['humane education{p}', 'classes for kids about animals{p}', 'TNR workshop{p}'],
  advocacy: ['animal advocacy{p}', 'the at risk list{p}', 'ACC New Hope list{p}'],
  licensing: ['dog license{p}', 'how do I license my dog{p}'],
  'pet-loss': ['pet loss support{p}', 'my {a} died and I am grieving{p}', 'pet grief support group{p}'],
  referral: ['referral hotline{p}', 'who do I call{p}', 'where do I start{p}'],
  'report-cruelty': [
    'report animal cruelty{p}',
    'my neighbor is abusing his {a}{p}',
    'a man kicking a {a}{p}',
    'report a puppy mill{p}',
    'report neglect of a {a}{p}',
    'dogfighting{p}',
  ],
  'domestic-violence': ['leaving an abusive partner with my {a}{p}', 'domestic violence shelter that takes pets{p}', 'my husband is abusive and I need to take my {a}{p}'],
};

/** Plurals for {as}. */
export const PLURAL: Record<string, string> = {
  cat: 'cats', dog: 'dogs', rabbit: 'rabbits', 'guinea pig': 'guinea pigs', parrot: 'parrots', 'wild bird': 'wild birds',
  pigeon: 'pigeons', turtle: 'turtles', frog: 'frogs', fish: 'fish', chicken: 'chickens', horse: 'horses', squirrel: 'squirrels',
  seal: 'seals', tarantula: 'tarantulas', gato: 'gatos', perro: 'perros', conejo: 'conejos',
};

/** Spanish words for {a} in a Spanish wording. */
export const SPANISH: Record<string, string> = { cat: 'gato', dog: 'perro', rabbit: 'conejo' };

/** Places, each as words and what Find help should read from them. */
export const BANK_PLACES: Array<{ words: string; boroughs: string[]; zip: string | null }> = [
  { words: '', boroughs: [], zip: null },
  { words: ' in Queens', boroughs: ['queens'], zip: null },
  { words: ' in the Bronx', boroughs: ['bronx'], zip: null },
  { words: ' in Brooklyn', boroughs: ['brooklyn'], zip: null },
  { words: ' in Manhattan', boroughs: ['manhattan'], zip: null },
  { words: ' on Staten Island', boroughs: ['staten-island'], zip: null },
  { words: ' in Astoria', boroughs: ['queens'], zip: null },
  { words: ' near 11226', boroughs: [], zip: '11226' },
];
