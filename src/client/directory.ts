/**
 * Directory search and filtering.
 *
 * Every card is already in the page, so filtering is a DOM pass with no
 * network and no rendering. Only free-text search needs the index, and that is
 * fetched the first time someone types -- a visitor who only taps "Brooklyn"
 * and "Emergency vet" never downloads it.
 *
 * Filter state lives in the URL so a result list can be shared or bookmarked.
 *
 * The search behaviour itself lives in ../data/search.ts, shared with the
 * tests and with the chat assistant's server-side retrieval.
 */
import type MiniSearch from 'minisearch';
import { buildIndex, runSearch, type SearchRecordLike } from '../data/search.ts';
import { placeIn, servesBoroughs, servesZip } from '../data/area.ts';
import { understand, personBitten, BITTEN_ANSWER } from '../data/understand.ts';
import { guidesFor, type GuideTopics } from '../data/guide-match.ts';
import { EMERGENCY_QUERY, compareKeys, distanceMiles, rankKey, type Origin } from '../data/rank.ts';
import { openLabel, openState } from '../data/schedule.ts';
import { checkPosition } from '../data/position.ts';
import { driveLabel, minutesFrom, nearestZip, type DriveTable } from '../data/drive.ts';
import { compareListing, hasNeed, lastResort, leadFor, servesAnimals, type Lead } from '../data/topics.ts';

interface FilterState {
  q: string;
  animal: Set<string>;
  borough: Set<string>;
  need: Set<string>;
  confidence: Set<string>;
  zip: string;
  phone: boolean;
  activeOnly: boolean;
  /**
   * Any of these needs, from a guide's link only ("a vet or a shelter will scan
   * a chip"). The filter panel's needs must all match; these need only one.
   */
  anyNeed: Set<string>;
}

/** How many results are drawn at once. All 428 made a page 132,000px tall on a phone. */
const PAGE = 20;

const form = document.getElementById('filters') as HTMLFormElement | null;
const list = document.getElementById('results') as HTMLElement | null;
const searchInput = document.getElementById('q') as HTMLInputElement | null;
const summary = document.getElementById('results-summary');
const emptyState = document.getElementById('no-results');
const searchForm = searchInput?.closest('form') as HTMLFormElement | null;

