# Guide audit, January 2027 (run 2027-01-01)

Branch `guide-audit-2027-01`. Pages were read with plain requests (user agent
NYCAnimalRescueBot) and a page reader. Petfinder answers 403 to automated
requests, so its pages "could not be read". Nothing in the site's data or
cards needed a change this month, so this pull request carries only this
report. `npm run typecheck && npm test && npm run evals && npm run build` all
pass (324 tests, 254 of 254 eval checks, 1,078 pages).

## Needs the owner

- **Lincoln Terrace Park Cats is still down.** www.lincolnterraceparkcats.com still redirects to mbah189art.vip, an unrelated Indonesian forum and gambling site. The listing keeps its email, Instagram and forms and has no website. Nothing changed.
- **North Brooklyn Cats' website is up** (https://northbrooklyncats.org, "Home - North Brooklyn Cats"). It was already restored on 2026-12-21, and the record matches, so nothing to do.
- **The Mayor's Alliance crisis page has no link yet.** https://www.animalalliancenyc.org/about-us/crisis/ still says the toolkit "currently is being transferred to another non-profit organization" and that a link will be added once the transition is done. No organization is named. No link yet.
- **Int. 1098 has a new co-sponsor and is still laid over**; neither bill is law, so nothing on the site changes (see section 5).
- Nothing else needs a decision. Merging this pull request only adds the report.

## Possibly missing

Each is in neither `data/orgs/` nor `data/discovered.json`. None has been added. Each needs a look on its own site before it is published.

| Name | Own address | What it does | Area | Taking animals in? | Page that says it |
| --- | --- | --- | --- | --- | --- |
| **Beyond Wild Mobile Vet** (vet, house calls) | https://beyondwildvet.com | At-home vet care for birds, reptiles, small mammals (rabbits, guinea pigs and others), dogs and cats. Phone (929) 362-9363, info@beyondwildvet.com (its own `tel:` and `mailto:` links) | "New York City & surrounding areas" | Not a rescue. Says "Request a Visit" on the page; no hours stated | Its home page, read 2027-01-01 |
| **NJ House Call Vet** (vet, house calls) | https://njhousecallvet.com | In-home care for dogs, cats and exotics; telemedicine, weekend and emergency visits, mobile ultrasound and X-rays. Text or call 862-245-1391 | Based in New Jersey; a search result says it lists all five boroughs. **I did not confirm the borough list on its own page**, so check that before anything is published | Not a rescue; "Weekend & emergency visits" on its home page | Home page, read 2027-01-01 |
| **Earth Angels Canine Rescue** (dog rescue) | Could not be read. Directories give earthangelsnyc.org or earthangelsnyc.com; neither answered | Volunteer dog rescue, 501(c)(3), "serves the 5 boros NYC", 843 Forest Ave, Bronx 10456 (per search-result summaries of its Petfinder page, which answers 403 to robots) | Bronx, all five boroughs | Unknown | Petfinder member page `/member/us/ny/bronx/earth-angels-canine-rescue-ny434/` (could not be read by us). Its phone numbers disagree across directories, so do not use any until a person rings |
| **Brixies Rescue, Inc.** (dog and cat rescue) | https://brixiesrescueinc.net (brixiesrescueinc.org is an unconnected Wix error page) | Adoption group for dogs and cats; application, references and a home check. Its home page banner is a "June & July" adoption special, so the page may be out of date. Directories say most animals go to other states and it takes some surrenders | Bronx 10459 (Petfinder and Adopt-a-Pet) | Unknown. Adopt-a-Pet showed 19 adoptable animals (search summary) | Its home page (read 2027-01-01); Bronx address and phone from Petfinder and Adopt-a-Pet listings (not read directly) |

Already listed, so not reported: All About Rabbits Rescue, Rabbit Rescue & Rehab, New Beginning Animal Rescue, Adore-a-Bullie Paws and Claws, Urban Utopia Wildlife Rehabilitation, the Center for Avian & Exotic Medicine, Long Island Bird & Exotics Vet Clinic, WINORR (a discovery candidate). Not reported: Animal Control NYC & NJ (a paid private pest-control business, not help for an animal's owner).

This month's search covered rabbit rescues in Queens, dog rescues in the Bronx, house-call and exotic vets, pet food pantries (every pantry found is already among the city's 22), and wildlife rehabilitation groups. It did **not** yet cover the other boroughs' cat and dog rescues, reptile rescues, funds for vet bills, crisis boarding or help for older owners. Next month should.

## 1. Contacts (read 2027-01-01)

