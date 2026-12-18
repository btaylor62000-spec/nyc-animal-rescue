/**
 * The import.
 *
 *   npm run import
 *
 * Reads the three workbooks and the wildlife document, produces one JSON file
 * per organization under data/orgs/, the guide pages under content/guides/,
 * the JSON Schema, and a data-quality report.
 *
 * Re-runnable and idempotent: running it twice on unchanged sources produces
 * byte-identical output, so `git status` after an import is a real signal that
 * something in the sources changed.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
// The 2020-12 entry point, matching the $schema the generated schema declares.
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

import type { Org } from '../../src/types.ts';
import { MAIN_SOURCES, readDirectory, type DraftOrg } from './directory.ts';
import { GUIDE_ORG_SOURCES, extractGuideOrgs } from './guide-orgs.ts';
import { pantryOrgs } from './pantries.ts';
import { mergeOrgs } from './merge.ts';
import { OVERRIDES, PARENT_PREFIXES, REMOVED } from './overrides.ts';
import { GUIDANCE_ONLY, isListed } from '../../src/data/listing.ts';
import { FIND_HELP, LEADS, TOPICS, topicHref, topicIdsByKey } from '../../src/data/guide-listings.ts';
import { GUIDE_TIERS } from '../../src/data/guides.ts';
import { attachGeo } from '../geo/attach.ts';
import { isNycZip } from '../../src/data/geo.ts';
import { isRescueGroup } from './taxonomy.ts';

/** The city's zip centres, for the assistant to place a zip written in a question. */
/**
 * Driving times to emergency vets by zip (scripts/geo/drive-times.ts), for the
 * assistant. Read as measured; the import never touches the network.
 */
function driveTimes(): unknown {
  try {
    const t = JSON.parse(readFileSync('data/drive-times.json', 'utf8'));
    return { measuredOn: t.measuredOn, hospitals: t.hospitals, minutes: t.minutes };
  } catch {
    return undefined;
  }
}

function nycZipCentres(): Record<string, [number, number]> {
  const all: Record<string, [number, number]> = existsSync('data/zip-centroids.json')
    ? JSON.parse(readFileSync('data/zip-centroids.json', 'utf8')).zips
    : {};
  return Object.fromEntries(Object.entries(all).filter(([z]) => isNycZip(z)));
}
import { applyPrivacyHolds } from './privacy.ts';
import { buildAllGuidePages, unusedTabs, writeGuidePages } from './guide-pages.ts';
import { ORG_SCHEMA } from './schema.ts';
import { buildReport } from './report.ts';
import { buildOrgCorpus, chunkGuide, type CorpusGuide } from './corpus.ts';
import { applyOverlay, loadOverlay } from '../agent/overlay.ts';
import { discoveredOrgs, unpublishedCandidateCount } from './discovered.ts';
import { applyCorrections, loadSubmissions, submissionToOrg } from './community.ts';
import { fixUrl, fixUrlsInText } from '../../src/data/url-fixes.ts';
import { withoutPrices } from '../../src/data/prices.ts';
import { plainWords } from '../../src/data/plain-words.ts';
import type { TagTrace } from './tag.ts';

const ORGS_DIR = 'data/orgs';
const GUIDES_DIR = 'content/guides';
const REPORTS_DIR = 'build/reports';
const STALE_DAYS = 90;

const KEY_ORDER = Object.keys(ORG_SCHEMA.properties);

/** Stable key order, so re-running produces byte-identical files. */
function stableStringify(value: unknown): string {
  return `${JSON.stringify(value, orderedReplacer, 2)}\n`;
}
function orderedReplacer(this: unknown, _key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value) && 'id' in (value as object) && 'name' in (value as object)) {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of KEY_ORDER) if (k in src) out[k] = src[k];
    for (const k of Object.keys(src)) if (!(k in out)) out[k] = src[k];
    return out;
  }
  return value;
}

/**
 * Link programme-level records to the organization they belong to, so the site
 * can show "part of Animal Care Centers of NYC" rather than presenting a
 * fragment as an independent group.
 */
function linkParents(orgs: Org[]): number {
  const byId = new Set(orgs.map((o) => o.id));
  let linked = 0;
  for (const org of orgs) {
    if (org.parent_org) continue;
    for (const rule of PARENT_PREFIXES) {
      if (org.id === rule.parent) break;
      if (!rule.prefix.test(org.name)) continue;
      if (!byId.has(rule.parent)) break;
      org.parent_org = rule.parent;
      linked++;
      break;
    }
  }
  return linked;
}

