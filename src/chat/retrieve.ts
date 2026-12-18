/**
 * Retrieval for the chat assistant.
 *
 * Runs in the Workers runtime, so it uses no Node APIs. It reuses the same
 * MiniSearch configuration as the site's search box, so a resource someone can
 * find by typing in the directory is a resource the assistant can find too.
 *
 * On top of free-text search it extracts three signals from the question --
 * which animal, what is needed, and where -- because those change the answer
 * more than wording does. A question that mentions Brooklyn should not be
 * answered with a Staten Island clinic.
 */
import { servesBoroughs, servesZip } from '../data/area.ts';
import { compareListing, lastResort, leadFor, matchesTopic, type Lead } from '../data/topics.ts';
import { understand, plainQuestion, personBitten, BITTEN_ANSWER, DISPLACED_RE, TEMP_CARE_RE } from '../data/understand.ts';
import MiniSearch from 'minisearch';
import { MINISEARCH_OPTIONS, processQuery, runSearch, type SearchRecordLike } from '../data/search.ts';
import { ANIMAL_SYNONYMS, NEED_SYNONYMS, SPANISH_ANIMALS, SPANISH_NEEDS } from '../data/synonyms.ts';
import { boroughsIn, zipToBorough } from '../data/geo.ts';
import { distanceBand, distanceMiles, takesEmergencies, type Origin } from '../data/rank.ts';
import { openState } from '../data/schedule.ts';
import { zipOrigin } from '../data/zip-centres.ts';
import type { CorpusGuide, CorpusOrg } from '../../scripts/import/corpus.ts';
import { minutesFrom, nearestZip, type DriveTable } from '../data/drive.ts';

/** A list at the foot of a guide: the places it shows, and its directory link. */
export interface CorpusTopic {
  key: string;
  guide: string;
  heading: string;
  need: string | null;
  ids: string[];
  /** Places that lead the list, in order (guide-listings.ts `lead`). */
  lead?: string[];
  /** The list Find help opens for this guide. */
  main?: boolean;
  /**
   * The list is a need (and animals) the directory's filter panel can say:
   * true of every list except fixed ones and those with places that lead.
   */
  filterable?: boolean;
  href: string;
}

export interface Corpus {
  orgs: CorpusOrg[];
  guides: CorpusGuide[];
  /** Every list at the foot of a guide (src/data/guide-listings.ts). */
  topics?: CorpusTopic[];
  /** Places that lead a need's list (guide-listings.ts LEADS), as in Find help. */
  leads?: Lead[];
  /** Where each listed place is, for the directory's borough and zip rule. */
  areas?: Record<string, { boroughs: string[]; citywide: boolean; zips: string[]; needs?: string[]; animals?: string[] }>;
  /** New York City zip code centres, for a zip written in the question. */
  zipCentres?: Record<string, [number, number]>;
  /** Driving times to emergency vets by zip (src/data/drive.ts). */
  driveTimes?: DriveTable;
}

/** Where the reader is and what time it is, when known. */
export interface RetrieveContext {
  origin?: Origin | null;
  now?: Date;
  /** Minutes by car from the reader's zip to each emergency vet. */
  drive?: Map<string, number> | null;
}

export interface Signals {
  animals: string[];
  needs: string[];
  boroughs: string[];
  zips: string[];
  /** The question describes an animal in immediate danger. */
  emergency: boolean;
  /** Hurt or ill, not only poisoned. */
  injured: boolean;
  /**
   * The question is about someone harming or neglecting an animal, rather than
   * an animal needing care. It routes somewhere completely different — to the
   * police, not to a vet or a rescue — so it cannot be left to overlap with
   * the general "legal" tag, which also covers bite reports and housing law.
   */
  abuse: boolean;
  /** Organised dog or animal fighting, which has its own tip line. */
  fighting: boolean;
  /** Escaping an abusive partner or household with a pet. */
  fleeing: boolean;
  /**
   * Which of the narrower complaint routes the question is about, if any: a
   * business ("pet shop", "breeder"), something online, a scam, or elected
   * officials. Each route has its own office (state, FBI, Council), and none
   * of them is where an ordinary cruelty report goes.
   */
  complaint: { business: boolean; online: boolean; scam: boolean; officials: boolean; asked: boolean };
  /** Saving an animal from the city shelter's urgent (at-risk) list. */
  atRisk: boolean;
  /**
   * The question is about losing a home: eviction, a city shelter, an
   * emotional support animal. It needs the housing guide -- intake addresses,
   * the request an animal needs to come in -- whatever animal is involved.
   */
  housing: boolean;
  /** True when we know neither where they are nor what animal it is. */
  needsLocation: boolean;
  needsAnimal: boolean;
}

// --- signal extraction -----------------------------------------------------

/**
 * Combine two synonym tables for the same tags.
 *
 * Concatenates rather than replacing: a plain object spread would have the
 * Spanish list overwrite the English one for every tag it covers, which is
 * exactly the bug this exists to prevent.
 */
function withTranslations(
  base: Record<string, string>,
  extra: Partial<Record<string, string>>,
): Record<string, string> {
  const out: Record<string, string> = { ...base };
  for (const [tag, words] of Object.entries(extra)) {
    if (!words) continue;
    out[tag] = out[tag] ? `${out[tag]} ${words}` : words;
  }
  return out;
}

/** word -> tags, built once from the same synonym lists search uses. */
function buildLookup(source: Record<string, string>): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const [tag, words] of Object.entries(source)) {
    for (const word of new Set(words.split(/\s+/))) {
      if (word.length < 3) continue;
      const existing = map.get(word);
      if (existing) existing.push(tag);
      else map.set(word, [tag]);
    }
  }
  return map;
}

const ANIMAL_WORDS = buildLookup(withTranslations(ANIMAL_SYNONYMS, SPANISH_ANIMALS));

/**
 * Needs are matched on words that are not also animal words.
 *
 * The synonym lists are phrases, and splitting "community cat" into words put
 * "cat" into the TNR vocabulary -- so every question mentioning a cat was read
 * as a question about trap-neuter-return. A word that names an animal tells us
 * which animal, never which service.
 */
/*
 * Words that only mean something inside the phrase they came from. "new" is
 * in the advocacy list because of "new hope", "home" because of "permanent
 * home", "care" because of "vet care" and "temporary care" -- and on their
 * own they turned "my elderly cat needs a new home and I can no longer care
 * for her" into an advocacy, sanctuary and low-cost-vet question, with no
 * surrender in it at all. The phrases people actually use for that are
 * matched whole, below.
 */
// "vet" and "clinic" are in the exotic, low-cost and vet-bill vocabularies
// ("exotic vet", "free vet clinic", "vet bills"), so on their own they asked
// for all three: "emergency vet open now" put a Manhattan exotic clinic that
// closes at 7pm above the 24/7 hospitals near the reader. The specific words
// -- exotic, cheap, afford, bill -- still carry those needs.
const GENERIC_WORDS = ['new', 'home', 'care', 'vet', 'vets', 'clinic', 'clinics'];

const NEED_WORDS = (() => {
  const needs = buildLookup(withTranslations(NEED_SYNONYMS, SPANISH_NEEDS));
  for (const word of ANIMAL_WORDS.keys()) needs.delete(word);
  for (const word of GENERIC_WORDS) needs.delete(word);
  return needs;
})();


/*
 * Giving an animal up, said the way people say it. The synonym lists match
 * single words, and none of these sentences contains one: "needs a new home",
 * "find her a home", "can no longer look after him".
 */
