# Guide audit, December 2026 (second run, 2026-12-21)

This replaces the report of the 2026-12-09 run, whose fixes are already on
`main`. Branch `guide-audit-2026-12`. Network access worked this time: pages
were read with plain requests (user agent NYCAnimalRescueBot) and a page
reader. The weekly check of 2026-12-21 had also just re-confirmed most records.

## Needs the owner

- **North Brooklyn Cats' website is back** (https://northbrooklyncats.org, titled "Home - North Brooklyn Cats"). I restored `website` and `source_urls` on its record. Merging this pull request puts the link back on its listing.
- **Lincoln Terrace Park Cats is still down.** www.lincolnterraceparkcats.com still answers 301 to mbah189art.vip, an unrelated site. Nothing changed; the listing keeps its email, Instagram and forms.
- **The Mayor's Alliance crisis page has no link yet.** It still says the toolkit "is being transferred to another non-profit organization" and that a link will be added to the page. It names no receiving organization.
- Nothing else needs a decision. Merge when ready.

## What was fixed

| Fix | Evidence |
| --- | --- |
| North Brooklyn Cats: `website` and `source_urls` restored through `data/agent-overlay.json`, with a `manual` change-log entry; the "site was down" sentence removed from its notes | The site's own home page: "We're a small nonprofit helping community cats in North Brooklyn, NYC, through Trap-Neuter-Return and adoptions"; its Sunday 1pm to 4pm adoption event at Bushwick Bark and its help-request rules match the notes we hold |

Nothing in `data/orgs/` or `content/guides/` was edited by hand (the import
regenerated `data/orgs/north-brooklyn-cats.json`). No card text changed.

## 1. Contacts (read 2026-12-21)