function applyOverrides(orgs: Org[]): string[] {
  const byId = new Map(orgs.map((o) => [o.id, o]));
  const applied: string[] = [];
  const missing: string[] = [];

  for (const ov of OVERRIDES) {
    const org = byId.get(ov.id);
    if (!org) {
      missing.push(ov.id);
      continue;
    }
    if (ov.addAnimals) org.animals = [...new Set([...org.animals, ...ov.addAnimals])];
    if (ov.addNeeds) org.needs = [...new Set([...org.needs, ...ov.addNeeds])];
    if (ov.removeNeeds) org.needs = org.needs.filter((n) => !ov.removeNeeds!.includes(n));
    if (ov.set) Object.assign(org, ov.set);
    applied.push(ov.id);
  }

  if (missing.length) {
    // A stale override is a silent no-op otherwise, which is how curated fixes
    // rot. Fail loudly instead.
    throw new Error(
      `Overrides reference ids that no longer exist: ${missing.join(', ')}.\n` +
        'Either the record was renamed or the override is obsolete; update scripts/import/overrides.ts.',
    );
  }
  return applied;
}

function main(): void {
  console.log('Reading source workbooks…');

  const drafts: DraftOrg[] = [];
  for (const spec of MAIN_SOURCES) {
    const rows = readDirectory(spec);
    console.log(`  ${spec.label.padEnd(7)} ${String(rows.length).padStart(3)} directory rows`);
    drafts.push(...rows);
  }

  const traces = new Map<string, TagTrace[]>();
  const untagged: Array<{ id: string; name: string; fields: string[]; origin: string }> = [];
  const mainOrgs: Org[] = drafts.map((d) => {
    const { _trace, _untagged, _origin, ...org } = d;
    traces.set(org.id, _trace);
    if (_untagged.length) untagged.push({ id: org.id, name: org.name, fields: _untagged, origin: _origin });
    return org;
  });

  let guideOrgs: Org[] = [];
  for (const spec of GUIDE_ORG_SOURCES) {
    const found = extractGuideOrgs(spec);
    guideOrgs = guideOrgs.concat(found);
  }
  console.log(`  guide   ${String(guideOrgs.length).padStart(3)} organizations extracted from guide prose`);

  // Candidates from the monthly discovery run. They go through the same merge,
  // so anything already in the directory under another name folds into it
  // rather than appearing twice.
  //
  // Only on request. Publishing them is a decision that has not been made
  // (most are outside the city), and while it is pending every plain import
  // -- including the ones the workflows run -- must not quietly make it.
  const publishDiscovered = process.argv.includes('--publish-discovered');
  const discovered = discoveredOrgs(undefined, publishDiscovered);
  const heldBack = publishDiscovered ? 0 : unpublishedCandidateCount();
  if (discovered.length) {
    console.log(`  found   ${String(discovered.length).padStart(3)} unverified candidates from discovery, marked for publishing by a person`);
  }
  if (heldBack) {
    console.log(`  (${heldBack} discovery candidates held back; mark one with "publish": true, or pass --publish-discovered for all)`);
  }

  // What visitors have added through the site. Additions are merged like any
  // other record; corrections are applied at the end, after the overlay.
  const submissions = loadSubmissions();
  const additions = submissions.filter((s) => s.kind === 'add').map(submissionToOrg);
  if (submissions.length) {
    console.log(`  visitor ${String(additions.length).padStart(3)} additions and ${submissions.length - additions.length} corrections from data/community/`);
  }

  // The city's pet food pantry programme. Human food pantries, so they are in
  // none of the rescue research, but they are where someone who cannot afford
  // to feed their pet is actually sent.
  const pantries = pantryOrgs();
  if (pantries.length) {
    console.log(`  pantry  ${String(pantries.length).padStart(3)} pantries in the city pet food programme`);
  }

  console.log('De-duplicating…');
  const merge = mergeOrgs([...mainOrgs, ...guideOrgs, ...discovered, ...additions, ...pantries]);
  console.log(`  ${mainOrgs.length + guideOrgs.length} -> ${merge.orgs.length} (${merge.merged.length} clusters merged)`);

  const applied = applyOverrides(merge.orgs);
  console.log(`  ${applied.length} curated overrides applied`);
  console.log(`  ${linkParents(merge.orgs)} programme records linked to a parent organization`);

  console.log('Applying privacy holds…');
  const privacy = applyPrivacyHolds(merge.orgs);
  console.log(`  ${privacy.removals.length} personal contact details withheld`);

  // Whatever the weekly checks have learned since the last import. Applied
  // last, so re-running the import never discards the agent's work.
  const overlay = loadOverlay();
  const overlayIds = Object.keys(overlay.entries);
  if (overlayIds.length) {
    const known = new Set(merge.orgs.map((o) => o.id));
    const applied = merge.orgs.filter((o) => overlay.entries[o.id]);
    merge.orgs = merge.orgs.map((o) => applyOverlay(o, overlay.entries[o.id]));
    const orphaned = overlayIds.filter((id) => !known.has(id));
    console.log(
      `Applied automated updates to ${applied.length} record(s)` +
        (orphaned.length ? `; ${orphaned.length} overlay entr(ies) no longer match a record: ${orphaned.slice(0, 5).join(', ')}` : ''),
    );
  }

  // Visitors' corrections, last of all: the latest word on a contact wins,
  // and the record is labelled as carrying it.
  const corrections = applyCorrections(merge.orgs, submissions);
  if (corrections.applied.length || corrections.orphaned.length) {
    console.log(
      `Applied ${corrections.applied.length} visitor correction(s)` +
        (corrections.orphaned.length ? `; ${corrections.orphaned.length} refer to records that no longer exist: ${corrections.orphaned.slice(0, 5).join(', ')}` : ''),
    );
  }

  // Rescue groups, from the tags every source, override and correction left.
  for (const org of merge.orgs) {
    org.needs = org.needs.filter((n) => n !== 'rescue');
    if (isRescueGroup(org)) org.needs.push('rescue');
  }

  // Known address corrections, after every source has had its say, so a link
  // fixed once stays fixed whichever workbook it comes back from. The change
  // log is history and is left as it was.
  for (const org of merge.orgs) {
    if (org.website) org.website = fixUrl(org.website);
    const seenUrl = new Set<string>();
    org.intake_urls = org.intake_urls
      .map((i) => ({ ...i, url: fixUrl(i.url) }))
      .filter((i) => !seenUrl.has(i.url) && seenUrl.add(i.url));
    org.source_urls = [...new Set(org.source_urls.map(fixUrl))];
    if (org.notes) org.notes = plainWords(withoutPrices(fixUrlsInText(org.notes)));
    // No prices anywhere a reader can see: src/data/prices.ts says why.
    if (org.status_note) org.status_note = withoutPrices(org.status_note);
  }

  // Organizations taken off the site entirely (overrides.ts, REMOVED).
  for (const r of REMOVED) {
    if (!merge.orgs.some((o) => o.id === r.id)) throw new Error(`REMOVED names "${r.id}", which no source produces any more. Delete the entry in overrides.ts.`);
  }
  merge.orgs = merge.orgs.filter((o) => !REMOVED.some((r) => r.id === o.id));

  // A place on the map for distance sorting, once every address is final.
  const geo = attachGeo(merge.orgs);
  console.log(`  ${geo.address} placed by street address, ${geo.zip} by zip code centre`);

  // Ids are file names and URLs; a duplicate silently loses a record.
  const idCounts = new Map<string, number>();
  for (const org of merge.orgs) idCounts.set(org.id, (idCounts.get(org.id) ?? 0) + 1);
  const duplicateIds = [...idCounts].filter(([, n]) => n > 1);
  if (duplicateIds.length) {
    throw new Error(
      `Duplicate record ids after merging: ${duplicateIds.map(([id, n]) => `${id} (x${n})`).join(', ')}`,
    );
  }

  console.log('Validating against the schema…');
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  // Typed as a plain predicate: Ajv's inferred type guard would otherwise
  // narrow `org` to `never` in the failure branch.
  const validate = ajv.compile(ORG_SCHEMA) as ((data: unknown) => boolean) & { errors?: unknown };
  const failures: string[] = [];
  for (const org of merge.orgs) {
    if (validate(org)) continue;
    failures.push(`${org.id}: ${ajv.errorsText(validate.errors as never, { separator: '; ' })}`);
  }
  if (failures.length) {
    console.error(`\n${failures.length} record(s) failed validation:\n`);
    for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
    process.exitCode = 1;
    return;
  }
  console.log(`  ${merge.orgs.length} records valid`);

  // --- write -------------------------------------------------------------
  mkdirSync(ORGS_DIR, { recursive: true });
  mkdirSync(GUIDES_DIR, { recursive: true });
  mkdirSync(REPORTS_DIR, { recursive: true });
  mkdirSync('schema', { recursive: true });

  // Clear generated files so a removed source row does not leave an orphan.
  for (const f of readdirSync(ORGS_DIR)) if (f.endsWith('.json')) rmSync(`${ORGS_DIR}/${f}`);
  for (const f of readdirSync(GUIDES_DIR)) if (f.endsWith('.md')) rmSync(`${GUIDES_DIR}/${f}`);

  const sorted = [...merge.orgs].sort((a, b) => a.id.localeCompare(b.id));

  /*
   * Records are written one file per id, so two records sharing an id means
   * one is silently destroyed by the other -- and the loss is invisible,
   * because the file count still looks plausible. That is exactly how a bare
   * discovery candidate replaced the real "Rescue NYC" record. Merging should
   * make this impossible; this is here so that if it ever becomes possible
   * again the import stops instead of quietly deleting an organization.
   */
  const seenIds = new Map<string, string>();
  const collisions: string[] = [];
  for (const org of sorted) {
    const prev = seenIds.get(org.id);
    if (prev) collisions.push(`${org.id} (${prev} / ${org.name})`);
    else seenIds.set(org.id, org.name);
  }
  if (collisions.length) {
    throw new Error(
      `${collisions.length} record(s) share an id and would overwrite each other: ${collisions.join('; ')}`,
    );
  }

  for (const org of sorted) writeFileSync(`${ORGS_DIR}/${org.id}.json`, stableStringify(org), 'utf8');
  console.log(`Wrote ${sorted.length} files to ${ORGS_DIR}/`);

  writeFileSync('schema/org.schema.json', `${JSON.stringify(ORG_SCHEMA, null, 2)}\n`, 'utf8');

  const pages = buildAllGuidePages(sorted).map((p) => ({ ...p, markdown: plainWords(withoutPrices(fixUrlsInText(p.markdown))) }));
  writeGuidePages(pages, GUIDES_DIR);
  console.log(`Wrote ${pages.length} guide pages to ${GUIDES_DIR}/`);

  // The corpus the chat assistant retrieves against, generated here so it can
  // never drift from what the site publishes.
  const orgCorpus = buildOrgCorpus(sorted);
  const lineLabel = new Map(GUIDE_TIERS.flatMap((t) => t.lines).map((l) => [l.slug, l.label]));
  const guideCorpus: CorpusGuide[] = pages.map((p) => ({
    slug: p.slug,
    title: p.title,
    label: lineLabel.get(p.slug) ?? p.title,
    summary: p.summary,
    topics: p.topics,
    chunks: chunkGuide(p.markdown, p.title),
  }));
  // Every list at the foot of a guide, with its places, so the assistant
  // answers a topic from exactly the list the guide and Find help show
  // (owner, 2026-11-17). Built from this run's records, not the old files.
  const topicIds = topicIdsByKey(sorted.filter(isListed));
  // Where each listed place is, by the directory's own borough and zip rule
  // (src/data/area.ts), so a borough or zip in a question narrows a list
  // exactly as the directory's filter does.
  const listed = sorted.filter(isListed);
  const areas = Object.fromEntries(listed.map((o) => [o.id, { boroughs: o.boroughs, citywide: o.citywide, zips: o.zips, needs: o.needs, animals: o.animals }]));
  const topics = TOPICS.map((t) => ({ key: t.key, guide: t.guide, heading: t.heading, need: t.need ?? null, ids: topicIds[t.key]!, lead: t.block.lead ?? [], filterable: Boolean(t.plain || t.block.cityPantries || t.block.notCityPantries), main: FIND_HELP[t.guide] !== null && FIND_HELP[t.guide] !== undefined && t.key === `${t.guide}.${FIND_HELP[t.guide]}`, href: topicHref(t) }));
  writeFileSync(
    'data/chat-corpus.json',
    `${JSON.stringify({ orgs: orgCorpus, guides: guideCorpus, topics, leads: LEADS, areas, zipCentres: nycZipCentres(), driveTimes: driveTimes() }, null, 0)}\n`,
    'utf8',
  );
  const closedOut = sorted.filter((o) => o.status === 'retired' || o.status === 'relocated').length;
  const guidanceOut = sorted.filter((o) => GUIDANCE_ONLY.has(o.id)).length;
  const unverifiedOut = sorted.filter((o) => o.check_status === 'new-unverified').length;
  console.log(
    `Wrote data/chat-corpus.json (${orgCorpus.length} organizations, ` +
      `${guideCorpus.reduce((n, g) => n + g.chunks.length, 0)} guide sections; ` +
      `${closedOut} closed or relocated, ${guidanceOut} guidance-only reporting lines and ${unverifiedOut} not yet verified are excluded)`,
  );

  const report = buildReport({
    orgs: sorted,
    merge,
    privacy,
    untagged,
    traces,
    guidePages: pages.map((p) => ({
      slug: p.slug,
      title: p.title,
      bytes: Buffer.byteLength(p.markdown, 'utf8'),
      redactions: p.redactions,
    })),
    unusedTabs: unusedTabs(),
    staleDays: STALE_DAYS,
  });
  writeFileSync(`${REPORTS_DIR}/data-quality.md`, report, 'utf8');

  // A machine-readable trace of why each tag was applied, for debugging rules.
  writeFileSync(
    `${REPORTS_DIR}/tagging-trace.json`,
    `${JSON.stringify(Object.fromEntries([...traces].sort((a, b) => a[0].localeCompare(b[0]))), null, 2)}\n`,
    'utf8',
  );

  console.log(`Wrote ${REPORTS_DIR}/data-quality.md`);
  console.log('\nDone.');
}

main();
