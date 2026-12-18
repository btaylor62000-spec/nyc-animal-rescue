/**
 * Reads a question as Find help's three tick-boxes: a kind of help, the
 * animals it names, and a place.
 *
 * Owner, 2026-11-17: "each search for the same topic must yield the exact
 * same results regardless of how it was searched". Find help's search box
 * used to match words ("borrow a trap" found 92 places; the "Borrow a trap"
 * box has 4) and the assistant had its own reading. Both now ask this file,
 * then show exactly what Find help shows with those boxes ticked.
 * scripts/dev/consistency-audit.ts asks every kind of help, with every
 * animal and place, through every door and compares.
 *
 * No data imports: Find help runs this in the browser.
 */
import { placeIn } from './area.ts';

export interface Understood {
  /** The kind of help (a Find help need), or null when the words name none. */
  need: string | null;
  /** Animals the question names. "Pet" alone names none, which means every animal. */
  animals: string[];
  zip: string | null;
  boroughs: string[];
}

/*
 * Kinds of help, most specific first: the first that matches wins. Names of a
 * service ("poison control", "emergency vet", "borrow a trap") come before
 * situations ("my cat ate something", "a hurt bird"), so someone who asks for
 * a thing by name gets that thing.
 */
/*
 * Someone who needs their pet looked after for a while (2026-12-18: "my
 * building was evacuated, I need someone to take care of my two cats in
 * Sunset Park, I can pay"). Read as boarding, ahead of the rules below:
 * "pay" otherwise made it a vet-bills question, and "evacuated" a hurricane.
 */
export const DISPLACED_RE = /\b(building|apartment|home|house|place)\b.{0,30}\b(evacuat\w*|vacated|condemned|on fire|burn(ed|t|ing)|flooded)\b|\bvacate order\b|\bdisplaced\b|\b(fire|flood) (in|at) (my|our) (building|apartment|home|house)\b|\b(can.?t|cannot) (go|get) (back )?(home|into my (building|apartment))\b/i;
export const TEMP_CARE_RE = /\b(someone|somebody|anyone|a person|who can|a place|somewhere)\b.{0,30}\b(take care of|look after|care for|watch|mind|hold|house)\b.{0,25}\b(pets?|cats?|kittens?|dogs?|pupp(y|ies)|animals?|rabbits?|bunn(y|ies)|guinea pigs?|hamsters?|ferrets?|parrots?|birds?|turtles?|tortoises?|lizards?|snakes?|frogs?|fish|chickens?|goats?|horses?|tarantulas?)\b/i;

// Animals people keep, by name; "bird" alone is wild unless it is a parrot.
const KEPT_WORDS = String.raw`cats?|kitt(en|ens|y)|dogs?|pupp(y|ies)|rabbits?|bunn(y|ies)|guinea pigs?|hamsters?|ferrets?|parrots?|budgies?|cockatiels?|parakeets?|turtles?|tortoises?|lizards?|snakes?|chickens?|goats?`;
// Animals someone might keep, find or need help with. Wild animals are sent to
// the wildlife rehabbers after reading (understand(), below).
const PET_WORDS = String.raw`cats?|kitt(en|ens|y|ies)|dogs?|pupp(y|ies)|pups?|rabbits?|bunn(y|ies)|guinea pigs?|hamsters?|gerbils?|ferrets?|chinchillas?|rats?|mice|parrots?|budgies?|cockatiels?|parakeets?|birds?|turtles?|tortoises?|lizards?|snakes?|geckos?|iguanas?|bearded dragons?|frogs?|toads?|fish|goldfish|chickens?|roosters?|hens?|ducks?|goats?|pigs?|horses?|pon(y|ies)|tarantulas?|pets?|animals?`;
const FOUND_TAKE_RE = new RegExp(
  String.raw`^(?!.*\b(hurt|injur\w*|bleed\w*|hit by|sick|limp\w*|dying|not breathing)\b).*\b(found|find|picked up|took in|taken in|caught|rescued|have)\b.{0,40}\b(${PET_WORDS})\b.*\b(where (can|do|should|could) (i|we) (take|bring|drop)|who (will|can|would|could) take|take (it|him|her|them) in|(a|any|local) rescues?|rescue groups?|no[- ]kill|shelters?|(a|new) home for (it|him|her|them)|find (it|him|her|them) a( new)? home|can.?t keep (it|him|her|them))\b`,
  'i',
);
const RESCUE_RE = new RegExp(
  String.raw`\brescues\b|\b(is there|are there|any|find) (a |any )?rescues?\b|\brescue (groups?|organi[sz]ations?|orgs?|cent(er|re)s?|near|in|on|around|for (${PET_WORDS}|my|a|an|this))\b|\b(${PET_WORDS}|local|borough|small|foster) rescues?\b|\bno[- ]kill\b|\b(?<!(outdoor|winter|feral|insulated|diy|build an?) )(${PET_WORDS}) shelters?\b|\b(?<!(homeless|dhs|city|family|women.?s|men.?s|violence|dv|winter|outdoor|feral|cat) )shelters? (near|in) \w+`,
  'i',
);