- **Wild Bird Fund**: (646) 306-2862 (shown as 646-306-2862), "Hours: 9 am to 7 pm", 565 Columbus Ave. Matches. https://www.wildbirdfund.org
- **Animal Medical Center**: "24-Hour Emergency Services (212) 838-8100" on its emergency page. Matches. The page read did not show the 24/7 urgent care line (212) 329-8608, which the 2026-12-09 audit read on AMC's urgent care page; the record keeps it. https://www.amcny.org/hospital/emergency-critical-care/
- **ACC at-risk list**: "posted three times a week, on the evenings of Sunday, Tuesday, and Thursday at 6:00PM and remains viewable for 42 hours" (until noon two days later). Matches the card. https://newhope.shelterbuddy.com/animal/list. nycacc.org's own at-risk page address I tried gave 404, as in December.
- **ASPCA Animal Poison Control** (888) 426-4435, "available 24/7, 365 days a year". **Pet Poison Helpline** (855) 764-7661, 24/7. Both match.
- **311 evacuation pet rules**: "pets too large for carriers will also be allowed, provided those animals are muzzled and controlled on a sturdy leash no longer than four feet. The City will announce when this policy is in effect." Matches. https://www.nyc.gov/site/em/ready/pets.page
- **Urgent Vets Bronx**: its page shows (347) 281-9700 and "OPEN 7 DAYS A WEEK". Nothing differs from the record (every day 10am to 10pm, not 24 hours). No change.
- **AmbuVet**: "OPEN 24 Hours a day, 7 days a week", 24/7 contact 1-800-262-8838, video consult. Matches. https://www.ambuvet.com
- **National DV hotline** 800.799.SAFE (7233) and **Safe Horizon** 1-800-621-4673 (HOPE): both on their own home pages. Match.
- **Oradell Animal Hospital**: its own site (https://www.oradell.com) shows "24/7 ER" and 201-262-0010, which is our record's number. AmbuVet's list still shows (201) 350-1802. The record is right; AmbuVet's list is older.
- **Not re-read from their own pages this month**: the marine stranding hotline (the site I tried showed no number), VEG's "speak with a vet 24 hours" wording, the NYC domestic violence hotline. The weekly check re-confirmed these records on 2026-12-28.

## 2. Cards against guides

Covered by `tests/guide-glance.test.ts`, which passes (contacts from records, safety lines word for word, addresses in the guide). I did not re-read every card line by line this month. No card changed.

## 3. One topic, one set of places

`tests/topics.test.ts`, `tests/one-answer.test.ts`, `tests/full-audit.test.ts` and `tests/wording-bank.test.ts` pass. By hand with the chat harness: "I found a baby squirrel" gives the wildlife list (Animal Help Now, Wild Bird Fund, DEC, Sean Casey, WFF, Island Wildlife; "6 of 15", `/directory?need=wildlife-rehab&animal=wildlife`); "free cat food in Brooklyn" gives "6 of 16", `/directory?need=food-assistance&animal=cat&borough=brooklyn`; "where can I borrow a trap for feral cats" gives the trap list (ASPCA Trap Bank, Neighborhood Cats and others); "I was bitten by a bat" answers with 311. No list was found giving cards from another list. I did not run a question for every list; the tests do.

## 4. Gaps

- No new city page for animals trapped in walls, drains or machinery. Searches found the Mayor's Alliance "trapped" page and private pest-control firms, but no 311, NYPD or Office of Animal Welfare page. The guide is unchanged.
- No new situation without a guide was found this month.

## 5. Council bills (read on Legistar 2027-01-01)

- **Int. 1029-2026** (establishing low-cost veterinary clinics): on the agenda 9/10/2026; referred to the **Committee on Health**; status "Committee"; 20 sponsors (lead: Harvey D. Epstein). No hearing or vote recorded. It would require the Department of Health to run at least one low-cost clinic in every borough (free at or below 30% of area median income or on public assistance; discounted up to 120%). https://legistar.council.nyc.gov/LegislationDetail.aspx?ID=8206779&GUID=574BCB0C-A690-4042-B052-18F55AC70707
- **Int. 1098-2026** (price disclosures by veterinary care facilities): on the agenda 9/24/2026; **Committee on Consumer and Worker Protection**; status "Laid Over in Committee" (hearing held 12/11/2026 per the December audit and press); 23 sponsors now (22 last month); lead Carl Wilson. No vote. https://legistar.council.nyc.gov/LegislationDetail.aspx?ID=8237428&GUID=D390B6A9-4D1E-4B05-9EC0-0680DBB3A67D

Neither is law. Nothing on the site changes. If 1098 passes, prices are still never published here (rule 5); the city's own price website would be a page to link to.

## 6. Mayor's Alliance crisis programme

See "Needs the owner": no link yet.

## 7. Lincoln Terrace Park Cats and North Brooklyn Cats

Lincoln Terrace: still down (redirects to mbah189art.vip). North Brooklyn Cats: site up, already restored.

## 8. AmbuVet's after-hours list against the directory (read 2027-01-01)

Every New York City hospital on the list is a record with a matching number, 24/7 hours and a check date of 2026-12-28 or 2026-12-09, except:

- **Elmhurst Animal Emergency Hospital** (718) 426-4444: still listed by AmbuVet as 24/7. Our record is retired since the reviewer's call on 2026-11-04 (closed). The record is newer than the list; not reverted.
- **Animal Kind** (Brooklyn): AmbuVet says "until 5-7pm", closed Sundays. Our record says Mon-Fri 8am-7pm, Sat 9am-5pm, Sun closed, and it is not an emergency vet. Unchanged.
- **Taconic Veterinary Center** (Cortlandt Manor): AmbuVet itself says it closes at 7pm. Not listed.
- **Oradell**: number differs, our record is right (section 1).
- **Left out on purpose** (far from the city, per CLAUDE.md): Suffolk hospitals (Commack, Selden, Riverhead, West Islip, Huntington), Katonah/Bedford Hills, Brewster, Cornell Stamford, MedVet Norwalk, West Caldwell, Whippany, Red Bank and Eatontown. Nothing new in the nearby ring is missing.
