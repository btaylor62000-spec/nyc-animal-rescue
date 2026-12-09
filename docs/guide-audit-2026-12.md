# Guide audit, December 2026

Run 2026-12-09, in place of the scheduled 2026-12-01 run, which failed at once
on a usage limit. Branch `guide-audit-2026-12`.

**Read this first: much of this audit could not be done from here.** The
cloud session's network policy refused most organizations' own websites
(`CONNECT tunnel failed, response 403`, "host not allowed for this
session"): 36 of the 38 smaller organizations the cards name, and 14 vet
hospital sites. Those are listed below as **not checked**. That says nothing
about whether they are open or closed. The session also had no push access
to the repository. See *What needs a person*.

## What was fixed

| Fix | Why | Evidence |
| --- | --- | --- |
| The assistant reads "who do I call" last (`src/data/understand.ts`) | "My dog ate rat poison, who do I call?" got 311, NYPD Crime Stoppers and the Better Business Bureau instead of poison control. The generic "who do I call" rule beat the situation. "Referral" asked for by name keeps its place | Assistant harness, before and after; new cases in `tests/one-answer.test.ts`; new eval `rat-poison-who-do-i-call` |
| A named pet that ate poison goes to the emergency guide (`src/chat/retrieve.ts`) | "My dog ate rat poison" was sent to the **wildlife** guide on the word "rat" | Same eval |
| Four more wordings read correctly | "Legal help with my dog" read as owner support. "My partner hurts me and my pet" and "where can my pet stay" named no kind of help, so they fell to word search and gave poison control and exotic vets. "A vet for my parrot" was not read as an exotic vet | `tests/one-answer.test.ts` |
| VIP Petcare and DEC link to their listings (`CARD_ALIASES`) | The low-cost dog care card names VIP Petcare and the wildlife card names DEC; neither linked | Card text scan of every `GLANCE` string through `linkNames` |
| **Safe Horizon's 24/7 hotline first** | The leaving-abuse card sends survivors to Safe Horizon, and the only number we showed, (212) 577-7700, is its head office in business hours. Added 800-621-4673 (HOPE) first, labelled "24/7 hotline (HOPE)"; the head-office number is kept and labelled. Overlay, `manual` change-log entry | https://www.safehorizon.org/contact-us/: "Call the Hotline 800-621-4673 (HOPE)"; "contact our administrative headquarters during business hours at 212-577-7700" |
| **VEG Carle Place's address** is 210 Glen Cove Road 2A, not 204b | Its own page, read in a browser: "210 Glen Cove Road 2A, Carle Place, NY 11514"; "204" is not on the page. Phone and 24/7 unchanged. Changed through `data/agent-overlay.json` with a `manual` change-log entry; geocoded again and drive times re-measured, as the drive-times test requires | https://www.veg.com/locations/new-york/carle-place |

Nothing in `data/orgs/` or `content/guides/` was edited by hand.

## 1. Contacts

### Emergency vets (own sites, read in a browser where they draw numbers with JavaScript)

**Confirmed, no change:**

- **AmbuVet** (800) 262-8838: "AmbuVet is OPEN 24 Hours a day, 7 days a
  week". Its video page: "While we cannot diagnose or prescribe, we can
  certainly take a look at your pet through video". "Video Consult 24/7" is
  in its contact block. https://www.ambuvet.com
- **VEG**: all 14 VEG hospitals we list match on phone (from the page as a
  reader sees it, not VEG's raw markup), 24/7 and address, except Carle
  Place's address (fixed above). Every page: "Call and speak with a
  veterinarian 24 hours a day to get your medical questions answered."
  No VEG closures. https://www.veg.com/locations/new-york (and each page)
- **BluePearl** Brooklyn, Downtown, Midtown, Queens, Paramus: phone, 24/7,
  address match. https://bluepearlvet.com/hospital/…
- **Animal Specialty Center** (Yonkers), **Long Island Veterinary
  Specialists**, **Oradell**: match.
- **Urgent Vets Bronx**: its site still says Mon–Sun 10:00 am – 10:00 pm,
  (347) 281-9700. No change. https://urgent-vets.com/urgent-vets-bronx
- **Urgent Vets Queens**: (718) 507-5600, "OPEN 24 HOURS", 32-33 Junction
  Blvd. Match. The second number we publish, (718) 305-4791, is not on its
  site today. It stays: a reviewer rang it on 2026-11-04 and it reaches the
  Queens hospital, and a person's check is newer than a page that leaves it
  out.

**Not checked (site refused by the session's network):** URvet Care
Astoria, Midtown and Upper East Side; Garden State Veterinary Services
Woodbridge and Staten Island (gsvs.org); VCA Westbury; VERG; InstaVet; Long
Island Bird & Exotics; Center for Avian & Exotic Medicine; Animal Kind; Bond
Vet; CompleteCare; the three One Love records; Vinegar Hill. Fifth Avenue has
no website. For GSVS Woodbridge and Staten Island, VCA Westbury, VERG and
Animal Kind, AmbuVet's list gives the same phone and address as ours. That
is not their own site.

### Birds, wildlife, ACC, poison control

- **Wild Bird Fund** (646) 306-2862: matches. "We are open seven days a week,
  from 9 AM to 7 PM". "If you find a sick or injured bird or small mammal
  during our open hours, please bring them in, no call or appointment
  needed." It treats pigeons and squirrels; a campaign page adds "Squirrels,
  opossums and turtles too!". After hours: a ventilated box overnight, no
  food or water, bring it in at opening. No December holiday hours posted.
  The number is "a message line, someone will get back to you", not answered
  live, and "we are not able to pick up wildlife". Its site says nothing on
  pet birds. https://www.wildbirdfund.org
- **Animal Medical Center**: (212) 838-8100 and the 24-hour ER match ("24
  hours a day, 7 days a week, 365 days a year"). Its urgent care page: "Call
  us 24/7 at 212-329-8608", which confirms that line. The ER page's heading is
  "24/7 Emergency & Critical Care for Dogs, Cats, Birds, & Exotic Pets"; the
  site speaks only of companion birds, so the owner's phone confirmation
  (2026-11-15) that the ER takes critically ill wild birds stands on the call,
  as before. **The third number we list, (212) 838-7053, is on no AMC page
  read today** (see *What needs a person*). AMC's old ER address
  amcny.org/emergency-and-critical-care/ now returns 404; nothing on this
  site links to it. https://www.amcny.org/pet-owners/specialities/emergency-critical-care/
- **ACC** (212) 788-4000: matches. The at-risk schedule is on ACC's New Hope
  portal (linked from nycacc.org): "posted three times a week, on the evenings
  of Sunday, Tuesday, and Thursday at 6:00PM and remains viewable for 42
  hours", Sunday's until Tuesday at noon, and so on. This matches the guide.
  adopt@nycacc.org, Rehoming Your Pet, food and supplies ("Supplies (food,
  litter, harness, etc.)"), and "Assistance with tenant/landlord disputes,
  including NYCHA issues" are all on its pages. Sick or injured strays: ACC's
  own pages say "Field Services: Please contact 311" and, out of hours or for
  a sick, injured or dangerous animal, 911. The **10am to 6pm comes from 311's
  page** (quoted in the trapped-animal guide), not ACC's; the card says "ACC
  takes reports through 311, 10am to 6pm", which matches that. Also seen, for
  a person to weigh: surrender is "by appointment only" through a
  questionnaire; the Bronx Resource Center "is temporarily closed"; Brooklyn
  ACC "will reopen in 2027". ACC's Lost & Found page says checks are "8am –
  8pm" while its locations page gives 10am–6pm, so ACC contradicts itself.
  https://www.nycacc.org
- **DEC Region 2**: (718) 482-4900 is "General Information"; (844) 332-3267 is
  the "24/7 Law Enforcement Dispatch Center: 1-844-DEC-ECOs", so it answers at
  any hour, not only after hours. The "Mon-Fri 8:30am-4:45pm" on our record is
  not on the pages read. DEC's Region 2 table also lists "After-hour
  Emergencies (800) 847-7332", which we do not have. Neither was changed: a
  person should decide which line the card's "Dispatch, any hour" should use.
  https://dec.ny.gov
- **Animal Help Now**: matches ("Find assistance for a wildlife emergency or
  conflict"). https://ahnow.org
- **Not checked (refused by the session's network):** ASPCA Animal Poison
  Control, Pet Poison Helpline, NY Marine Rescue Center's stranding hotline,
  NOAA's stranding hotline, NYTTS, Cottontail Cottage, NYC Pigeon Rescue
  Central. Urban Wildlife Alliance shows robots a bot check. **The poison
  control and stranding lines are emergency contacts and were not confirmed
  this month.**

### Other organizations the cards name

Checked: **RedRover Relief** (916) 429-2457, urgent care grants, matches
(https://redrover.org/relief). **Frankie's Friends**: emergency or specialty
care grants, application required, matches
(https://www.frankiesfriends.org/apply-for-assistance-3).

**Not checked (refused by the session's network), 36:** Itty Bitty City
Kitties, Cat Castle, Kittens and Barbells (its website on record is still a
Squarespace staging address, dolphin-coyote-9c2r.squarespace.com; whether it
has a real domain now is open), Petco Love Lost, 911 Parrot Alert, Rabbit
Rescue & Rehab, Long Island Parrot Society, All About Rabbits Rescue, Bunnies
& Beyond, Earthlings NYC, Animal Haven (both records), The Pet Fund,
CareCredit, Scratchpay, ASPCA Spay/Neuter and the South Bronx clinic, The
Toby Project (both records), HSNY, Vetco, VIP Petcare, Sean Casey, Neighborhood
Cats, Bideawee FCI and Manhattan Adoption Center, NY Cat Warriors, Tavi &
Friends, Little Wanderers, KittyKind, Bronx Tails, Empty Cages Collective,
K9Kastle, Saint Spiro (Facebook), NY Bully Crew, Northeast Avian Rescue.

### City pages, hotlines and crisis help

- **311 evacuation (pets)**: both conditions the card states match. "You must
  have the pet muzzled and controlled on a sturdy leash. When an evacuation
  order is declared, you can bring a legal pet too large for a carrier." and
  "Only legal pets are allowed in evacuation centers. Service animals are
  always allowed." https://portal.311.nyc.gov/article/?kanumber=KA-02717.
  NYC Emergency Management adds that the leash must be "no longer than four
  feet" (https://www.nyc.gov/site/em/ready/pets.page, read through a
  summarising fetcher, as nyc.gov refuses automated browsers). Not added: a
  person may want the card to say it.
- **Sick or injured strays**: 311's Injured or Sick Animal article: "During
  business hours, ACC accepts reports of sick or injured stray dogs, puppies,
  cats, and kittens" ... "between 10 AM and 6 PM, except for City holidays."
  Matches the cards. https://portal.311.nyc.gov/article/?kanumber=KA-01789
- **Animal abuse** (311 KA-02224): "Call 911 to report animal abuse in
  progress." Matches.
- **Code Blue** (311 KA-01037, KA-02501): 32°F or lower, including wind
  chill; shelters and drop-in centres take people without the usual intake;
  pets are on the "What Not To Bring" list (service animals allowed); DHS:
  "does not allow pets of any type to reside in shelter". The Code Blue tip
  was removed from the cards at the owner's request and is not reopened.
  For the owner's information: a Mayor's Office release of 2025-12-17
  announced "Allowing pets at three drop-in centers across the city during
  Code Blue emergencies", with a policy to follow. No published DHS policy
  was found, so nothing was changed.
- **NYC domestic violence hotline** (800) 621-4673, 24/7: matches (311
  KA-01217; Safe Horizon's own page). The city now calls it "NYC's 24-hour
  Hope Hotline". The old ENDGBV hotlines address
  (nyc.gov/site/endgbv/help/hotlines.page) returns 404; the record's address
  is a different one and could not be opened from here.
- **Safe Horizon: fixed** (see the table at the top). (212) 577-7700 is its
  head office, business hours only.
- **Mayor's Alliance "Helping Pets and People in Crisis" may have ended.**
  The Alliance's About page lists it among past programmes, in the past
  tense: "The program provided assistance to individuals and families fleeing
  domestic violence; seniors requiring medical care outside of their home;
  and families facing eviction". (212) 252-2350 is the Alliance's general
  line. https://www.animalalliancenyc.org/about-us/. The keeping-your-cat
  card names it for "Boarding in a crisis". **Not changed**: the page did not
  load when this run tried to read it a second time, and a status change is
  for a person. See *What needs a person*.
- **NYPD Crime Stoppers**: 800-577-TIPS on NYPD's page on nyc.gov. Matches.
- **Not checked (refused by the session's network):** the National Domestic
  Violence Hotline (thehotline.org), URI PALS (urinyc.org), PAWS NY
  (pawsny.org). The city's animal welfare page still describes PAWS NY's
  "Hospital Respite Program", which the card says.

## 2. Cards against guides

- **Safety lines, contacts, addresses**: `tests/guide-glance.test.ts` passes
  (every `never`/`remember` line word for word in its guide, contacts are
  records, no phone number or price in card prose, every address in the guide).
- **Every time and day a card states** was compared with its guide (a script
  over every `GLANCE` string). All are in the guide, only written
  differently ("9am-7pm" against "9am to 7pm", "6:00 PM" against "6pm"):
  ACC strays 10am to 6pm (trapped guide, 311's words), Urgent Vets Bronx
  10am to 10pm, AMC 24 hours (exotic guide), the NYC DV hotline 24 hours,
  the at-risk list Sunday, Tuesday and Thursday at 6pm, the ASPCA same-day
  waitlist at 6am, FCI's 7-day helpdesk.
- **Every organization a card names links** to its listing, after the two
  aliases above. Named without a listing, on purpose or with nothing to link
  to: NYC Parks and the Urban Park Rangers (reached through 311, which the
  card says), the NYPD Emergency Service Unit (news reports only), the
  National Cat Behavior Helpline (its email is in the guide), Nationwide,
  Uber and Lyft. "VEG" and "ASPCA community clinics" name several listings,
  so they are left unlinked like "ASPCA" in the guides.

## 3. One topic, one set of places

`tests/topics.test.ts` and `tests/one-answer.test.ts` pass. The assistant's
retrieval (`scripts/dev/chat-harness.ts`'s handler) was asked one plain
question for each of the 49 lists at the foot of a guide, and its cards
compared with that list.

- Before the fixes, 41 of 49 gave cards from their list; now 47 do.
- Fixed in this branch: "my dog ate rat poison, who do I call?" (gave
  reporting lines), "I need legal help with my dog", "where is a vet for my
  parrot?", "I am losing my home, where can my pet stay?", "my partner hurts
  me and my pet" (gave exotic vets).
- **Still not from the list (needs a decision):**
  - "somewhere safe for my pet during an evacuation": no kind of help is
    read, so word search gives AMC, poison control and AmbuVet. Reading
    "evacuation" as boarding is a guess about what someone evacuating wants.
  - "my neighbor was evicted and left their dog alone": read as *legal*, so
    it gives reporting lines and a law firm, not the left-alone guide's
    boarding list. The guide's first answer is 311, not boarding, so the
    list itself may be the wrong one for this guide.
- Forms (`intake_urls`) come from the record on the listing page, and the
  lists, Find help and the assistant are built from the same records, so they
  cannot differ in content. Note: the assistant's cards carry the website, not
  the forms; a form reaches someone through the listing page.

## 4. Gaps

Situations people arrive with that no guide covers (pet death and grief, and
what is legal to keep, are left out at the owner's decision of 2026-11-15):

1. **A person bitten or scratched by a bat, a stray or a wild animal.**
   "A bat bit my son" and "there's a bat in my bedroom" get wildlife
   rehabbers. Nothing tells them to see a doctor and report it to the Health
   Department through 311. The dog guide covers bites by dogs only. This is
   the most urgent gap.
2. **A pet in a hot (or freezing) car.** The disaster guide has one line
   ("Call 911 if you see a pet or a child in a hot car"); the assistant gives
   vets for "a dog locked in a hot car".
3. **A dog left outside in the cold.** "My neighbor leaves his dog outside in
   the freezing cold" gives emergency vets, not the abuse guide's report route.
4. **A loose farm animal or horse in the city** (rooster, goat, chicken).
   "A rooster is loose on my street" gives unrelated groups.

**Trapped animal:** no city page yet. 311's knowledge base
(searched for "trapped animal", "animal stuck", "animal in wall", "animal
rescue", "cat stuck", "animal trapped in") and the Office of Animal Welfare's
pages have nothing on an animal stuck in a wall, drain or machinery. The
nearest are 311's Wild Animal article ("Call 911 if the wild animal is
currently creating an immediate threat to public safety") and Injured or Sick
Animal (911 for immediate danger). Nothing contradicts the guide's 911 / 311 /
animalwelfare@cityhall.nyc.gov path, so the guide is unchanged.

## 5. Council bills

**Neither could be confirmed on an official page.** The Council's
legislation site, https://legistar.council.nyc.gov, could not be reached from
this session (a TLS failure, then "502 upstream request failed"; its API was
refused by the network). council.nyc.gov names neither bill in its press
releases or on the sponsors' pages. Nothing on the site was changed.

What could be found, **unofficial, from news search results only**:

- **Int. 1029-2026**, "Establishing low-cost veterinary clinics": sponsor
  Council Member Harvey Epstein; introduced 2026-09-10 and referred to the
  Committee on Health; no hearing as of early December 2026 (CityLand). The
  2024-session Int. 1029-2024 is an unrelated bill.
- **Int. 1098-2026**, "Price disclosures by veterinary care facilities"
  (called the PET Act in City & State, October 2026): sponsor Council Member
  Carl Wilson; introduced September 2026. Committee and status unknown.
- Neither shows any hearing, vote or enactment, but this is unconfirmed.
- The only official item: the Council's release of 2026-08-13
  (https://council.nyc.gov/press/2026/08/13/3217/) on the Animal Welfare
  Caucus, led by Council Member Epstein, which "works to ... advance
  legislation that makes pet ownership more affordable".

If Int. 1029 becomes law, each new borough clinic would be listed from its
own page with address and hours, as Brooklyn Cat Cafe's planned Bronx clinic
will be. If Int. 1098 becomes law, nothing on this site changes: prices are
never published here (rule 5).

## 6. AmbuVet's after-hours list against the directory

https://www.ambuvet.com/vet_clinics.html, footer "Updated 05/2025".

- **Missing from the directory:**
  - *Elmhurst Animal Emergency Hospital*, Queens, listed by AmbuVet as 24/7.
    **Not added: our record says it has closed** (a reviewer's call,
    2026-11-04). That is newer than AmbuVet's list.
  - *VEG Commack* (Suffolk), confirmed 24/7 on veg.com. Borderline distance,
    like Plainview. The owner's call whether to add it.
  - Not confirmed on their own sites (refused or not found): West Hills
    (Huntington), Animal Emergency & Referral Associates (West Caldwell NJ),
    Eclipse (Whippany NJ). Far ones left out as before: Selden, West Islip,
    Bedford Hills, Brewster, Cortlandt, Norwalk, Eatontown, Riverhead, Red
    Bank, Stamford.
- **Closed or changed on AmbuVet's list:** "VEG Union" no longer exists. Its
  page redirects to VEG Millburn, which we list, and its number is now
  Millburn's.
- **Where AmbuVet disagrees with us, ours is newer:** URvet Care Upper East
  Side (AmbuVet: 24/7 with the Midtown number; ours: daytime, checked
  2026-11-30); Oradell's number (ours matches oradell.com today); Animal
  Specialty Center's zip (ours matches its site); AmbuVet calls VEG
  Williamsburg "Veterinary Emergency & Referral Group".

## What needs a person

1. ~~Give the audit's session push access and a wider network.~~ Settled
   2026-12-09: the audit now runs on GitHub (`.github/workflows/guide-audit.yml`),
   which can push and reaches every public site. It needs the
   `CLAUDE_CODE_OAUTH_TOKEN` secret once.
2. Check by hand the sites listed as *not checked* above, the emergency vets
   first (URvet Care, GSVS Woodbridge and Staten Island, VCA Westbury, VERG).
3. Decide on the two assistant questions still off their lists (section 3).
4. Decide whether to write a guide for gap 1 (bites to people). It is the
   most safety-relevant.
5. Whether to add VEG Commack.
6. **Mayor's Alliance "Helping Pets and People in Crisis"**: its own About
   page lists it as a past programme. If it has ended, the keeping-your-cat
   card's "Boarding in a crisis" contact should go and the record should be
   marked closed (the guide names it, so the workbook row changes too).
7. **AMC's third number, (212) 838-7053**, is on no AMC page read today.
   Ring it or remove it.
8. **DEC**: our record's "Mon-Fri 8:30am-4:45pm" is not on DEC's pages, and
   DEC lists a separate "After-hour Emergencies (800) 847-7332". Its 1-844
   dispatch line is 24/7. Decide which line the wildlife card's
   "Dispatch, any hour" should show.
9. **ACC**: surrender is by appointment only; the Bronx Resource Center is
   temporarily closed; Brooklyn reopens in 2027; ACC gives two sets of
   lost-and-found hours. Worth a look against the guides that name them.
10. The poison control and stranding hotlines could not be read this month.

## Checks run

`npm run typecheck && npm test && npm run evals && npm run build`, on
2026-12-09 after every change: typecheck clean; 311 of 311 tests pass; 254 of
254 eval checks across 74 cases; 1,074 pages built, 34,728 internal links all
resolve. `npm run import` run twice gives no diff.

The audit session could not push (it had no write access to the
repository), so its changes were applied from the maintainer's session on
2026-12-09 and regenerated there (`npm run import`, `npm run drive-times`);
the same checks pass there.