const REHOME_RE =
  /\b(?:new home|(?:find|need|needs|looking for|get)\s+(?:\w+\s+){0,2}(?:a |another |good )?home|can(?:'t|not| no longer|t)\s+(?:care for|look after|keep|take care of|afford to keep|handle)|no longer (?:able to )?(?:care|keep|look after|take care|cope)|take (?:him|her|them|it|my \w+) in)\b/i;

/**
 * Words that describe an animal in trouble now. Deliberately broad: sending
 * someone to an emergency vet who did not need one costs a phone call, while
 * missing one can cost the animal.
 */
/*
 * Reporting cruelty someone else is committing.
 *
 * Deliberately not matching a person escaping an abusive partner. "I'm
 * leaving an abusive partner and can't take my dog" contains the same words
 * and is a completely different request: they need somewhere for the dog, not
 * a tip line. That routes to the owner-support guides, which already carry
 * the domestic-violence pet programmes, and there is an eval case that fails
 * if this pattern swallows it.
 */
/** Losing a home, or entering the city's shelter system, with an animal. */
const HOUSING_RE =
  /\b(homeless\w*|evict\w*|(losing|lose|lost) (my|our|the|your) (home|apartment|place|housing|lease)|(homeless|city|dhs) shelters?|shelter system|emotional support animals?|\besa\b|reasonable accommodation|nowhere to (live|stay|sleep)|housing (crisis|emergency))\b/i;

/*
 * Situations with their own guide that the need and animal words cannot tell
 * apart (owner, 2026-11-16: the assistant sent half the home page's own guide
 * names to the wrong guide, "a disaster putting your pet at risk" to the
 * shelter's at-risk list among them). tests/chat.test.ts asks the assistant
 * every guide's name and checks it lands on that guide.
 */
/** Hurt or ill, not only poisoned: a vet comes before poison control. */
const INJURED_RE = /\b(hurt|injur\w*|bleed\w*|blood|hit by|broken|limp\w*|seizure\w*|collaps\w*|can.?t (breathe|walk|stand)|very (ill|sick)|ill|sick|wound\w*|attack\w*|bitten)\b/i;
const DISASTER_RE = /\b(disasters?|evacuat\w*|hurricanes?|flood\w*|heat ?waves?|extreme heat|blackouts?|power (cut|outage)s?|coastal storms?)\b/i;

const TRAPPED_RE = /\b(is|are|was|were|got|gets|get|been)\s+(trapped|stuck)\b|\b(trapped|stuck)\s+(in|under|inside|behind|between)\b|\bcan.?t get (it )?out\b/i;
const BIRD_WORDS_RE = /\b(birds?|pigeons?|sparrows?|hawks?|owls?|ducks?|goose|geese|swans?|robins?|fledgl\w*|gulls?|herons?|starlings?|blue ?jays?|cardinals?|nestlings?)\b/i;
/** A pet rabbit, reptile or small animal, or a bird that is plainly a pet: not wildlife. */
const EXOTIC_PET_RE = /\b(rabbits?|bunn(y|ies)|reptiles?|turtles?|tortoises?|(red[- ]eared )?sliders?|bearded dragons?|geckos?|lizards?|snakes?|guinea pigs?|hamsters?|ferrets?|chinchillas?|small (pet|animal)s?|parrots?|budgies?|cockatiels?|parakeets?|lovebirds?|canar(y|ies)|finch(es)?|pet birds?|exotic pets?)\b/i;
const GIVE_UP_RE = /\b(rehom\w*|surrender\w*|give (it|him|her|them) up|giving (it|him|her|them)? ?up|can.?t keep)\b/i;
const BOARDING_RE = /\b(board(ing)?|pet ?sit\w*|sitters?|going away|vacation|holiday|planning ahead|pet trust)\b/i;
const KITTENS_RE = /\bkittens?\b/i;
const FOUND_OUTSIDE_RE = /\b(found|find|outside|yard|street|alone|abandoned|litter|mother|mom|under (a|the)|in (my|the|a) (yard|garden|backyard))\b/i;

const ABUSE_RE =
  /\b(abuse\w*|abusive|cruel|cruelty|neglect\w*|mistreat\w*|maltreat\w*|beat(en|ing)?|kick(s|ed|ing)?|tortur\w*|starv\w*|hoard\w*|dog ?fight\w*|cock ?fight\w*|animal fighting|chained (up|dog|outside)|kept chained|tether\w*|report (my |a |the )?(neighbou?r|owner)|turn (them|him|her) in|animal control|humane law|maltrato|maltrat\w*|crueldad|abuso|denunci\w*)\b/i;

/*
 * Saving an animal from the city shelter's urgent ("at-risk") list. Its own
 * situation: not a vet emergency, though "urgent" and "euthanasia" sound like
 * one, and not someone's own pet being put to sleep, which mentions no shelter.
 */
const AT_RISK_RE =
  /\b(at[- ]?risk list|urgent list|euthanasia list|kill list|death row|new hope|((acc|shelter|animal care cent\w*)\b.{0,60}\b(euthan\w*|put down|put to sleep|kill\w*|at[- ]risk))|((euthan\w*|put down|kill\w*)\b.{0,60}\b(acc|shelter)))\b/i;

/*
 * The narrower routes on the abuse guide. Without these, every cruelty
 * question listed the Better Business Bureau and the FBI above the local
 * precinct, and a question about a filthy pet shop got an animal hospital.
 */
const BUSINESS_RE = /\b(pet ?(store|shop)s?|breeders?|puppy mills?|kennels?|groomers?|grooming|boarding|daycare|business\w*|stores?|shops?|sold (me|us)|bought|seller|rescues?|shelters?)\b/i;
/** Words that make a question about a business or an official a complaint. */
// Not care words such as "sick" or "hurt": "my cat is sick and the shelter is
// closed" is a question about care, and was read as a complaint.
const COMPLAINT_WORDS_RE = /\b(complain\w*|report\w*|conditions|filthy|dirty|unsanitary|cramped|overcrowded|terrible|awful|horrible|disgusting|mistreat\w*|neglect\w*)\b/i;
const ONLINE_RE = /\b(online|on line|internet|video\w*|posts?|posted|posting|social media|facebook|instagram|tiktok|youtube|twitter|reddit|website|web ?site|craigslist)\b/i;
const SCAM_RE = /\b(scam\w*|fraud\w*|fake (breeder|seller|rescue|listing)|never (came|arrived|showed|delivered)|took (my|our) money|stole (my|our) money)\b/i;
const OFFICIALS_RE = /\b(council ?(member|woman|man)?|councilmember|elected|representatives?|politicians?|legislat\w*|lawmakers?|mayor'?s? office|mayor|officials?)\b/i;
/** Each narrower route's records, and what in the question calls for them. */
const COMPLAINT_ROUTES: Record<string, Exclude<keyof Signals['complaint'], 'asked'>> = {
  'new-york-state-department-of-agriculture-and-markets': 'business',
  'better-business-bureau': 'business',
  'fbi-tips': 'online',
  'fbi-internet-crime-complaint-center': 'scam',
  'your-city-council-member': 'officials',
  'nyc-council-animal-welfare-caucus': 'officials',
  'nyc-mayors-office-of-animal-welfare': 'officials',
};

/** Organised fighting has its own tip line; ordinary cruelty goes to 311 first. */
const FIGHTING_RE = /\b(dog ?fight\w*|cock ?fight\w*|animal fighting|fighting (dogs|roosters|ring)|peleas? de (perros|gallos))\b/i;

/*
 * The same words, from the other side.
 *
 * "abusive" matches the pattern above, but someone leaving an abusive partner
 * is not reporting cruelty — they need somewhere for their pet, which is the
 * owner-support route and already carries the domestic-violence programmes.
 * The giveaway is that the abuser is *theirs*: a partner, an ex, a household.
 * An abusive owner or neighbour is still a report.
 */
const ABUSE_VICTIM_RE =
  /\b(domestic violence|abusive (partner|ex|husband|wife|boyfriend|girlfriend|spouse|relationship|home|household)|(leaving|escap\w*|flee\w*) (an?|my) (abusive|violent)|(my|our) (partner|ex|husband|wife|boyfriend|girlfriend|spouse) (is|was|has been|gets) (abusive|violent)|violencia dom[eé]stica)\b/i;

// "urgent" but not the shelter's "urgent list" (see EMERGENCY_QUERY in rank.ts).
const EMERGENCY_RE =
  /\b(emergenc\w*|urgent(?! list)|dying|dead|bleed\w*|blood|broken|fracture\w*|seizure|seizing|convuls\w*|collaps\w*|unconscious|limp|not breathing|can'?t breathe|struggling to breathe|breathing (funny|hard|heavy|fast|weird|strange)|labou?red breathing|wheez\w*|gasping|choking|hit by|hit a car|run over|attacked|mauled|bitten|bite|caught by a cat|cat (got|caught|brought)|brought (it |me |in )?(a |home)|poison\w*|toxic|ate .{0,20}(chocolate|lily|lilies|rat poison|antifreeze|pill)|overdose|hit (?:the |a |my |our |his |her |its )?window|window strike|flew into|stuck|trapped|drowning|hypothermi\w*|freezing|shock|won'?t move|can'?t stand|can'?t walk|paralys\w*|gushing|severe|critical|24 ?hours?|24\/7|right now|tonight|asap|\d{1,2} ?[ap]m)\b/i;

/**
 * A small mammal or bird that has stopped eating is an emergency even though
 * nothing looks wrong: a rabbit or guinea pig in gut stasis has hours, not
 * days. This is the most commonly missed emergency on the whole site.
 */
const NOT_EATING_RE = /\b(not eating|isn'?t eating|won'?t eat|hasn'?t eaten|stopped eating|not drinking|no appetite|off (his|her|its) food)\b/i;

/** A kitten or nestling with eyes closed is an emergency of a different kind. */
const NEONATE_RE = /\b(newborn|days? old|eyes closed|unweaned|no fur|naked|nestling|bottle|neonat\w*)\b/i;

export function extractSignals(question: string): Signals {
  const q = question.toLowerCase();
  const terms = processQuery(question);

  const animals = new Set<string>();
  const needs = new Set<string>();
  for (const t of terms) {
    for (const tag of ANIMAL_WORDS.get(t) ?? []) animals.add(tag);
    for (const tag of NEED_WORDS.get(t) ?? []) needs.add(tag);
  }
  // The animals Find help's reader names, when it names any (see below).
  const read = understand(question);
  if (read.animals.length) {
    // Wild tags stay: "a baby wild rabbit" is read as a rabbit there.
    const wildTags = [...animals].filter((a) => ['wildlife', 'bird-wild', 'pigeon', 'marine'].includes(a));
    animals.clear();
    for (const a of [...read.animals, ...(/\bwild\b/i.test(question) ? wildTags : [])]) animals.add(a);
  }

  const zips = [...new Set((q.match(/\b1[01]\d{3}\b/g) ?? []))];
  // "I'm in 11203" is a Brooklyn question: without this, a Brooklyn group
  // stored with another Brooklyn zip scored below a citywide one, the same
  // mistake the directory's zip filter made (see src/data/area.ts).
  const boroughs: string[] = [...new Set([...boroughsIn(question), ...zips.map(zipToBorough).filter((b): b is NonNullable<typeof b> => b !== null)])];

  const wild = animals.has('wildlife') || animals.has('bird-wild') || animals.has('pigeon') || animals.has('marine');

  // A cat's saliva is fatal to a bird or small mammal without antibiotics, and
  // the bite often leaves no visible wound -- so "my cat brought in a sparrow,
  // it looks ok" is an emergency precisely when it does not look like one.
  const catAttack = wild && /\bcats?\b/i.test(q);

  // A cat living outside is a community-cat question even when nobody says
  // "TNR" -- which is the whole point, because the people who need TNR most
  // are the ones who have not heard of it.
  if (
    animals.has('cat') &&
    /\b(stray|feral|outside|outdoors?|under (my|the|our)|in (my|our) (yard|garden|porch|backyard|driveway|alley)|living (outside|under|in)|colony|neighbou?rhood cat|community cat)\b/i.test(q)
  ) {
    needs.add('tnr');
  }

  // A herbivore that has stopped eating cannot wait until morning.
  const gutStasis =
    NOT_EATING_RE.test(q) && (animals.has('rabbit') || animals.has('small-mammal') || animals.has('bird-companion'));

  const emergency = !AT_RISK_RE.test(q) && (EMERGENCY_RE.test(q) || catAttack || gutStasis);
  const fleeing = ABUSE_VICTIM_RE.test(q);
  const abuse = ABUSE_RE.test(q) && !fleeing;
  // Someone escaping abuse needs a safe place for the pet and a hotline, not
  // food pantries or a hospital, which is what plain relevance gave them.
  if (fleeing) {
    needs.add('owner-support');
    needs.add('boarding');
  }
  const fighting = FIGHTING_RE.test(q);
  // A business or an official only counts when the question is a complaint:
  // "I bought a puppy from a breeder" is not one, "the breeder keeps them in
  // filthy cages" is.
  // Someone leaving an abusive home is never sent to a complaints office.
  const complaining = !fleeing && (COMPLAINT_WORDS_RE.test(q) || abuse);
  const complaint = {
    business: BUSINESS_RE.test(q) && complaining,
    online: ONLINE_RE.test(q),
    scam: !fleeing && SCAM_RE.test(q),
    officials: !fleeing && OFFICIALS_RE.test(q),
    asked: false,
  };
  // A scam is reported, like cruelty, even though nobody hurt an animal; so
  // is a complaint about a business or to an official.
  complaint.asked = complaint.scam || complaint.business || complaint.officials;
  if (complaint.asked) needs.add('legal');
  const injured = INJURED_RE.test(q);
  const atRisk = AT_RISK_RE.test(q);
  // The shelter's list is not a vet emergency: drop what "urgent" and
  // "euthanasia" pulled in, so the answer is the guide and the rescue groups.
  if (atRisk) {
    needs.delete('emergency-vet');
    needs.delete('pet-loss');
    needs.add('adoption');
    needs.add('foster');
  }
  // Out of a home for now (a building evacuated, a vacate order, a fire) is
  // the housing guide's situation too, and what is needed is somewhere for
  // the pet meanwhile, not the hurricane guide and the emergency vets.
  const displaced = DISPLACED_RE.test(q);
  const housing = HOUSING_RE.test(q) || displaced;
  if (HOUSING_RE.test(q)) needs.add('owner-support');
  if (displaced || TEMP_CARE_RE.test(q)) {
    needs.add('boarding');
    needs.delete('financial-aid');
  }
  // Reporting cruelty is a legal matter, so the tag that carries the police
  // and tip lines is added whether or not the wording tripped it on its own.
  if (abuse) needs.add('legal');
  if (emergency) needs.add('emergency-vet');
  if (NEONATE_RE.test(q)) needs.add('neonatal');
  if (REHOME_RE.test(q)) needs.add('surrender');

  // Wild animals go to rehabilitators, not to vets or rescues.
  if (wild) needs.add('wildlife-rehab');
  // An exotic pet emergency needs an exotic-capable practice, not any ER.
  if (emergency && (animals.has('rabbit') || animals.has('small-mammal') || animals.has('bird-companion') || animals.has('reptile'))) {
    needs.add('exotic-vet');
  }

  // Find help's reader has the last word on what was asked: "my dog is
  // missing" names no lost-and-found word here, and went to the cat guide
  // and the at-risk guide (full audit, 2026-12-18). Its animals are the ones
  // named, so a stray dog is not a cat.
  if (read.need) needs.add(read.need);

  return {
    animals: [...animals],
    needs: [...needs],
    boroughs,
    zips,
    emergency,
    abuse,
    fighting,
    complaint,
    fleeing,
    atRisk,
    injured,
    housing,
    needsLocation: boroughs.length === 0 && zips.length === 0,
    needsAnimal: animals.size === 0,
  };
}

// --- retrieval -------------------------------------------------------------

export interface Retrieved {
  orgs: CorpusOrg[];
  guide: { slug: string; title: string; heading: string; text: string } | null;
  signals: Signals;
  /** Where distances were measured from: the shared location, or a zip in the question. */
  origin: Origin | null;
  /** Minutes by car to each emergency vet from the reader's zip, when known. */
  drive: Map<string, number> | null;
  /**
   * The guide list (or lists) the question belongs to, when it has one: the
   * cards come only from it, and "see all" opens the same list.
   */
  topic: { keys: string[]; headings: string[]; count: number; href: string; area: string | null } | null;
  /** The cards are the whole answer (a person bitten: 311), so no "see all". */
  complete?: boolean;
}

function toSearchRecord(o: CorpusOrg): SearchRecordLike {
  return {
    id: o.id,
    name: o.name,
    aka: o.aka,
    animals: o.animals,
    needs: o.needs,
    boroughs: o.boroughs,
    zips: o.zips,
    text: o.text,
    keywords: o.keywords,
  };
}

/**
 * Needs in order of how specifically they determine the answer.
 *
 * The first of these that a question implies becomes its *primary* need, and
 * organizations offering that need are ranked above everything else. This is
 * what stops a well-known general rescue outranking the one group that
 * hand-rears unweaned kittens, or a nearby vet outranking the city's bird
 * hospital.
 */
const NEED_PRIORITY = [
  'poison-control',
  'wildlife-rehab',
  // Before emergency-vet: a rabbit or parrot in trouble needs a practice that
  // treats exotics, and most 24-hour emergency rooms do not.
  'exotic-vet',
  'emergency-vet',
  'neonatal',
  'trap-bank',
  'retrovirus',
  'colony-care',
  'tnr',
  'lost-found',
  'microchip',
  'financial-aid',
  'food-assistance',
  'owner-support',
  'surrender',
  'spay-neuter',
  'low-cost-vet',
  'medical-special-needs',
  'behavior-training',
  'boarding',
  'senior',
  'breed-specific',
  'adoption',
  'foster',
  'rescue',
] as const;

export function primaryNeed(needs: string[], abuse = false, injured = false): string | null {
  /*
   * Reporting cruelty outranks the whole list. The phrase "animal abuse" puts
   * `wildlife-rehab` into the needs by way of the word "animal", and that sits
   * second in this order, so without this the results were led by wildlife
   * hospitals for a question about the police.
   */
  if (abuse && needs.includes('legal')) return 'legal';
  /*
   * "Hurt, very ill or poisoned": a vet first. Poison control leads only
   * when poisoning is the whole story ("it ate a lily"); with an injury or an
   * illness in the question it comes along second (owner, 2026-11-17: not
   * every emergency needs poison control).
   */
  if (injured && needs.includes('emergency-vet')) return 'emergency-vet';
  for (const n of NEED_PRIORITY) if (needs.includes(n)) return n;
  return needs[0] ?? null;
}

/**
 * Take the best results, but make sure each thing the person asked about is
 * represented at least once.
 *
 * "I can't afford to feed my cats" is two needs -- money and food -- and pure
 * ranking filled every slot with one of them. Someone in that position should
 * see both kinds of help, not the top ten of whichever scored higher.
 */
function coverEveryNeed(
  scored: Array<{ org: CorpusOrg; score: number }>,
  needs: string[],
  limit: number,
): CorpusOrg[] {
  const chosen = scored.slice(0, limit);
  if (needs.length < 2 || scored.length <= limit) return chosen.map((c) => c.org);

  const picked = new Set(chosen.map((c) => c.org.id));
  for (const need of needs) {
    if (chosen.some((c) => c.org.needs.includes(need))) continue;
    const best = scored.find((c) => !picked.has(c.org.id) && c.org.needs.includes(need));
    if (!best) continue;
    // Displace the weakest result that is not itself the only cover for a need.
    for (let i = chosen.length - 1; i >= 0; i--) {
      const candidate = chosen[i]!;
      const stillCovered = candidate.org.needs.every((n) =>
        !needs.includes(n) || chosen.some((c, j) => j !== i && c.org.needs.includes(n)),
      );
      if (!stillCovered) continue;
      picked.delete(candidate.org.id);
      chosen[i] = best;
      picked.add(best.org.id);
      break;
    }
  }
  return chosen.sort((a, b) => b.score - a.score).map((c) => c.org);
}

export class Retriever {
  private readonly index: MiniSearch<SearchRecordLike>;
  private readonly byId: Map<string, CorpusOrg>;
  private readonly guideIndex: MiniSearch<{ id: string; title: string; heading: string; text: string; topics: string }>;
  private readonly chunks: Map<string, { slug: string; title: string; heading: string; text: string }>;

  constructor(private readonly corpus: Corpus) {
    this.index = new MiniSearch<SearchRecordLike>(MINISEARCH_OPTIONS);
    this.index.addAll(corpus.orgs.map(toSearchRecord));
    this.byId = new Map(corpus.orgs.map((o) => [o.id, o]));

    this.chunks = new Map();
    const chunkDocs = corpus.guides.flatMap((g) =>
      g.chunks.map((c, i) => {
        const id = `${g.slug}#${i}`;
        this.chunks.set(id, { slug: g.slug, title: g.title, heading: c.heading, text: c.text });
        return { id, title: g.title, heading: c.heading, text: c.text, topics: g.topics.join(' ') };
      }),
    );
    this.guideIndex = new MiniSearch({
      fields: ['title', 'heading', 'topics', 'text'],
      storeFields: ['id'],
      processTerm: MINISEARCH_OPTIONS.processTerm,
      searchOptions: { prefix: true, fuzzy: 0.2, boost: { title: 4, heading: 3, topics: 4, text: 1 } },
    });
    this.guideIndex.addAll(chunkDocs);
  }

  /**
   * Score how well a record fits the signals we read from the question.
   *
   * Free-text relevance alone puts a Staten Island clinic in front of someone
   * who said they are in Brooklyn, so place, animal and need are scored
   * explicitly on top of it.
   */
  private fit(org: CorpusOrg, s: Signals, ctx: RetrieveContext = {}): number {
    let score = 0;

    // 1. The one thing they need most.
    const reporting = s.abuse || s.complaint.asked;
    const primary = primaryNeed(s.needs, reporting, s.injured);
    if (primary && org.needs.includes(primary)) score += 25;
    if (s.needs.length) {
      score += s.needs.filter((n) => n !== primary && org.needs.includes(n)).length * 4;
    }

    /*
     * 1b. A cruelty report goes to a reporting channel, not to a support
     *     programme. Every contact on the abuse guide carries `legal`, so that
     *     tag alone cannot separate "call this to report it" from "call this
     *     if a person is in danger too" — and the domestic-violence hotline
     *     wins on plain relevance, because its description is full of the word
     *     abuse. The reporting channels are the ones that are also a referral
     *     route, so that pairing is what gets the nudge.
     *
     *     The support lines are still retrieved, just below; a question that
     *     mentions someone being at risk scores them up on its own terms.
     */
    if (reporting && org.needs.includes('legal') && org.needs.includes('referral')) score += 12;
    if (reporting && !org.needs.includes('legal')) score -= 15;
    /*
     * 1c. Who comes first. 311 is the front door for any cruelty report in
     *     the city (the ASPCA's own NYC page says so); the dogfighting tip
     *     line is for organised fighting and was leading every abuse answer.
     */
    if (s.abuse && org.id === 'nyc-311') score += 10;
    if (reporting && /dogfight/.test(org.id) && !s.fighting) score -= 12;
    /*
     * 1d. The narrower routes come up when the question is about their
     *     situation, and otherwise sit below 311, the precinct and Crime
     *     Stoppers: someone whose neighbour is beating a dog needs the police,
     *     not the Better Business Bureau.
     */
    const route = COMPLAINT_ROUTES[org.id];
    if (route) {
      if (s.complaint[route] && (route !== 'online' || s.abuse)) score += 30;
      else score -= 14;
    }
    // Pet-friendly domestic violence shelters and foster programmes carry
    // both tags; the hotlines carry owner-support with no animal care at all.
    if (s.fleeing && org.needs.includes('owner-support') && (org.needs.includes('boarding') || /violence/.test(org.id))) score += 20;
    // Programmes built for survivors outrank general pet boarding.
    if (s.fleeing && /domestic violence|\bDV\b|survivors?/i.test(`${org.name} ${org.summary}`)) score += 12;

    // 2. The right animal. A rabbit question answered with a cat rescue is a
    //    wasted phone call, and species specificity is a real signal: the bird
    //    hospital lists pigeons, the vet that "also sees wildlife" does not.
    if (s.animals.length) {
      const hits = s.animals.filter((a) => org.animals.includes(a)).length;
      score += hits * 10;
      if (hits === 0) score -= 10;
    }

    // 3. Reachable from where they are. When both ends have a place on the
    //    map, distance (4c) decides instead: "not in your exact zip" cost
    //    VERG, half a mile from 11215, more than being closed at 11pm cost a
    //    clinic inside it.
    if ((s.boroughs.length || s.zips.length) && !(ctx.origin && org.geo)) {
      const inBorough = s.boroughs.some((b) => org.boroughs.includes(b));
      const inZip = s.zips.some((z) => org.zips.includes(z));
      if (inBorough || inZip) score += 6;
      else if (org.citywide) score += 3;
      else score -= 5;
    }

    // 4. A poison hotline is the right answer to a poisoning and the wrong
    //    answer to everything else. It is tagged as an emergency service, so
    //    without this it led every trauma question ahead of the actual
    //    emergency rooms.
    if (org.needs.includes('poison-control') && !s.needs.includes('poison-control')) score -= 10;

    // 4b. The same ordering as the directory (src/data/rank.ts): among vets
    //     that take emergencies, open now beats unknown beats closed. Read
    //     from the hours at the moment of asking, so a daytime clinic is
    //     offered at 3pm and not at 3am. Poison lines are left out of it:
    //     they are 24/7 too, and must not creep back above the hospitals.
    if (takesEmergencies(org)) {
      const st = openState(org.hours, ctx.now ?? new Date()).state;
      if (st === 'open') score += 5;
      else if (st === 'closed') score -= 6;
    }

    // 4c. Nearer first, in the same rough bands as the directory, when the
    //     reader shared a location. Citywide services have no place and are
    //     neither helped nor hurt.
    const mins = ctx.drive?.get(org.id);
    if (mins !== undefined) {
      // Minutes on the road, measured, beat miles as the crow flies.
      score += (mins < 10 ? 8 : mins < 15 ? 6 : mins < 20 ? 4 : mins < 30 ? 1 : mins < 45 ? -2 : -4) - Math.min(mins, 60) * 0.25;
    } else if (ctx.origin && org.geo) {
      const miles = distanceMiles(ctx.origin, org.geo);
      // The band does the heavy lifting; within a band, nearer still wins, as
      // it does in the directory, rather than the better-worded listing.
      score += [8, 6, 4, 1, -2, 0][distanceBand(miles)]! - Math.min(miles, 20) * 0.5;
    } else if (ctx.origin && takesEmergencies(org)) {
      // A vet with no place on the map -- a chain, an ambulance -- cannot be
      // shown to be near, so it follows the ones that can, as in the
      // directory. Without this it floated to the top in the Bronx, where
      // every hospital is a few miles off and paid for it.
      score -= 6;
    }

    // 5. What we are surest about, and what they can act on now.
    score += org.confidence === 'High' ? 4 : org.confidence === 'Medium' ? 2 : 0;
    if (org.phones.length) score += 2;
    if (org.status !== 'active') score -= 8;
    // Outside the city counts against a place only when distance is unknown:
    // from Fordham, a 24/7 hospital in Yonkers is nearer than any in the city,
    // and with a location the nearest open places should lead (owner,
    // 2026-11-15). Without one, it is heavy enough to put every place in the
    // city first.
    if (org.outsideNyc && !(ctx.origin && org.geo)) score -= 12;

    return score;
  }

  /**
   * How many listed places the assistant knows of for a need, an animal and a
   * borough, counting citywide services, as the directory's filters would.
   */
  countMatching(need: string, animals: string[], boroughs: string[]): number {
    return this.corpus.orgs.filter((o) =>
      o.status === 'active' &&
      o.needs.includes(need) &&
      (animals.length === 0 || animals.some((a) => o.animals.includes(a))) &&
      (boroughs.length === 0 || o.citywide || boroughs.some((b) => o.boroughs.includes(b))),
    ).length;
  }

  retrieve(question: string, limit = 10, given: RetrieveContext = {}): Retrieved {
    const signals = extractSignals(question);
    // No shared location, but "I'm in 11215": measure from that zip's centre.
    // Many people never turn location services on, and they should still get
    // the nearest open hospital first.
    const origin = given.origin ?? zipOrigin(signals.zips[0], this.corpus.zipCentres ?? {});
    // Driving time from the zip in the question, or the one nearest the shared
    // location: straight-line distance is wrong where a river is in the way.
    const table = this.corpus.driveTimes;
    const zip = signals.zips[0] ?? (given.origin && table ? nearestZip(given.origin, this.corpus.zipCentres ?? {}, table) : null);
    const drive = minutesFrom(zip, table);
    const ctx: RetrieveContext = { ...given, origin, drive };

    // Free-text relevance, then re-ranked by how well each record fits the
    // signals. Records that match the signals but not the wording still get a
    // chance, which matters when someone describes a situation without naming
    // any organization or service.
    const hits = runSearch(this.index, question);
    const relevance = new Map(hits.map((h, i) => [h.id, Math.max(0, 30 - i)]));

    // A question that belongs to one of the guides' lists is answered from
    // that list and nothing else (owner, 2026-11-17: borrowing a trap must
    // give the same places on the guide, in Find help and here). Free search
    // used to add groups that only mentioned the words, such as cat rescues
    // tagged TNR in answer to "where can I borrow a trap".
    const choice = this.topicFor(question, signals);
    let lists = choice?.lists ?? null;
    /*
     * A typed question is read as Find help's boxes by the same reader the
     * search box uses (src/data/understand.ts): a kind of help, the animals
     * it names (none means every animal) and its borough or zip. The answer
     * is exactly what Find help shows with those boxes ticked, and "See all"
     * opens Find help with them ticked (owner, 2026-11-17: "the same results
     * regardless of how it was searched"). A guide's own name, as the Ask
     * buttons send it, answers from the list Find help opens for that guide.
     */
    // An organization's whole name is a question about that organization,
    // as in Find help's search box.
    const plainName = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const wholeName = this.corpus.orgs.some((o) => plainName(o.name) === plainName(question));
    const asked = choice?.named || wholeName ? null : understand(question);
    const filterNeed = asked?.need ?? null;
    const filterAnimals = asked?.animals ?? [];
    const facts = this.corpus.areas ?? {};
    const filterIds = filterNeed
      ? new Set(Object.entries(facts).filter(([, f]) => matchesTopic({ needs: f.needs ?? [], animals: f.animals ?? [] }, { need: filterNeed, animals: filterAnimals })).map(([id]) => id))
      : null;
    if (filterNeed) lists = lists ?? [];
    const listIds = filterIds ?? (lists ? new Set(lists.flatMap((t) => t.ids)) : null);

    // The place, read the way Find help's search box reads it when the
    // question is its boxes; otherwise from the signals.
    const placeZip = asked?.need ? asked.zip : signals.zips[0] ?? null;
    const placeBoroughs = asked?.need ? asked.boroughs : signals.boroughs;
    const candidates = new Set<string>(listIds ?? hits.slice(0, 60).map((h) => h.id));
    if (listIds && (placeZip || placeBoroughs.length)) {
      for (const id of [...candidates]) {
        const a = this.corpus.areas?.[id];
        if (!a) continue;
        const ok = placeZip ? servesZip(a, placeZip) : servesBoroughs(a, placeBoroughs);
        if (!ok) candidates.delete(id);
      }
    }
    if (!listIds && (signals.needs.length || signals.animals.length)) {
      for (const org of this.corpus.orgs) {
        const needMatch = signals.needs.some((n) => org.needs.includes(n));
        const animalMatch = signals.animals.length === 0 || signals.animals.some((a) => org.animals.includes(a));
        if (needMatch && animalMatch) candidates.add(org.id);
      }
    }

    // With the reader's place known in an emergency, the directory orders by
    // open, near and evidence, and wording only breaks ties. The assistant
    // follows suit, or the two would offer the same hospitals in different
    // orders.
    const wordingWeight = origin && signals.emergency ? 0.02 : 0.5;
    const scored = [...candidates]
      .map((id) => this.byId.get(id))
      .filter((o): o is CorpusOrg => Boolean(o))
      // Free-text relevance breaks ties; it does not decide the answer. Left
      // stronger, it put a general vet ahead of the city's bird hospital for
      // "a pigeon hit my window" simply because the wording matched better.
      .map((org) => ({ org, score: this.fit(org, signals, ctx) + Math.min(relevance.get(org.id) ?? 0, 12) * wordingWeight }))
      .sort((a, b) => b.score - a.score || a.org.name.localeCompare(b.org.name));
    // With no place and no emergency, a list reads in Find help's own order
    // (topics.ts compareListing), so the same question gives the same first
    // cards in both. A place or an emergency reorders by nearest and open.
    if (listIds && !origin && !signals.emergency) {
      scored.sort((a, b) => compareListing(
        { outside: a.org.outsideNyc, confidence: a.org.confidence, name: a.org.name, last: filterNeed ? lastResort(a.org.id, [filterNeed]) : false },
        { outside: b.org.outsideNyc, confidence: b.org.confidence, name: b.org.name, last: filterNeed ? lastResort(b.org.id, [filterNeed]) : false },
      ));
    } else if (filterNeed) {
      // Nearest first, but a last resort (ACC for rescue groups) stays last,
      // as in Find help.
      const last = (id: string) => (lastResort(id, [filterNeed]) ? 1 : 0);
      scored.sort((a, b) => last(a.org.id) - last(b.org.id));
    }

    // A borough or zip in the question narrows the list the way the
    // directory's filter does: places there, and places serving the whole
    // city (owner, 2026-11-17: "free cat food in the Bronx" should count and
    // link to the Bronx, not the whole city).
    const where = placeZip ? { zip: placeZip } : placeBoroughs.length ? { boroughs: placeBoroughs } : null;
    const inArea = (id: string) => {
      const a = this.corpus.areas?.[id];
      if (!where || !a) return true;
      return 'zip' in where ? servesZip(a, where.zip!) : servesBoroughs(a, where.boroughs!);
    };
    const filterQuery = filterNeed ? new URLSearchParams([['need', filterNeed], ...filterAnimals.map((a) => ['animal', a] as [string, string])]).toString() : '';
    const baseHref = filterNeed
      ? `/directory?${filterQuery}`
      : lists ? (lists.length === 1 ? lists[0]!.href : `/directory?${lists.map((t) => `list=${encodeURIComponent(t.key)}`).join('&')}`) : '';
    const areaQuery = where ? ('zip' in where ? `zip=${where.zip}` : where.boroughs!.map((b) => `borough=${b}`).join('&')) : '';
    const topic = lists
      ? {
          keys: lists.map((t) => t.key),
          headings: [...new Set(lists.map((t) => t.heading))],
          count: [...listIds!].filter(inArea).length,
          href: areaQuery ? `${baseHref}&${areaQuery}` : baseHref,
          area: where ? ('zip' in where ? where.zip! : where.boroughs!.join(', ')) : null,
        }
      : null;
    // A person bitten: 311 takes the report; the guide gives the city's line.
    if (personBitten(question)) {
      const orgs = BITTEN_ANSWER.map((id) => this.byId.get(id)).filter((o): o is CorpusOrg => Boolean(o));
      return { orgs, guide: this.bestGuide(question, signals), origin, drive, signals, topic: null, complete: true };
    }
    return {
      orgs: filterNeed
        ? leadIds(scored.map((x) => x.org).filter((o) => candidates.has(o.id)), leadFor(this.corpus.leads ?? [], filterNeed, filterAnimals), this.byId, limit)
        : leadFirst(coverEveryNeed(scored, signals.needs, limit), lists, this.byId, limit),
      guide: this.bestGuide(question, signals),
      origin,
      drive,
      signals,
      topic,
    };
  }

  /** The lists at the foot of the routed guide that hold the question's main need. */
  private topicFor(question: string, signals: Signals): { lists: CorpusTopic[]; byNeed: boolean; named: boolean } | null {
    this.lastNamed = false;
    const lists = this.topicLists(question, signals);
    return lists ? { lists, byNeed: this.lastByNeed, named: this.lastNamed } : null;
  }

  /** Whether the last topicLists() call matched a guide's own name (an Ask button). */
  private lastNamed = false;

  /** Whether the last topicLists() call chose by the question's need (a typed question). */
  private lastByNeed = false;

  private topicLists(question: string, signals: Signals): CorpusTopic[] | null {
    this.lastByNeed = false;
    const topics = this.corpus.topics ?? [];
    const ofGuide = (slug: string) => {
      const main = topics.filter((t) => t.guide === slug && t.main);
      const all = topics.filter((t) => t.guide === slug);
      return main.length ? main : all.length ? all : null;
    };
    // A guide's own name, as the Ask buttons send it: the list Find help
    // opens for that guide (or all its lists where Find help opens the guide).
    const asked = plainKey(question);
    const named = this.corpus.guides.find((g) => plainKey(g.label ?? g.title) === asked || plainKey(g.title) === asked);
    if (named) {
      this.lastNamed = true;
      return ofGuide(named.slug);
    }

    const guide = this.routeGuide(signals, question);
    if (!guide) return null;
    // Situations with their own guide: the need words in them are noise
    // ("found kittens" is not a lost-and-found or TNR question).
    if (SITUATION_GUIDES.has(guide)) return ofGuide(guide);
    const need = primaryNeed(signals.needs, signals.abuse, signals.injured);
    if (!need) return ofGuide(guide);
    // In an emergency the vets' list comes too: "it ate a hair tie and is
    // vomiting" needs poison control and a vet, from the same guide.
    const wanted = new Set([need, ...(signals.emergency || need === 'poison-control' || signals.needs.includes('emergency-vet') ? ['emergency-vet'] : [])]);
    const lists = (this.corpus.topics ?? []).filter((t) => t.guide === guide && t.need !== null && wanted.has(t.need));
    if (lists.length) {
      this.lastByNeed = true;
      return lists;
    }
    // No list in that guide for the main need ("a hurt bird" reads as a vet
    // emergency, and the bird guide's list is its rescuers): the list Find
    // help opens for the guide, so the Ask buttons and Find help agree.
    return ofGuide(guide);
  }

  /**
   * Which guide answers this situation.
   *
   * Routed by signal rather than by text similarity, because similarity kept
   * choosing wrong: "I need to rehome my cockatiel" matched the dog guide, and
   * "there is a seal on the beach" matched the cat guide, simply because the
   * cat and dog guides are longer and share more ordinary words. The rules run
   * in order and the first match wins; free-text search is the fallback for
   * anything they do not cover.
   */
  private routeGuide(s: Signals, q = ''): string | null {
    return fitAnimal(this.routeBySignal(s, q), s, q);
  }

  private routeBySignal(s: Signals, q = ''): string | null {
    const has = (n: string) => s.needs.includes(n);
    const animal = (a: string) => s.animals.includes(a);
    const exotic = animal('rabbit') || animal('small-mammal') || animal('bird-companion') || animal('reptile') || animal('amphibian') || animal('fish');

    /*
     * Abuse before anything else, including wildlife.
     *
     * Someone reporting cruelty is not asking for animal care at all — they
     * need the police. And "animal abuse" trips the wildlife vocabulary on the
     * word "animal", so without this the question "how do I report animal
     * abuse?" answered with a wild bird hospital. A reviewer hit exactly that.
     */
    // A complaint about a business, a scam or to an official is on the same guide.
    // Someone leaving an abusive home needs shelter with their pet, not a tip line.
    if (s.fleeing) return 'leaving-abuse-with-your-pet';
    if (s.abuse || s.complaint.asked || understand(q).need === 'report-cruelty') return 'report-animal-abuse';

    // Losing a home is the situation, whatever the animal: the answer is
    // intake, the emotional-support request and somewhere for the pet.
    if (s.housing) return 'keep-your-pet-if-you-lose-your-home';

    // Hours matter here: the listing closes in about 42 hours.
    if (s.atRisk) return 'save-an-at-risk-animal';

    if (personBitten(q)) return 'found-wildlife';
    // A dog that bit someone: the dog guide's bite-reporting section.
    if (/\bdogs?\b/i.test(q) && /\b(bit|bites|bitten|biting)\b/i.test(q) && !/\bstray\b/i.test(q)) return 'dog-behavior-and-legal';
    if (DISASTER_RE.test(q)) return 'pets-in-a-disaster';
    if (TRAPPED_RE.test(q) && !/glue trap/i.test(q)) return 'animal-trapped';
    // Kittens found outdoors: a kitten rescue decides, from that guide.
    if (KITTENS_RE.test(q) && FOUND_OUTSIDE_RE.test(q) && !/\b(lost|missing)\b/i.test(q)) return 'found-kittens-outside';

    // A pet rabbit, reptile or parrot is not wildlife, though "bird" says so.
    // "A baby wild rabbit" is wildlife, whatever animal it is.
    if (EXOTIC_PET_RE.test(q) && !/\bwild\b/i.test(q)) {
      // Hurt comes first: "I found an injured rabbit" opened lost and found.
      const hurt = s.emergency || s.injured || /\b(sick|hurt|injur\w*|bleeding|not eating|breathing)\b/i.test(q);
      if (hurt && !/\b(lost|missing)\b/i.test(q) && (/\b(my|your|our|pet|pets|found)\b/i.test(q) || !BIRD_WORDS_RE.test(q))) return 'exotic-pet-emergency';
      if (has('lost-found') || /\blost\b|\bmissing\b|lost or found/i.test(q)) return 'lost-and-found-exotic';
      if (GIVE_UP_RE.test(q) || has('surrender')) return 'rehoming-an-exotic-pet';
      if (BOARDING_RE.test(q) || has('boarding')) return 'exotic-boarding-and-planning';
      // Sick or hurt: the exotic emergency guide. Anything else falls through
      // to the need rules below ("are ferrets legal" is not an emergency).
      const unwell = s.emergency || has('emergency-vet') || has('exotic-vet') || /\b(sick|hurt|ill|injur\w*|emergency|not eating|bleeding|breathing)\b/i.test(q);
      if (unwell && (/\b(my|your|our|pet|pets)\b/i.test(q) || !BIRD_WORDS_RE.test(q))) return 'exotic-pet-emergency';
    }

    // A pet that ate poison is the emergency guide, even when the poison
    // names an animal: "my dog ate rat poison" was routed to wildlife on
    // "rat" (monthly audit, 2026-12).
    if (has('poison-control') && (animal('dog') || animal('cat'))) return 'animal-emergency';

    // Wildlife first: it is the route people most often get wrong, and the
    // consequences of getting it wrong are the least reversible.
    if ((animal('wildlife') || animal('marine')) && !BIRD_WORDS_RE.test(q)) return 'found-wildlife';
    if (animal('bird-wild') || animal('pigeon')) return 'found-an-injured-bird';
    if (animal('wildlife') || animal('marine')) return 'found-wildlife';

    /*
     * From here on, the kind of help is what Find help's reader says was
     * asked, when it says anything: every word's tag together sent "adopt a
     * cat" to the at-risk guide, "where can I get my cat neutered" to TNR and
     * "I can't afford to feed my cat" to vet bills (full audit, 2026-12-18).
     */
    const read = understand(q);
    const want = (n: string) => (read.need ? read.need === n : has(n));
    if (want('poison-control')) return 'animal-emergency';
    // A pet ambulance or a ride to the vet: the emergency guide's first
    // section says how (AmbuVet, a carrier in a cab, Uber Pet, Lyft).
    if (understand(q).need === 'transport') return 'animal-emergency';
    if (want('emergency-vet')) return exotic ? 'exotic-pet-emergency' : 'animal-emergency';
    if (want('exotic-vet')) return 'exotic-pet-emergency';

    if (want('neonatal')) return 'cats-with-special-needs';
    // "Low-cost cat clinics and trap banks" has its own guide; TNR is the how-to.
    if (/\bclinics?\b|low.?cost|cheap/i.test(q) && !animal('dog') && !/\b(food|feed\w*)\b/i.test(q) && (want('tnr') || want('trap-bank') || want('spay-neuter') || want('low-cost-vet'))) return 'low-cost-clinics-and-trap-banks';
    // TNR is for cats: "stray" is a cat word and a dog word both, so "found a
    // stray dog" went to the community-cat guide. A dog with no cat named is
    // not a TNR question.
    const dogOnly = animal('dog') && !/\b(cats?|kitt\w*|kitty|feline|feral|colony)\b/i.test(q);
    if (!dogOnly && (want('trap-bank') || want('tnr') || want('colony-care') || want('working-cat'))) return 'starting-tnr';

    // Found a cat or dog and asking who will take it: the found side of the
    // lost-and-found guide comes first (chip, flyers, found report).
    if (read.need === 'rescue' && /\b(found|took in|stray)\b/i.test(plainQuestion(q))) {
      if (exotic) return 'lost-and-found-exotic';
      if (animal('dog')) return 'lost-and-found-dog';
      if (animal('cat')) return 'lost-and-found-cat';
    }
    if (want('lost-found') || want('microchip')) {
      if (exotic) return 'lost-and-found-exotic';
      return animal('dog') ? 'lost-and-found-dog' : 'lost-and-found-cat';
    }

    if (want('financial-aid')) return 'help-paying-for-care';
    // "Pet" alone reads as small animals and pet birds; only a named one counts here.
    const namedExotic = exotic && EXOTIC_PET_RE.test(q);
    if (want('food-assistance') || want('owner-support')) {
      if (namedExotic) return 'rehoming-an-exotic-pet';
      return animal('dog') ? 'keeping-your-dog' : 'keeping-your-cat';
    }
    if (want('surrender')) {
      if (namedExotic) return 'rehoming-an-exotic-pet';
      return animal('dog') ? 'keeping-your-dog' : 'keeping-your-cat';
    }

    if (want('spay-neuter') || want('low-cost-vet')) {
      return animal('dog') ? 'low-cost-dog-care' : 'low-cost-clinics-and-trap-banks';
    }

    if (want('retrovirus') || want('medical-special-needs') || want('senior')) {
      if (exotic) return 'exotic-pet-emergency';
      return animal('dog') ? 'keeping-your-dog' : 'cats-with-special-needs';
    }

    // The dog licence is the first section of the low-cost dog care guide.
    if (want('licensing')) return 'low-cost-dog-care';
    if (want('legal')) return exotic ? 'rehoming-an-exotic-pet' : 'dog-behavior-and-legal';
    if (want('behavior-training')) return animal('dog') ? 'dog-behavior-and-legal' : 'keeping-your-cat';
    // Someone to look after a cat or dog for a while: the housing guide's
    // "Somewhere safe for your pet in the meantime", which lists the crisis
    // boarding there is.
    // A hospital stay: the cat or dog guide's "Temporary / crisis care -
    // hospitalization" section. Otherwise, the housing guide's list.
    if (want('boarding') && !exotic && /\b(hospital\w*|surgery|rehab|deploy\w*)\b/i.test(q)) return animal('dog') ? 'keeping-your-dog' : 'keeping-your-cat';
    if (want('boarding') && !exotic && TEMP_CARE_RE.test(q)) return 'keep-your-pet-if-you-lose-your-home';
    if (want('boarding')) return exotic ? 'exotic-boarding-and-planning' : 'keeping-your-cat';
    /*
     * `advocacy` is, in this directory, almost entirely about the shelter's
     * at-risk list: its vocabulary is "at risk, death row, pull, rescue
     * partner, new hope". Someone asking to save an animal before it is put
     * down was being answered with breed-specific rescue, which cannot pull
     * from ACC on their behalf.
     */
    if (want('breed-specific') || /\bbreed[- ]specific|\bbreed rescues?\b/i.test(q)) return 'breed-specific-dog-rescue';
    if (want('advocacy')) return 'save-an-at-risk-animal';

    return null;
  }

  private bestGuide(question: string, signals: Signals): Retrieved['guide'] {
    const routed = this.routeGuide(signals, question);

    // Within the chosen guide, pick the section that best fits the question.
    if (routed === 'found-wildlife' && personBitten(question)) {
      const bite = [...this.chunks.values()].find((c) => c.slug === routed && c.heading.startsWith('If an animal bites or scratches you'));
      if (bite) return { slug: bite.slug, title: bite.title, heading: bite.heading, text: bite.text };
    }
    // Out of a home with a pet to place: the section that says where.
    if (routed === 'keep-your-pet-if-you-lose-your-home' && signals.needs.includes('boarding') && (DISPLACED_RE.test(question) || TEMP_CARE_RE.test(question))) {
      const meanwhile = [...this.chunks.values()].find((c) => c.slug === routed && c.heading.startsWith('Somewhere safe for your pet'));
      if (meanwhile) return { slug: meanwhile.slug, title: meanwhile.title, heading: meanwhile.heading, text: meanwhile.text };
    }
    // Rescue groups: the found-pet guide when someone found the animal (its
    // steps come before handing a cat or dog on); otherwise no guide, rather
    // than whichever guide shares the most words ("cat rescues in Queens"
    // opened the sick-cats section).
    if (understand(question).need === 'rescue' && !routed?.startsWith('lost-and-found')) return null;
    // Someone who found a cat or dog gets the guide's found side, by rule:
    // word matching opened "Lost a dog" for "I found a friendly dog".
    if (routed?.startsWith('lost-and-found') && /\bfound\b|\btook in\b|\bstray\b/i.test(plainQuestion(question)) && !/\b(lost|missing)\b/i.test(plainQuestion(question))) {
      const found = [...this.chunks.values()].find((c) => c.slug === routed && /^Found a\b/.test(c.heading));
      if (found) return { slug: found.slug, title: found.title, heading: found.heading, text: found.text };
    }
    // Giving up a cat or dog: the guide's owner-support section, which is
    // about keeping the pet or rehoming it (word matching chose behaviour).
    if ((routed === 'keeping-your-cat' || routed === 'keeping-your-dog') && signals.needs.includes('surrender') && understand(question).need === 'surrender') {
      const help = [...this.chunks.values()].find((c) => c.slug === routed && c.heading.startsWith('ACC owner support'));
      if (help) return { slug: help.slug, title: help.title, heading: help.heading, text: help.text };
    }
    // And someone who lost one gets the lost side: "my cat is missing" opened
    // "Found a cat" on word matching.
    if (routed?.startsWith('lost-and-found') && /\b(lost|missing|ran away|run away|escaped|got out)\b/i.test(plainQuestion(question))) {
      const lost = [...this.chunks.values()].find((c) => c.slug === routed && /^Lost a\b/.test(c.heading));
      if (lost) return { slug: lost.slug, title: lost.title, heading: lost.heading, text: lost.text };
    }
    // The section for what was asked, by rule, where the guide has one:
    // word matching opened "Dentals for feral cats" for "where can I get my
    // cat neutered" and the behaviour section for "I can't afford to feed my
    // cat" (full audit, 2026-12-18).
    const want = understand(question).need;
    const section = routed && want && !signals.complaint.asked ? SECTION_FOR[want]?.[routed] : undefined;
    if (section) {
      const c = [...this.chunks.values()].find((x) => x.slug === routed && x.heading.startsWith(section));
      if (c) return { slug: c.slug, title: c.title, heading: c.heading, text: c.text };
    }
    if (routed) {
      const inGuide = this.guideIndex
        .search(question, { combineWith: 'OR' })
        .find((h) => (h.id as string).startsWith(`${routed}#`));
      const chunk = this.chunks.get((inGuide?.id as string) ?? `${routed}#0`) ?? this.chunks.get(`${routed}#0`);
      if (chunk) return { slug: chunk.slug, title: chunk.title, heading: chunk.heading, text: chunk.text };
    }

    // A guide the routing turned down for being about another animal is not
    // brought back by word matching ("chicken adoption" got the TNR guide).
    if (this.routeBySignal(signals, question)) return null;
    // Nor when Find help's reader knows what was asked and no guide is about
    // it: "adopt a guinea pig" got the vet-bills guide on shared words.
    if (understand(question).need) return null;
    const hit = this.guideIndex.search(question, { combineWith: 'OR' })[0];
    if (!hit) return null;
    const hitSlug = (hit.id as string).split('#')[0]!;
    if (fitAnimal(hitSlug, signals, question) !== hitSlug) return null;
    const chunk = this.chunks.get(hit.id as string);
    return chunk ? { slug: chunk.slug, title: chunk.title, heading: chunk.heading, text: chunk.text } : null;
  }
}

/**
 * A list that names its leading places (the bird list: the Wild Bird Fund,
 * the Animal Medical Center, Animal Help Now) puts them first in the
 * assistant's cards too, in the same order as the guide.
 */
function leadFirst(orgs: CorpusOrg[], lists: CorpusTopic[] | null, byId: Map<string, CorpusOrg>, limit: number): CorpusOrg[] {
  const lead = (lists ?? []).flatMap((t) => t.lead ?? []).map((id) => byId.get(id)).filter((o): o is CorpusOrg => Boolean(o));
  if (!lead.length) return orgs;
  const ids = new Set(lead.map((o) => o.id));
  return [...lead, ...orgs.filter((o) => !ids.has(o.id))].slice(0, limit);
}

/** Places that lead Find help's list for these boxes, then the rest, in order. */
function leadIds(orgs: CorpusOrg[], lead: string[], byId: Map<string, CorpusOrg>, limit: number): CorpusOrg[] {
  const first = lead.map((id) => byId.get(id)).filter((o): o is CorpusOrg => Boolean(o) && orgs.some((x) => x.id === o!.id));
  const ids = new Set(first.map((o) => o.id));
  return [...first, ...orgs.filter((o) => !ids.has(o.id))].slice(0, limit);
}

/** Guides chosen by the situation, not by a need (routeGuide's own routes). */
/*
 * A guide written for one animal is never the answer for another (full audit,
 * 2026-12-18): "I can no longer keep my chicken" opened the cat guide,
 * "chicken adoption" the TNR guide, "emergancy vet" the dog-care guide. When
 * the routed guide is for another animal, the guide for that kind of help
 * among those that fit, or none: a wrong guide is worse than no guide.
 */
const CAT_GUIDES = new Set(['starting-tnr', 'lost-and-found-cat', 'cats-with-special-needs', 'found-kittens-outside', 'keeping-your-cat', 'low-cost-clinics-and-trap-banks']);
const DOG_GUIDES = new Set(['lost-and-found-dog', 'dog-behavior-and-legal', 'keeping-your-dog', 'low-cost-dog-care', 'breed-specific-dog-rescue']);
const EXOTIC_GUIDES = new Set(['exotic-boarding-and-planning', 'exotic-pet-emergency', 'lost-and-found-exotic', 'rehoming-an-exotic-pet']);
const WILD_GUIDES = new Set(['found-an-injured-bird', 'found-wildlife']);
const EXOTIC_KINDS = ['rabbit', 'small-mammal', 'bird-companion', 'reptile', 'amphibian', 'fish', 'invertebrate', 'farm'];
const WILD_KINDS = ['bird-wild', 'pigeon', 'wildlife', 'marine'];
/** Kinds of help a cat or dog guide answers even when no animal is named. */
const CAT_BY_NATURE = new Set(['tnr', 'trap-bank', 'colony-care', 'working-cat', 'neonatal']);
const DOG_BY_NATURE = new Set(['breed-specific']);

function fitAnimal(guide: string | null, s: Signals, q: string): string | null {
  if (!guide) return null;
  // A person bitten or scratched: the city's advice is about the person.
  if (personBitten(q)) return guide;
  const read = understand(q);
  const named = read.animals as string[];
  const fits = CAT_GUIDES.has(guide) ? ['cat'] : DOG_GUIDES.has(guide) ? ['dog'] : EXOTIC_GUIDES.has(guide) ? EXOTIC_KINDS : WILD_GUIDES.has(guide) ? WILD_KINDS : null;
  if (!fits) return guide;
  // The signals keep "wild": a baby wild rabbit fits the wildlife guide.
  if ([...named, ...(read.animals.length ? s.animals : [])].some((a) => fits.includes(a))) return guide;
  const has = (n: string) => (read.need ? read.need === n : s.needs.includes(n));
  if (!named.length) {
    // What Find help's reader says was asked, not every word's tag: "humane
    // education" tags a trap word and went to the TNR guide.
    const asked = (n: string) => read.need === n;
    if (CAT_GUIDES.has(guide) && [...CAT_BY_NATURE].some(asked)) return guide;
    if (DOG_GUIDES.has(guide) && ([...DOG_BY_NATURE].some(asked) || /\bbreed|husk|pit ?bull|shepherd|retriever|terrier|beagle|poodle|chihuahua|dachshund|bulldog|corgi\b/i.test(q))) return guide;
    if (WILD_GUIDES.has(guide) || EXOTIC_GUIDES.has(guide)) return guide;
  }
  // Another animal, or none named: by the kind of help, among guides for any animal.
  if (named.some((a) => EXOTIC_KINDS.includes(a))) {
    if (has('poison-control') || has('emergency-vet') || has('exotic-vet')) return 'exotic-pet-emergency';
    if (has('surrender')) return 'rehoming-an-exotic-pet';
    if (has('lost-found')) return 'lost-and-found-exotic';
    if (has('boarding')) return 'exotic-boarding-and-planning';
    return null;
  }
  if (named.some((a) => WILD_KINDS.includes(a))) return named.some((a) => a === 'bird-wild' || a === 'pigeon') ? 'found-an-injured-bird' : 'found-wildlife';
  if (has('poison-control') || has('emergency-vet')) return 'animal-emergency';
  if (has('financial-aid')) return 'help-paying-for-care';
  return null;
}

/** Which section of a guide answers a kind of help, by the start of its heading. */
const SECTION_FOR: Record<string, Record<string, string>> = {
  'food-assistance': { 'keeping-your-cat': 'Pet food pantries', 'keeping-your-dog': 'Pet food pantries', 'low-cost-dog-care': 'Pet food', 'help-paying-for-care': 'Food & supply' },
  'spay-neuter': { 'low-cost-clinics-and-trap-banks': 'Citywide', 'low-cost-dog-care': 'Citywide - free / low-cost spay-neuter', 'starting-tnr': 'Spay/neuter' },
  'low-cost-vet': { 'low-cost-clinics-and-trap-banks': 'Citywide', 'low-cost-dog-care': 'ASPCA community veterinary clinics' },
  'financial-aid': { 'keeping-your-cat': 'Vet bills', 'keeping-your-dog': 'Vet bills', 'low-cost-dog-care': 'Vet bills' },
  'behavior-training': { 'keeping-your-cat': 'Behavior / socialization - part B', 'dog-behavior-and-legal': 'Free / low-cost behavior' },
  surrender: { 'rehoming-an-exotic-pet': 'Keep-the-animal help' },
  'owner-support': { 'keeping-your-cat': 'ACC owner support', 'keeping-your-dog': 'ACC owner support', 'rehoming-an-exotic-pet': 'Keep-the-animal help' },
  boarding: { 'keeping-your-cat': 'Temporary / crisis care', 'keeping-your-dog': 'Temporary / crisis care' },
  senior: { 'cats-with-special-needs': 'Senior cats', 'keeping-your-dog': 'Hospice' },
  retrovirus: { 'cats-with-special-needs': 'FeLV' },
  'medical-special-needs': { 'cats-with-special-needs': 'Special-needs' },
  'report-cruelty': { 'report-animal-abuse': 'What to do' },
  licensing: { 'low-cost-dog-care': 'NYC dog license' },
  legal: { 'dog-behavior-and-legal': 'Legal aid' },
  'trap-bank': { 'starting-tnr': 'Free/loaned traps', 'low-cost-clinics-and-trap-banks': 'Trap banks' },
  tnr: { 'starting-tnr': 'Step 1' },
  'colony-care': { 'starting-tnr': 'Step 4' },
  'emergency-vet': { 'animal-emergency': 'Find the nearest', 'exotic-pet-emergency': '24/7' },
  'poison-control': { 'animal-emergency': 'If it swallowed', 'exotic-pet-emergency': 'Poison control' },
};

const SITUATION_GUIDES = new Set([
  'found-kittens-outside', 'pets-in-a-disaster', 'animal-trapped', 'animal-left-alone',
  'leaving-abuse-with-your-pet', 'keep-your-pet-if-you-lose-your-home', 'save-an-at-risk-animal', 'report-animal-abuse',
]);

/** A question compared with a guide's name: letters and digits only. */
function plainKey(s: string): string {
  return s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9]+/g, ' ').trim();
}

/*
 * The animals a question actually names, for the directory filter. The word
 * "pet" alone reads as small animals and pet birds in the need vocabulary,
 * which narrowed "free pet food in the Bronx" to a few places; with no animal
 * named, the filter covers every animal, as the filter panel does unticked.
 */
const NAMED_ANIMAL: Record<string, RegExp> = {
  cat: /\b(cats?|kitt(en|ens|y|ies))\b/i,
  dog: /\b(dogs?|pupp(y|ies)|pups?)\b/i,
  rabbit: /\b(rabbits?|bunn(y|ies))\b/i,
  'small-mammal': /\b(guinea pigs?|hamsters?|gerbils?|ferrets?|chinchillas?|rats?|mice|mouse|hedgehogs?)\b/i,
  'bird-companion': /\b(parrots?|budgies?|cockatiels?|parakeets?|lovebirds?|canar(y|ies)|finch(es)?|pet birds?)\b/i,
  'bird-wild': /\b(birds?|sparrows?|hawks?|owls?|robins?|ducks?|geese|goose|swans?|gulls?)\b/i,
  pigeon: /\b(pigeons?|doves?)\b/i,
  reptile: /\b(reptiles?|turtles?|tortoises?|sliders?|snakes?|lizards?|geckos?|iguanas?|bearded dragons?)\b/i,
  farm: /\b(chickens?|roosters?|goats?|pigs?|sheep|cows?)\b/i,
};
function namedAnimals(animals: string[], q: string): string[] {
  return animals.filter((a) => NAMED_ANIMAL[a]?.test(q));
}