const NEED_RULES: Array<[string, RegExp]> = [
  // Asked for by name.
  ['boarding', new RegExp(`${TEMP_CARE_RE.source}|(${DISPLACED_RE.source}).*\\b(pets?|cats?|kittens?|dogs?|pupp(y|ies)|animals?)\\b`, 'i')],
  ['poison-control', /\bpoison (control|hotline|helpline|line)\b|\bapcc\b/i],
  ['emergency-vet', /\b(emergency|e\.?r\.?|24[- ]?hour|urgent care) (vet|vets|animal hospital|hospital|clinic|room)\b|\bemergency vets?\b|\banimal hospital\b/i],
  ['exotic-vet', /\b(exotic|avian|bird|rabbit|reptile) vets?\b|\bexotics vet\b/i],
  ['wildlife-rehab', /\bwildlife (rehab\w*|rescue\w*|cent(er|re))\b|\brehabber\w*\b|\bwildlife rehabilitat\w*\b/i],
  ['trap-bank', /\b(borrow|rent|loan|lend|get|need)( \w+)? (a |some )?(humane )?traps?\b|\btrap ?banks?\b|\bhumane traps?\b/i],
  ['domestic-violence', /\b(domestic violence|abusive (home|partner|relationship|husband|wife|boyfriend|girlfriend)|leav\w* (an )?abus\w*|fleeing|my abuser|(husband|wife|partner|boyfriend|girlfriend) is abusive|(husband|wife|partner|boyfriend|girlfriend|ex) (hurts|hits|beats|threatens|abuses) me)\b/i],
  // Someone harming an animal is a report, whatever the animal ("a man
  // kicking pigeons" is not a wildlife rescue), and so is a business keeping
  // animals badly.
  // Someone selling, killing or trapping wildlife is a crime to report (the
  // federal tip line), not a wildlife rescue (owner, 2026-12-09).
  ['report-cruelty', /\bwildlife (crime|traffick\w*)\b|\bpoach\w*\b|\b(report\w*|tip line)\b.*\b(sell\w*|kill\w*|shoot\w*|traffick\w*|smuggl\w*)\b/i],
  ['report-cruelty', /\b(report\w*|tip line|complain\w*)\b.*\b(cruel\w*|abus\w*|neglect\w*|fighting|mistreat\w*|filthy|dirty|cages?)\b|\b(cruelty|animal abuse|animal neglect|dog ?fighting|cock ?fighting|kick(ing|ed|s)|beat(ing|s)? (his|her|their|a|the|my)|tortur\w*|starving (his|her|their|a|the)|abus(e|es|ed|ing) (his|her|their|a|an|the)|chained up|scam\w*|puppy mill)\b|\b(pet (store|shop)|breeder)\b.*\b(complain\w*|report\w*|filthy|dirty|sick|cages?)\b/i],
  ['retrovirus', /\b(fiv|felv)\b/i],
  ['neonatal', /\b(newborn|neonat\w*|bottle[- ]?(baby|babies|feed\w*)|nursing (kittens|mother)|pregnant (cat|stray)|kittens? (outside|in my yard|found|alone)|found (some |a litter of )?kittens?)\b/i],
  ['working-cat', /\b(working|barn) cats?\b/i],
  ['licensing', /\b(dog )?licen[cs]\w*\b/i],
  ['microchip', /\bmicro ?chip\w*\b|\bchip (scan|check)\w*\b|\bscan\w*\b.{0,30}\bfor (a )?chip\b|\bscan\w* (for )?(a )?chip\b/i],
  ['colony-care', /\b(cat )?colon(y|ies)\b|\bferal colon\w*\b|\bcolony care\b/i],
  // A class about TNR is a class (Neighborhood Cats' certification workshop).
  ['education', /\b(tnr|trapping|trap[- ]neuter[- ]return) (workshops?|class(es)?|certification|courses?|training)\b/i],
  ['tnr', /\btnr\b|\btrap[- ]neuter[- ]return\b|\bcommunity cats?\b|\bferal cats?\b|(?<!found an? )\bstray cats? (living|lives|under|in (my|our|the) (yard|garden|backyard|building)|outside|keeps|that keeps)\b/i],
  ['spay-neuter', new RegExp(String.raw`\bspay\w*\b|\bneuter\w*\b|\bfix(ed)? my (${PET_WORDS})\b`, 'i')],
  // "Affordable vet clinic" is a clinic, not help paying a bill.
  ['low-cost-vet', /\b(low[- ]?cost|cheap|affordable|free|discount\w*|sliding scale) (vets?|clinics?|vet care|vet clinics?|veterinar\w*|vaccin\w*|shots)\b/i],
  ['financial-aid', /\b(help )?(pay|paying|afford\w*|can.?t afford|cover)\b.*\b(vet|bill|bills|surgery|treatment|care)\b|\bvet bills?\b|\b(grant|fund)s? for\b/i],
  ['food-assistance', /\b(pet |cat |dog )?food\b|\bkibble\b|\bpantr(y|ies)\b|\bfeed my\b/i],
  ['low-cost-vet', /\b(low[- ]?cost|cheap|affordable|free|discount\w*|sliding scale) (vet|vets|clinic|clinics|vet care|vaccin\w*|shots)\b|\blow[- ]?cost\b/i],
  ['medical-special-needs', /\bspecial (medical )?needs\b|\bmedical needs\b|\bdisabled\b|\b(three|3)[- ]legged\b|\bblind (cat|dog)\b/i],
  ['senior', new RegExp(String.raw`\b(senior|elderly|old|older|geriatric) (${PET_WORDS})\b|\bsenior\b`, 'i')],
  ['breed-specific', /\bbreed[- ]?(specific )?rescues?\b|\bbreed[- ]specific (dog |cat )?rescues?\b|\b(pit ?bull|bully|husky|shepherd|chihuahua|rottweiler|doberman|poodle|beagle|pug|corso|mastiff|greyhound|boxer|golden retriever|lab) rescues?\b/i],
  ['behavior-training', /\b(train\w*|behavio\w*|bit(ing|es) people|aggress\w*|reactiv\w*|barking|litter box|scratch\w* (furniture|everything))\b/i],
  // Found a cat or dog and asking who will take it (owner, 2026-12-18: "I
  // found a friendly cat in Queens, where can I take it" fell through to a
  // word search of three places). The answer is the rescue groups; the
  // found-pet guide's own steps (a chip, flyers, a found report) come first
  // on the guide. Hurt or sick is an emergency, read further down.
  ['rescue', FOUND_TAKE_RE],
  // A found pet that is hurt is an emergency first, whatever else is asked.
  ['emergency-vet', new RegExp(String.raw`\b(found|stray)\b.*\b(${KEPT_WORDS})\b.*\b(hurt|injur\w*|bleed\w*|hit by (a )?(car|bike|truck|bus)|limp\w*|not breathing|dying|can.?t (walk|stand))\b|\b(hurt|injured|bleeding|sick) (stray )?(${KEPT_WORDS})\b`, 'i')],
  ['lost-found', /\b(lost|missing|ran away|run away|found (a|an|this|the) (?!(\w+ )?(wild|baby)\b)(\w+ ){0,2}(dog|cat|kitty|pet|rabbit|bunny|parrot|puppy|guinea pig|hamster|ferret|turtle|tortoise|lizard|snake|chicken)|found a (stray )?bird\b(?!.*\b(hurt|injur\w*|bleed\w*|sick)\b)|stray (dog|cat))\b/i],
  ['surrender', /\b(give up|giving up|surrender\w*|rehom\w*|(can.?t|cannot|can no longer|no longer able to|unable to) (keep|care for)|new home for|find (a|my) (\w+ ){1,2}a (new )?home)\b/i],
  // "Legal help with my dog" is legal help (audit 2026-12), not owner support.
  ['owner-support', new RegExp(String.raw`\b(help keep\w*|keep my (${PET_WORDS})|keeping (my|your) (${PET_WORDS})|(?<!legal )help with my (pet|cat|dog))\b`, 'i')],
  ['foster', /\bfoster\w*\b/i],
  ['adoption', /\badopt\w*\b/i],
  ['boarding', /\b(board\w*|pet ?sit\w*|sitters?|kennel\w*|temporary care|somewhere (for|to keep) my|where can my (pet|cat|dog) stay)\b/i],
  ['sanctuary', /\bsanctuar(y|ies)\b/i],
  ['transport', /\b(transport\w*|pet taxi|ride to the vet|ambulance|get (my|the) (pet|cat|dog) to)\b/i],
  ['legal', /\b(legal|lawyer|attorney|court|landlord|lease|evict\w*|no pets? (rule|clause|policy))\b/i],
  ['education', /\b(humane )?educat\w*\b|\b(class|classes|workshop\w*)\b/i],
  ['advocacy', /\badvoca\w*\b|\bat[- ]risk list\b|\bnew hope\b|\bkill list\b|\bdeath row\b/i],
  ['pet-loss', /\b(pet loss|grief|griev\w*|bereave\w*|passed away|my (pet|cat|dog) died)\b/i],
  ['referral', /\breferral\w*\b/i],
  // Situations, when no service is named.
  ['wildlife-rehab', /\b(wild (animal|bird)s?|wildlife|squirrel\w*|raccoon\w*|opossum\w*|possum\w*|skunk\w*|deer|fox(es)?|coyote\w*|bats?|seal\w*|sea turtle\w*|whale\w*|dolphin\w*|pigeon\w*|sparrow\w*|hawk\w*|owl\w*|robin\w*|fledgl\w*|baby birds?|nestling\w*|injured birds?|hurt birds?|birds? (that is |is |was )?(hurt|injured)|birds? (hit|that hit|hit our|on the (ground|sidewalk|pavement)))\b/i],
  ['poison-control', /\b(poison\w*|toxic|swallow\w*|ingest\w*|ate (a |an |some |my |the )?\w+|eaten|lil(y|ies)|antifreeze|chocolate|xylitol|rat bait|rodenticide)\b/i],
  ['emergency-vet', /\b(emergency|hit by (a )?(car|bike|truck|bus)|bleed\w*|seizure\w*|collaps\w*|can.?t (breathe|walk|stand)|not breathing|broken (leg|bone)|hurt|injur\w*|very (sick|ill)|dying|attack\w*|bitten|vomit\w*)\b/i],
  ['exotic-vet', /\b(rabbit|bunny|parrot|cockatiel|budgie|guinea pig|hamster|ferret|turtle|tortoise|lizard|snake|bearded dragon)\b.*\b(sick|ill|not eating|hurt|vet)\b/i],
  ['exotic-vet', /\bvets? for (my|a|the|our) (rabbit|bunny|parrot|bird|cockatiel|budgie|guinea pig|hamster|ferret|turtle|tortoise|lizard|snake|bearded dragon)\b/i],
  // Rescue groups by name, after the situations, so "a rescue for a hurt
  // pigeon" stays a wildlife question and "where can I take my injured dog"
  // an emergency. Not the verb ("how do I rescue a cat from a tree").
  ['rescue', RESCUE_RE],
  // Last (audit 2026-12): "who do I call" says nothing about what happened.
  // It used to come before the situations, so "my dog ate rat poison, who do
  // I call?" got the general referral list (311, the Better Business Bureau)
  // instead of poison control.
  ['referral', /\bwho (do|should) i call\b|\bwhere do i start\b/i],
];