if (form && list) {
  const cards = Array.from(list.querySelectorAll<HTMLLIElement>('li.card'));

  // Read each card's facets once; the DOM is not queried again while typing.
  const meta = new Map<string, {
    el: HTMLLIElement;
    animals: string[];
    needs: string[];
    boroughs: string[];
    zips: string[];
    citywide: boolean;
    confidence: string;
    status: string;
    hasPhone: boolean;
    verified: number;
    order: number;
    hours: string | null;
    outside: boolean;
    geo: { lat: number; lon: number; precision: 'address' | 'zip' } | null;
  }>();

  const split = (v: string | undefined) => (v ? v.split(',').filter(Boolean) : []);

  cards.forEach((el, order) => {
    const id = el.dataset.orgId!;
    meta.set(id, {
      el,
      animals: split(el.dataset.animals),
      needs: split(el.dataset.needs),
      boroughs: split(el.dataset.boroughs),
      zips: split(el.dataset.zips),
      citywide: el.dataset.citywide === '1',
      confidence: el.dataset.confidence ?? 'Low',
      status: el.dataset.status ?? 'active',
      hasPhone: el.dataset.hasPhone === '1',
      verified: el.dataset.verified ? Date.parse(el.dataset.verified) : 0,
      order,
      hours: el.dataset.hours ?? null,
      outside: el.dataset.outside === '1',
      geo: el.dataset.lat && el.dataset.lon
        ? { lat: Number(el.dataset.lat), lon: Number(el.dataset.lon), precision: el.dataset.geo === 'zip' ? 'zip' : 'address' }
        : null,
    });
  });

  // Set by a guide's link; cleared with the filters, since the panel cannot show it.
  let anyNeed = new Set(new URLSearchParams(location.search).getAll('anyneed'));
  // A named list (`?list=`, one or several): exactly the places a guide lists,
  // written into the page at build time from the same rule (topics.ts).
  let topicLists: Record<string, { heading: string; ids: string[] }> = {};
  try {
    topicLists = JSON.parse(document.getElementById('topic-lists')?.textContent ?? '{}');
  } catch {
    topicLists = {};
  }
  let listKeys = new URLSearchParams(location.search).getAll('list').filter((k) => topicLists[k]);
  let topicLeads: Lead[] = [];
  try {
    topicLeads = JSON.parse(document.getElementById('topic-leads')?.textContent ?? '[]');
  } catch {
    topicLeads = [];
  }
  const listIds = () => (listKeys.length ? new Set(listKeys.flatMap((k) => topicLists[k]!.ids)) : null);
  // Set by a Find help button: the guide for this list, shown above it.
  let guideFromUrl = new URLSearchParams(location.search).get('guide') ?? '';

  // What the search box's words were read as, when they name a kind of help.
  let understood: ReturnType<typeof understand> | null = null;
  let index: MiniSearch<SearchRecordLike> | null = null;
  let indexLoading: Promise<void> | null = null;

  async function loadIndex(): Promise<void> {
    if (index) return;
    if (indexLoading) return indexLoading;
    indexLoading = (async () => {
      const url = list!.dataset.indexUrl ?? '/search-index.json';
      const records: SearchRecordLike[] = await (await fetch(url)).json();
      index = buildIndex(records);
    })();
    return indexLoading;
  }

  function readState(): FilterState {
    const data = new FormData(form!);
    return {
      q: searchInput?.value.trim() ?? '',
      animal: new Set(data.getAll('animal') as string[]),
      borough: new Set(data.getAll('borough') as string[]),
      need: new Set(data.getAll('need') as string[]),
      confidence: new Set(data.getAll('confidence') as string[]),
      zip: (data.get('zip') as string | null)?.trim() ?? '',
      phone: data.get('phone') === '1',
      activeOnly: data.get('active') === '1',
      anyNeed,
    };
  }

  function writeUrl(state: FilterState): void {
    const params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    for (const [key, set] of [
      ['animal', state.animal], ['borough', state.borough],
      ['need', state.need], ['confidence', state.confidence],
    ] as const) {
      for (const v of set) params.append(key, v);
    }
    for (const v of state.anyNeed) params.append('anyneed', v);
    for (const k of listKeys) params.append('list', k);
    if (guideFromUrl) params.set('guide', guideFromUrl);
    if (state.zip) params.set('zip', state.zip);
    if (state.phone) params.set('phone', '1');
    if (state.activeOnly) params.set('active', '1');
    const qs = params.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }

  function applyUrlToForm(): void {
    const params = new URLSearchParams(location.search);
    const q = params.get('q');
    if (q && searchInput) searchInput.value = q;
    const zip = params.get('zip');
    if (zip) (form!.elements.namedItem('zip') as HTMLInputElement).value = zip;

    for (const name of ['animal', 'borough', 'need', 'confidence'] as const) {
      const wanted = new Set(params.getAll(name));
      if (!wanted.size) continue;
      form!.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((el) => {
        el.checked = wanted.has(el.value);
      });
    }
    for (const name of ['phone', 'active'] as const) {
      if (params.get(name) === '1') {
        const el = form!.querySelector<HTMLInputElement>(`input[name="${name}"]`);
        if (el) el.checked = true;
      }
    }
  }

  const hasAll = (have: string[], want: Set<string>) => {
    for (const w of want) if (!have.includes(w)) return false;
    return true;
  };

  async function run(updateUrl = true): Promise<void> {
    const typed = readState();
    // A zip or borough typed into the search box filters by place, exactly as
    // the filter panel does; only the other words are searched (src/data/area.ts).
    // Unless the words are an organization's name: "Harlem Cats" is a group,
    // not cats in Harlem.
    const lowered = typed.q.toLowerCase();
    const isName = lowered.length >= 4 && [...meta.values()].some((m) => m.el.dataset.name?.toLowerCase().includes(lowered));
    const place = isName ? { zip: null, boroughs: [] as string[], rest: typed.q } : placeIn(typed.q);
    // Words that name a kind of help are read as Find help's boxes
    // (src/data/understand.ts, shared with the assistant), so "borrow a trap
    // for a cat in the Bronx" shows exactly what ticking Borrow a trap, Cat
    // and The Bronx shows. Word search is for everything else: a name, a
    // street, a word no box covers.
    // An organization's whole name is still a name search ("Rehome by Adopt
    // a Pet"); a kind of help that is only part of a name ("adopt a pet",
    // "poison control") is the boxes.
    const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const wholeName = [...meta.values()].some((m) => plain(m.el.dataset.name ?? '') === plain(typed.q));
    const read = wholeName || !typed.q ? null : understand(typed.q);
    understood = read?.need ? read : null;
    const state: FilterState = {
      ...typed,
      q: understood ? '' : place.rest,
      zip: typed.zip || (understood ? understood.zip : place.zip) || '',
      borough: new Set([...typed.borough, ...(understood ? understood.boroughs : place.boroughs)]),
      need: new Set([...typed.need, ...(understood ? [understood.need!] : [])]),
      animal: new Set([...typed.animal, ...(understood?.animals ?? [])]),
    };

    // Text search narrows first, and also supplies the relevance order.
    let matched: Set<string> | null = null;
    let rank: Map<string, number> | null = null;
    let strength: Map<string, number> | null = null;
    if (state.q) {
      await loadIndex();
      // People type whole situations -- "injured pigeon brooklyn" -- not
      // keywords. Requiring every term is precise when it works and useless
      // when it does not, so we try AND first and widen to OR when that leaves
      // too little to choose from. MiniSearch still ranks documents matching
      // more terms higher, so the best answers stay on top either way.
      const hits = runSearch(index!, state.q);
      matched = new Set(hits.map((h) => h.id));
      rank = new Map(hits.map((h, i) => [h.id, i]));
      // Close matches and loose ones: with a place to sort by, distance orders
      // within each, so "cat rescue 10026" does not open with the nearest
      // rabbit rescue just because it is close.
      const top = hits[0]?.score ?? 0;
      strength = new Map(hits.map((h) => [h.id, h.score >= top * 0.4 ? 0 : 1]));
      // A query that matches nothing fuzzily still deserves a substring pass,
      // so "bluepearl" finds "BluePearl" and a partial zip still works.
      if (matched.size === 0) {
        const needle = state.q.toLowerCase();
        for (const [id, m] of meta) {
          if (m.el.dataset.name?.toLowerCase().includes(needle)) matched.add(id);
        }
      }
    }

    // A person bitten: 311, as the assistant gives (understand.ts).
    if (typed.q && personBitten(typed.q)) matched = new Set(BITTEN_ANSWER);

    showGuideHints(typed.q);

    let shown = 0;
    const visible: Array<{ id: string; m: NonNullable<ReturnType<typeof meta.get>> }> = [];

    const inList = listIds();
    for (const [id, m] of meta) {
      let ok = true;
      if (matched && !matched.has(id)) ok = false;
      if (ok && inList && !inList.has(id)) ok = false;
      // A place that names no animal serves them all (topics.ts): the same
      // rule as the guides' lists and the assistant.
      if (ok && state.animal.size && !servesAnimals(m.animals, state.animal)) ok = false;
      // Each ticked need, counting what it brings (Poison control brings the
      // emergency vets): the same rule as the guides and the assistant.
      if (ok && state.need.size && ![...state.need].every((n) => hasNeed(m.needs, n))) ok = false;
      if (ok && state.anyNeed.size && !m.needs.some((n) => state.anyNeed.has(n))) ok = false;
      // Boroughs are an OR: someone in Queens wants anything serving Queens.
      if (ok && state.borough.size) ok = servesBoroughs(m, state.borough);
      if (ok && state.confidence.size && !state.confidence.has(m.confidence)) ok = false;
      // A zip shows its whole borough plus everything citywide; the ordering
      // below puts what is near the zip first. See src/data/area.ts for why
      // stored zips must not hide anything.
      if (ok && state.zip) ok = servesZip(m, state.zip);
      if (ok && state.phone && !m.hasPhone) ok = false;
      if (ok && state.activeOnly && m.status !== 'active') ok = false;

      m.el.hidden = !ok;
      if (ok) {
        shown++;
        visible.push({ id, m });
      }
    }

    // With a location, or when the reader needs a vet now, the shared ranking
    // (src/data/rank.ts, also the assistant's) decides: open now, then nearest,
    // then firmest evidence. Search relevance comes last, so the nearest
    // relevant place wins rather than the best-worded far one.
    const emergency = state.need.has('emergency-vet') || state.need.has('poison-control') || EMERGENCY_QUERY.test(typed.q);
    const now = new Date();
    // A zip typed into the filters orders from that zip too, unless the
    // reader has already given a closer origin (their location, or the
    // "nearest to zip" box). Showing the whole borough is only useful if what
    // is around the corner comes first.
    filterZipOrigin = null;
    lastZip = state.zip;
    if (!origin && /^\d{5}$/.test(state.zip)) {
      const c = (await centres())[state.zip];
      if (c) filterZipOrigin = { lat: c[0], lon: c[1] };
    }
    const from = origin ?? filterZipOrigin;
    // The zip to measure driving time from: the one typed, or the one nearest
    // the reader's location.
    driveNow = null;
    if (from) {
      const table = await loadDrive();
      const typed = originFromZip && nearZip ? nearZip.value.trim() : !origin && /^\d{5}$/.test(state.zip) ? state.zip : null;
      const zip = typed ?? (origin && table ? nearestZip(origin, await centres(), table) : null);
      driveNow = minutesFrom(zip, table);
    }
    showDistances();
    if (from || emergency) {
      const keyOf = (id: string, m: (typeof visible)[number]['m']) => {
        const k = rankKey({ id, needs: m.needs, hours: m.hours, status: m.status, confidence: m.confidence, geo: m.geo, outside: m.outside }, { origin: from, now, emergency, drive: driveNow });
        // Search wording only breaks ties: the query has already narrowed the
        // list, and among what is left, open, near and well evidenced matter.
        return [strength?.get(id) ?? 0, ...k, rank?.get(id) ?? 0, m.order];
      };
      const keys = new Map(visible.map(({ id, m }) => [id, keyOf(id, m)]));
      // A list's leading places stay first even when nearest-first: the
      // poison lines have no address, and would otherwise sink below every vet.
      const leadNow = state.need.size === 1 ? leadFor(topicLeads, [...state.need][0], state.animal) : [];
      const leadRank = (id: string) => { const i = leadNow.indexOf(id); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
      // A last resort (ACC for rescue groups) stays last, however near.
      const last = (id: string) => (lastResort(id, state.need) ? 1 : 0);
      visible.sort((a, b) => leadRank(a.id) - leadRank(b.id) || last(a.id) - last(b.id) || compareKeys(keys.get(a.id)!, keys.get(b.id)!));
      for (const { m } of visible) list!.appendChild(m.el);
      describeOrder(emergency);
      page(visible.map((v) => v.m.el), true);
      finish(shown, updateUrl, state);
      return;
    }
    describeOrder(false);

    // Best match first when there is a query; then firmest evidence; then the
    // most recently verified. Someone in a hurry should meet the surest entry.
    const lead = state.need.size === 1 ? leadFor(topicLeads, [...state.need][0], state.animal) : [];
    // A named list keeps its own order until there is a place to measure
    // from: the guide and the assistant show the bird list as the Wild Bird
    // Fund, the Animal Medical Center, Animal Help Now, then the rest.
    const listOrder = listKeys.length ? new Map(listKeys.flatMap((k) => topicLists[k]!.ids).map((id, i) => [id, i] as const)) : null;
    visible.sort((a, b) => {
      if (listOrder && !rank) {
        const la = listOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const lb = listOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        if (la !== lb) return la - lb;
      }
      if (rank) {
        const ra = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return ra - rb;
      }
      // Without a location, places in the city first (owner, 2026-11-15): this
      // sort runs as soon as the page loads, and "most recently verified" put
      // a Long Island hospital checked that morning at the top of the list.
      // A list's leading places first (the bird list, poisoning), then the
      // site's one order (topics.ts), as on the guide and in the assistant.
      if (lead.length) {
        const la = lead.indexOf(a.id);
        const lb = lead.indexOf(b.id);
        if (la !== lb) return (la < 0 ? Number.MAX_SAFE_INTEGER : la) - (lb < 0 ? Number.MAX_SAFE_INTEGER : lb);
      }
      return compareListing(
        { outside: a.m.outside, confidence: a.m.confidence, name: a.m.el.dataset.name ?? '', last: lastResort(a.id, state.need) },
        { outside: b.m.outside, confidence: b.m.confidence, name: b.m.el.dataset.name ?? '', last: lastResort(b.id, state.need) },
      );
    });
    for (const { m } of visible) list!.appendChild(m.el);
    page(visible.map((v) => v.m.el), true);
    finish(shown, updateUrl, state);
  }

  // --- paging and the landing panel ---------------------------------------------
  // Twenty at a time, then "Show more". And with nothing asked yet, no list at
  // all: whatever was "best evidenced" (the at-risk list, a dogfighting tip
  // line) is not what anyone came for, so the page asks what they need first.
  const moreBtn = document.getElementById('show-more') as HTMLButtonElement | null;
  const landing = document.getElementById('need-picker');
  const browseBtn = document.getElementById('browse-all') as HTMLButtonElement | null;
  let ordered: HTMLElement[] = [];
  let limit = PAGE;
  let browsing = false;

  function asked(): boolean {
    const p = new URLSearchParams(location.search);
    return browsing || Boolean(searchInput?.value.trim()) || origin !== null ||
      anyNeed.size > 0 || listKeys.length > 0 || Boolean(guideFromUrl) || ['animal', 'borough', 'need', 'confidence', 'zip', 'phone', 'active'].some((k) => p.has(k)) ||
      !!form!.querySelector('input:checked') || Boolean((form!.elements.namedItem('zip') as HTMLInputElement | null)?.value.trim());
  }

  function page(els: HTMLElement[], reset: boolean): void {
    ordered = els;
    if (reset) limit = PAGE;
    const open = asked();
    if (landing) landing.hidden = open;
    list!.hidden = !open;
    const bar = document.querySelector<HTMLElement>('.results-bar');
    if (bar) bar.hidden = !open;
    els.forEach((el, i) => { el.hidden = i >= limit; });
    if (moreBtn) {
      const left = els.length - limit;
      moreBtn.hidden = !open || left <= 0;
      moreBtn.textContent = `Show ${Math.min(PAGE, left)} more (${left} not shown yet)`;
    }
  }
  moreBtn?.addEventListener('click', () => {
    const first = ordered[limit];
    limit += PAGE;
    page(ordered, false);
    first?.querySelector<HTMLElement>('a')?.focus();
  });
  browseBtn?.addEventListener('click', () => {
    browsing = true;
    page(ordered, true);
    list!.querySelector<HTMLElement>('li:not([hidden]) a')?.focus();
  });

  // A search that names a situation gets the guide for it above the
  // organizations: the steps first, then who to call.
  const hintBox = document.getElementById('guide-hints');
  let guideTopics: GuideTopics[] = [];
  try {
    guideTopics = JSON.parse(document.getElementById('guide-topics')?.textContent ?? '[]');
  } catch {
    guideTopics = [];
  }
  function showGuideHints(q: string): void {
    if (!hintBox) return;
    const named = guideTopics.filter((g) => g.slug === guideFromUrl);
    const found = [...named, ...(q ? guidesFor(q, guideTopics) : []).filter((g) => g.slug !== guideFromUrl)];
    hintBox.replaceChildren();
    hintBox.hidden = found.length === 0;
    for (const g of found) {
      const a = document.createElement('a');
      a.className = 'guide-hint';
      a.href = `/guides/${g.slug}`;
      const label = document.createElement('span');
      label.className = 'guide-hint__label';
      label.textContent = 'Guide: what to do';
      const title = document.createElement('strong');
      title.textContent = g.title;
      const summary = document.createElement('span');
      summary.className = 'guide-hint__summary';
      summary.textContent = g.summary;
      a.append(label, title, summary);
      hintBox.append(a);
    }
  }

  function finish(shown: number, updateUrl: boolean, state: FilterState): void {
    if (summary && understood && !listKeys.length) {
      // Say which boxes the words were read as, so the reader can check them
      // against the filter panel (owner, 2026-11-17).
      const label = (name: string, value: string) =>
        form!.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)?.closest('label')?.textContent?.replace(/\(\d+\)/g, '').trim() ?? value;
      const parts = [label('need', understood.need!), ...understood.animals.map((a) => label('animal', a)), ...understood.boroughs.map((b) => label('borough', b))];
      if (understood.zip) parts.push(understood.zip);
      summary.textContent = `Showing ${parts.join(' · ')}: ${shown === 1 ? '1 place' : `${shown} places`}`;
    } else if (summary && listKeys.length) {
      // A named list says which list it is, so the count can be compared with the guide's.
      const names = [...new Set(listKeys.map((k) => topicLists[k]!.heading))].join(' and ');
      summary.textContent = `${names}: ${shown === 1 ? '1 place' : `${shown} places`}`;
    } else if (summary) {
      summary.textContent =
        shown === meta.size
          ? `Showing all ${shown} resources`
          : shown === 1
            ? `1 of ${meta.size} resources matches`
            : `${shown} of ${meta.size} resources match`;
    }
    if (emptyState) emptyState.hidden = shown !== 0;
    if (updateUrl) writeUrl({ ...state, q: searchInput?.value.trim() ?? state.q, zip: (form!.elements.namedItem('zip') as HTMLInputElement | null)?.value.trim() ?? '', borough: new Set(new FormData(form!).getAll('borough') as string[]) });
  }

  // JS takes over submission; without it the form still works as a GET.
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void run();
  });
  searchForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    void run();
  });
  form.addEventListener('change', () => void run());

  let typingTimer: number | undefined;
  searchInput?.addEventListener('input', () => {
    window.clearTimeout(typingTimer);
    typingTimer = window.setTimeout(() => void run(), 160);
  });

  document.getElementById('clear-filters')?.addEventListener('click', () => {
    form.reset();
    anyNeed = new Set();
    guideFromUrl = '';
    listKeys = [];
    if (searchInput) searchInput.value = '';
    void run();
  });

  const toggle = document.getElementById('filters-toggle');
  const narrow = window.matchMedia('(max-width: 899px)');

  function setFiltersOpen(open: boolean): void {
    if (open) form!.removeAttribute('hidden');
    else form!.setAttribute('hidden', '');
    toggle?.setAttribute('aria-expanded', String(open));
    if (toggle) toggle.textContent = open ? 'Hide filters' : 'Show filters';
  }

  toggle?.addEventListener('click', () => setFiltersOpen(form.hasAttribute('hidden')));

  // On a phone the filter panel would push the results off the screen, so it
  // starts collapsed -- but only once JavaScript can reopen it. Without JS the
  // server-rendered panel stays visible and usable.
  if (narrow.matches) {
    const params = new URLSearchParams(location.search);
    const arrivedFiltered = ['animal', 'borough', 'need', 'confidence', 'zip', 'phone', 'active']
      .some((k) => params.has(k));
    setFiltersOpen(arrivedFiltered);
  }
  narrow.addEventListener('change', (e) => {
    if (!e.matches) form.removeAttribute('hidden');
  });

  // --- nearest to me ---------------------------------------------------------
  // The location is asked for only when the button is tapped, kept in memory,
  // and never written to the address bar or sent anywhere: the sorting happens
  // here, on the reader's own device.
  let origin: Origin | null = null;
  const nearZip = document.getElementById('near-zip') as HTMLInputElement | null;
  let zipCentres: Record<string, [number, number]> | null = null;
  let originFromZip = false;
  let filterZipOrigin: Origin | null = null;
  // Driving times by zip (src/data/drive.ts), fetched the first time someone
  // orders by distance, and the minutes from their zip for this run.
  let driveTable: DriveTable | null = null;
  let driveNow: Map<string, number> | null = null;
  async function loadDrive(): Promise<DriveTable | null> {
    if (!driveTable) {
      try {
        driveTable = await (await fetch('/drive-times.json')).json();
      } catch {
        // Straight-line distance still orders the list without it.
        return null;
      }
    }
    return driveTable;
  }
  /** The zip in force for this run, from the filter panel or the search box. */
  let lastZip = '';
  async function centres(): Promise<Record<string, [number, number]>> {
    if (!zipCentres) {
      try {
        zipCentres = await (await fetch('/zip-centres.json')).json();
      } catch {
        // Ordering by distance is a nicety; filtering still works without it.
        return {};
      }
    }
    return zipCentres!;
  }
  const nearBtn = document.getElementById('near-me') as HTMLButtonElement | null;
  const nearNote = document.getElementById('near-me-note');
  const orderLabel = document.getElementById('results-order');

  function describeOrder(emergency: boolean): void {
    if (!orderLabel) return;
    const typedZip = lastZip;
    const where = origin
      ? originFromZip && nearZip ? `nearest to ${nearZip.value.trim()}` : 'nearest to you'
      : `nearest to ${typedZip}`;
    const parts = [emergency ? 'Open now first' : null, origin || filterZipOrigin ? (emergency && driveNow ? `${where} by car` : where) : null].filter(Boolean) as string[];
    orderLabel.textContent = parts.length
      ? `${parts.join(', then ')}, then strongest evidence`
      : searchInput?.value.trim() ? 'Best match first' : 'Strongest evidence first';
  }

  function showDistances(): void {
    const from = origin ?? filterZipOrigin;
    for (const [id, m] of meta) {
      const span = m.el.querySelector<HTMLElement>('.card__distance');
      if (!span) continue;
      if (!from || !m.geo) {
        span.hidden = true;
        continue;
      }
      const miles = distanceMiles(from, m.geo);
      const shown = miles < 10 ? miles.toFixed(1) : String(Math.round(miles));
      const mins = driveNow?.get(id);
      // A zip code's centre is not the door; say so. Driving time first where
      // we measured it: it is what decides where to go in an emergency.
      span.textContent = mins !== undefined ? `${driveLabel(mins)} · ${shown} mi` : `${m.geo.precision === 'zip' ? 'about ' : ''}${shown} mi`;
      span.title = mins !== undefined
        ? 'By car from the middle of your zip code, without traffic; distance as the crow flies'
        : m.geo.precision === 'zip' ? 'Measured to the centre of its zip code' : 'Measured to its street address, as the crow flies';
      span.hidden = false;
    }
  }

  // --- nearest to a zip code ---------------------------------------------------
  // For everyone who keeps location services off: type a zip, and results are
  // ordered from the middle of it. Not a filter -- the nearest hospital may be
  // over a borough line -- and nothing about it leaves the page.
  nearZip?.addEventListener('input', async () => {
    const zip = nearZip.value.trim();
    if (!/^\d{5}$/.test(zip)) {
      if (originFromZip) {
        origin = null;
        originFromZip = false;
        if (nearNote) nearNote.hidden = true;
        showDistances();
        void run(false);
      }
      return;
    }
    const c = (await centres())[zip];
    if (nearNote) nearNote.hidden = false;
    if (!c) {
      if (nearNote) nearNote.textContent = `${zip} is not a New York City zip code we know.`;
      return;
    }
    origin = { lat: c[0], lon: c[1] };
    originFromZip = true;
    if (nearBtn) nearBtn.textContent = 'Nearest to me';
    if (nearNote) nearNote.textContent = `Distances are from the middle of ${zip}, straight-line and approximate.`;
    showDistances();
    void run(false);
  });

  if (nearBtn && 'geolocation' in navigator) {
    nearBtn.hidden = false;
    nearBtn.addEventListener('click', () => {
      if (origin) {
        origin = null;
        nearBtn.textContent = 'Nearest to me';
        if (nearNote) nearNote.hidden = true;
        showDistances();
        void run(false);
        return;
      }
      nearBtn.disabled = true;
      nearBtn.textContent = 'Finding you…';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          nearBtn.disabled = false;
          // A phone can report the wrong place: a cell tower miles off, a VPN
          // abroad, yesterday's fix. Check before trusting it, and say why.
          const check = checkPosition(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
          if (nearNote) {
            nearNote.hidden = false;
            nearNote.textContent = `${check.note} Your location stays on this device.`;
          }
          if (!check.use) {
            nearBtn.textContent = 'Nearest to me';
            nearZip?.focus();
            return;
          }
          origin = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          originFromZip = false;
          if (nearZip) nearZip.value = '';
          nearBtn.textContent = 'Stop sorting by distance';
          showDistances();
          void run(false);
        },
        (err) => {
          nearBtn.disabled = false;
          nearBtn.textContent = 'Nearest to me';
          if (nearNote) {
            nearNote.hidden = false;
            nearNote.textContent =
              err.code === err.PERMISSION_DENIED
                ? 'Location is switched off or blocked for this site. Type your zip code in the box instead.'
                : 'Your phone could not find your location just now. Type your zip code in the box instead.';
          }
          nearZip?.focus();
        },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
      );
    });
  }

  // --- open now ----------------------------------------------------------------
  // Built pages cannot know the time, so a daytime vet's "Not open overnight"
  // becomes "Open now · until 7pm" or "Closed now · opens 9am" here. Hours this
  // cannot read with certainty keep the plain tag.
  function refreshOpenTags(): void {
    const now = new Date();
    for (const m of meta.values()) {
      const tag = m.el.querySelector<HTMLElement>('[data-open-tag]');
      if (!tag) continue;
      const label = openLabel(openState(m.hours, now), now);
      if (label) tag.textContent = label;
    }
  }
  refreshOpenTags();
  window.setInterval(refreshOpenTags, 60_000);

  applyUrlToForm();
  void run(false).then(() => {
    // Arrived from a guide's "nearest" link, or with filters already chosen: on
    // a phone the intro and search box pushed the first result below the
    // middle of the screen, so go straight to the results.
    const params = new URLSearchParams(location.search);
    const bar = document.querySelector<HTMLElement>('.results-bar');
    if (params.get('near') === '1') {
      bar?.classList.add('results-bar--ask');
      if (nearNote && !origin) {
        nearNote.hidden = false;
        nearNote.textContent = 'To see the closest first, tap “Nearest to me” or type your zip code.';
      }
    }
    if (bar && (params.get('near') === '1' || (narrow.matches && asked()))) bar.scrollIntoView({ block: 'start' });
  });
}