- **Wild Bird Fund** (646) 306-2862: same number; hours 9 am to 7 pm. The days were not stated in this read; the 2026-12-09 audit read "seven days a week". No holiday notice. https://www.wildbirdfund.org
- **Animal Medical Center** (212) 838-8100: ER "24/7 Emergency & Critical Care", treats "Dogs, Cats, Birds, & Exotic Pets". The page read this time did not show the 24/7 urgent care line (212) 329-8608; the 2026-12-09 audit read it on AMC's urgent care page ("Call us 24/7 at 212-329-8608"), so it stays. The owner's phone confirmation (2026-11-15) that the ER takes critically ill wild birds stands on the call. https://www.amcny.org/emergency
- **ACC at-risk list**: "posted Sunday, Tuesday and Thursday evenings at 6:00 PM", "remains viewable for 42 hours" (Sunday's until Tuesday noon, Tuesday's until Thursday noon, Thursday's until Saturday noon). Matches the card. https://newhope.shelterbuddy.com/animal/list. ACC's contact page sends field services (sick or injured strays) to 311 and gives (212) 788-4000 for general inquiries. It states no 10am to 6pm hours on that page; the cards' 10am to 6pm comes from 311's article, which I did not re-read.
- **ASPCA Animal Poison Control** (888) 426-4435, 24 hours a day, 365 days a year. **Pet Poison Helpline** (855) 764-7661, 24/7. Both match. (Both pages mention fees; none is published here, rule 5.)
- **311 / NYC Emergency Management, pets in evacuations** (https://www.nyc.gov/site/em/ready/pets.page): large pets on transit must be "muzzled and controlled on a sturdy leash no longer than four feet" when the city announces it; "Pets are allowed at all City evacuation centers"; "Only legal pets will be allowed". Matches the disaster card.
- **Urgent Vets Bronx**: not re-read this month's pages beyond a 200 answer; the 2026-12-09 read (Mon to Sun 10 am to 10 pm) stands. No change.
- **VEG**: Millburn (720 Morris Tpke, Short Hills; (908) 258-7519; "OPEN 24/7") re-read. Its address is the one we hold; VEG's old "Union" page now shows Millburn. The other VEG pages were read on 2026-12-09, and the weekly check re-confirmed them today.
- **URvet Care** (own site, phone only, no street addresses): Midtown (646) 221-1200 24/7, Astoria (646) 242-5200 24/7, Upper East Side (646) 535-9220, hours not stated. All match our records. https://www.urvetcare.com
- **Stranding hotlines, Safe Horizon, National DV hotline, NYC DV hotline, AmbuVet**: not re-read from their own pages this run (the NYC health page I tried does not list the hotline). The weekly check re-confirmed all of them against their sites on 2026-12-21; the 2026-12-09 audit read Safe Horizon's and AmbuVet's pages.
- **Could not be read**: nycacc.org's at-risk and injured-stray pages (404 at the addresses I tried), oradellanimal.com (no answer; the record already uses oradellanimalhospital.com's number), rescueandrehab.org (domain does not exist; not one of our listed sites).

## 2. Cards against guides

Covered by `tests/guide-glance.test.ts` (contacts from records, safety lines
copied word for word, addresses present in the guide), which passes. I did not
re-read every card line by line this run.

## 3. One topic, one set of places

`tests/topics.test.ts`, `tests/one-answer.test.ts`, `tests/full-audit.test.ts`
and `tests/wording-bank.test.ts` all pass. By hand: "I found a baby squirrel"
through the assistant harness returns the wildlife list (Animal Help Now, Wild
Bird Fund, DEC, Sean Casey, WFF, Island Wildlife; "6 of 15", linking to
`/directory?need=wildlife-rehab&animal=wildlife`). I did not run a plain
question for every list by hand; the tests do.

## 4. Gaps

- No city page for trapped animals was found. I did not find a new 311, NYPD or Office of Animal Welfare page, but I did not search each site in depth this run. The guide is unchanged.
- No new situation without a guide was found this run.

## 5. Council bills

- **Int. 1029-2026** (establishing low-cost veterinary clinics): introduced 9/10/2026 by Harvey D. Epstein, referred to the **Committee on Health**; 20 sponsors. No hearing or vote recorded. Status "Committee". https://legistar.council.nyc.gov/LegislationDetail.aspx?ID=8206779&GUID=574BCB0C-A690-4042-B052-18F55AC70707
- **Int. 1098-2026** (price disclosures by veterinary care facilities): introduced 9/24/2026 by Carl Wilson, referred to the **Committee on Consumer and Worker Protection**; 22 sponsors. Hearing held **12/11/2026**, then **laid over**. No vote. https://legistar.council.nyc.gov/LegislationDetail.aspx?ID=8237428&GUID=D390B6A9-4D1E-4B05-9EC0-0680DBB3A67D
- Neither is law; nothing on the site changed. If 1098 passed, prices would still not be published here (rule 5).

## 6. Mayor's Alliance "Helping Pets and People in Crisis"

https://www.animalalliancenyc.org/about-us/crisis/ read 2026-12-21: the
programme is described in the past tense; the toolkit "currently is being
transferred to another non-profit organization that will update and modify the
information", and "we will provide access to the updated information via a link
on this page." **No link yet.** The page's only other organization is Urban
Resource Institute (PALS), already listed.

## 7. The two rescues that lost their websites

- **Lincoln Terrace Park Cats**: still down. https://www.lincolnterraceparkcats.com answers 301 to https://mbah189art.vip/ (the unrelated site found on 2026-12-14; I did not open it again).
- **North Brooklyn Cats**: **back**. Restored (see above).

## 8. AmbuVet's after-hours list against the directory

List read 2026-12-21 (39 clinics). Matching ours: Schwarzman/AMC, VEG UES, VEG Chelsea, BluePearl Downtown, Midtown, Brooklyn and Queens, VERG, Animal Kind (a daytime clinic, listed by AmbuVet "until 5-7pm"), VEG Ralph, VEG Williamsburg, GSVS Staten Island, LIVS, VCA Westbury, VEG White Plains, Animal Specialty Center, VEG Greenwich, VEG Clifton, VEG Union (now Millburn), GSVS Woodbridge, Oradell, BluePearl Paramus, VEG Paramus.

Differences, none changed:

- **Elmhurst Animal Emergency Hospital**: the list still shows it 24/7; our record is closed (a reviewer's call, 2026-11-04). The record is newer.
- **Oradell**: the list gives (201) 350-1802; we use (201) 262-0010 from Oradell's own site, as the record notes.
- **URvet**: the list shows "URvet Care (Upper)" at 1432 2nd Ave with (646) 221-1200; URvet's own site gives that number to Midtown and (646) 535-9220 to the Upper East Side, as we do.
- **On the list, not in our directory** (all outside the city and far; left out on purpose, as in CLAUDE.md): West Hills (Huntington), VEG Commack, Animal Emergency Service (Selden), East End (Riverhead), Veterinary Medical Center of Long Island (West Islip), Katonah Bedford, Guardian (Brewster), Taconic (listed "until 7pm", not 24 hours), MedVet Norwalk, Cornell Stamford, AERA West Caldwell, Red Bank, GSVS Eatontown, Eclipse (Whippany).
- **In our directory, not on the list**: VEG Hoboken, Nanuet, Princeton, New Dorp, Carle Place, Urgent Vets Queens and Bronx, and others added from the hospitals' own sites.

## Checks run

`npm run import` (changed only North Brooklyn Cats' record, the corpus and the data-quality report), then `npm run typecheck && npm test && npm run evals && npm run build`: all pass (254/254 eval checks; 1074 pages; 35,280 internal links resolve).