/*
 * Animals by the words that name them. "Pet" names none. A bird is a pet
 * bird when the question says so (a parrot, "my bird"), otherwise wild.
 */
const ANIMAL_RULES: Array<[string, RegExp]> = [
  ['cat', /\b(cats?|kitt(en|ens|y|ies)|feline\w*)\b/i],
  ['dog', /\b(dogs?|pupp(y|ies)|pups?|canine\w*)\b/i],
  ['rabbit', /\b(rabbits?|bunn(y|ies))\b/i],
  ['small-mammal', /\b(guinea pigs?|hamsters?|gerbils?|ferrets?|chinchillas?|pet rats?|mice|hedgehogs?)\b/i],
  ['bird-companion', /\b(parrots?|budgies?|cockatiels?|parakeets?|lovebirds?|canar(y|ies)|finch(es)?|pet birds?|my birds?)\b/i],
  ['bird-wild', /\b(wild birds?|sparrows?|hawks?|owls?|robins?|gulls?|herons?|songbirds?|fledgl\w*|nestlings?|baby birds?)\b/i],
  ['pigeon', /\b(pigeons?|doves?)\b/i],
  ['reptile', /\b(reptiles?|turtles?|tortoises?|sliders?|snakes?|lizards?|geckos?|iguanas?|bearded dragons?)\b/i],
  ['amphibian', /\b(frogs?|toads?|salamanders?|axolotls?|amphibians?)\b/i],
  ['fish', /\b(fish|goldfish|bettas?)\b/i],
  ['farm', /\b(chickens?|roosters?|hens?|goats?|(?<!guinea )pigs?|sheep|cows?|farm animals?)\b/i],
  ['equine', /\b(horses?|pon(y|ies)|donkeys?)\b/i],
  ['wildlife', /\b(squirrels?|raccoons?|opossums?|possums?|skunks?|deer|fox(es)?|coyotes?|bats?|wild animals?|wildlife)\b/i],
  ['marine', /\b(seals?|whales?|dolphins?|sea turtles?)\b/i],
  ['invertebrate', /\b(tarantulas?|spiders?|insects?|snails?|crabs?|invertebrates?)\b/i],
];

/** A bare "bird" with no other word: wild, unless the question says it is a pet. */
const BARE_BIRD = /\bbirds?\b/i;

/*
 * A person bitten or scratched by an animal that is not their own pet. That is
 * not a kind of animal help: the answer is 311 and one line in the city Health
 * Department's words (see a doctor, report it), in the wildlife guide's "If an
 * animal bites or scratches you" section (owner, 2026-12-09: a line, not a
 * guide; no medical advice). Find help's search box and the assistant both use
 * this, so both show 311 and that section. Someone's dog biting a person has
 * its own reporting rules, in the dog guide, so dogs are left out unless stray.
 * "Stray" used to make "a stray cat bit me" a question about TNR.
 */
const PERSON_BITTEN_RE = /\b(bit|bites|bitten|scratched)\s+(me|us|him|her|my (son|daughter|child|kid|baby|husband|wife|partner|friend|mom|dad|mother|father|brother|sister))\b|\b(i|we|he|she|they|my \w+) (was|were|got|have been|has been) (bitten|scratched)\b/i;
const OWN_PET_RE = /\bmy (own )?(dog|cat|pet|puppy|kitten|rabbit|bunny|parrot|bird|ferret|hamster)\b/i;
export function personBitten(question: string): boolean {
  const q = question.replace(/[’']/g, "'");
  return PERSON_BITTEN_RE.test(q) && !OWN_PET_RE.test(q) && !(/\bdogs?\b/i.test(q) && !/\bstray\b/i.test(q));
}
/** What answers a person bitten: 311 (the Health Department takes the report). */
export const BITTEN_ANSWER = ['nyc-311'];

/*
 * Spanish and common misspellings, turned into the English the rules read
 * (2026-12-18: "veterinario de emergencia" and "emergancy vet" fell through to
 * a word search). New York has more than two million Spanish speakers; the
 * assistant can answer in Spanish, and Find help should read the same
 * question the same way. Longer phrases first. Accents are folded before this
 * table is read, so "perdí" is "perdi".
 */
const PLAIN_WORDS: Array<[RegExp, string]> = [
  [/\bveterinari[oa]s? de (emergencia|urgencias?)\b/g, 'emergency vet'],
  [/\b(emergencia|urgencia)\b/g, 'emergency'],
  [/\bveterinari[oa]s? (barat[oa]s?|economic[oa]s?|gratis|de bajo costo)\b/g, 'cheap vet'],
  [/\bno puedo pagar (el |al |la )?(veterinari[oa]|cuenta del veterinario)\b/g, "can't afford the vet"],
  [/\bno puedo (quedarme con|cuidar a|mantener a)\b/g, "I can't keep"],
  [/\b(dar|entregar) (en adopcion )?a mi\b/g, 'give up my'],
  [/\b(veneno|envenenad[oa]|envenen\w*)\b/g, 'poison'],
  [/\bcomio\b/g, 'ate'],
  [/\b(perdi|se me perdio|se perdio|perdio|perdid[oa])\b/g, 'lost'],
  [/\bencontre\b/g, 'found'],
  [/\bherid[oa]\b/g, 'injured'],
  [/\b(esterilizar|castrar|esterilizacion|castracion)\b/g, 'spay'],
  [/\badoptar\b/g, 'adopt'],
  [/\brescates? de\b/g, 'rescues for'],
  [/\brescates?\b/g, 'rescue'],
  [/\brefugios?( de animales)?\b/g, 'animal shelter'],
  [/\bcomida( para)?\b/g, 'food for'],
  [/\b(gat[oa]s?|gatit[oa]s?|michis?)\b/g, 'cat'],
  [/\b(perr[oa]s?|perrit[oa]s?|cachorr[oa]s?)\b/g, 'dog'],
  [/\b(conej[oa]s?|conejit[oa]s?)\b/g, 'rabbit'],
  [/\b(palomas?)\b/g, 'pigeon'],
  [/\b(pajar[oa]s?|aves?)\b/g, 'bird'],
  [/\b(tortugas?)\b/g, 'turtle'],
  [/\bveterinari[oa]s?\b/g, 'vet'],
  [/\b(mis?|tus?)\b/g, 'my'],
  [/\b(un|una)\b/g, 'a'],
  [/\ben\b/g, 'in'],
  // Misspellings people make in a hurry.
  [/\b(emergancy|emergeny|emergncy|emergecy|emergancey|emergenc)\b/g, 'emergency'],
  [/\b(resuce|rescure|recsue|rescu)\b/g, 'rescue'],
  [/\b(nueter\w*|nuter\w*)\b/g, 'neuter'],
  [/\b(spey\w*|spayd)\b/g, 'spay'],
  [/\b(vetrinarian|veterinarion|vetinarian|vetenarian)\b/g, 'vet'],
  [/\b(posion\w*|poisen\w*)\b/g, 'poison'],
];
export function plainQuestion(question: string): string {
  let q = question.replace(/[’']/g, "'").normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  for (const [re, to] of PLAIN_WORDS) q = q.replace(re, to);
  return q;
}

export function understand(question: string): Understood {
  const q = plainQuestion(question);
  let need = personBitten(q) ? null : NEED_RULES.find(([, re]) => re.test(q))?.[0] ?? null;
  // "Wildlife rehabber" names a service, not an animal: the reader's own
  // animal words decide (a rehabber for a pigeon is the pigeon list).
  const forAnimals = q.replace(/\bwildlife (rehab\w*|rehabilitat\w*|rescue\w*|cent(er|re)s?)\b/gi, '');
  const animals = ANIMAL_RULES.filter(([, re]) => re.test(forAnimals)).map(([a]) => a);
  if (BARE_BIRD.test(forAnimals) && !animals.some((a) => a === 'bird-companion' || a === 'bird-wild' || a === 'pigeon')) animals.push('bird-wild');
  // "Sea turtle" is marine, not a pet reptile.
  if (animals.includes('marine') && /sea turtles?/i.test(q)) animals.splice(animals.indexOf('reptile') >>> 0, animals.includes('reptile') ? 1 : 0);
  // "Pigeon rescues", "a rescue for a squirrel": wild animals go to the
  // wildlife rehabbers, not to rescue groups that adopt out pets.
  const WILD = ['bird-wild', 'pigeon', 'wildlife', 'marine'];
  if (need === 'rescue' && animals.length && animals.every((a) => WILD.includes(a))) need = 'wildlife-rehab';
  // Some kinds of help name their animal: kittens, a cat colony, dog training.
  const inherent: Record<string, string> = { neonatal: 'cat', 'colony-care': 'cat', retrovirus: 'cat', 'working-cat': 'cat', licensing: 'dog' };
  if (need && inherent[need] && !animals.includes(inherent[need]!)) animals.push(inherent[need]!);
  const place = placeIn(q);
  return { need, animals: [...new Set(animals)], zip: place.zip, boroughs: place.boroughs };
}
