# Weekly data check — 2026-12-21

Checked **520** organizations.

| Outcome | Count |
| --- | ---: |
| Unchanged | 418 |
| …of those, contacts re-confirmed on their own site | 233 |
| Flagged for a person | 3 |
| Website unreachable | 7 |
| Site turns automated checks away (a person checks these) | 15 |
| Not checkable (social only, or no website) | 79 |

## Needs a person (3)

Nothing here has been changed. The checker reports what it saw and a person decides what it means.

- Bronx Tails Cat Rescue: None of the recorded pages on the organization’s own domain could be read.  
  [entry](https://nycanimalrescue.org/org/bronx-tails-cat-rescue) · `data/orgs/bronx-tails-cat-rescue.json`
- Friends & Vets Helping Pets: website unreachable for 3 weeks running  
  [entry](https://nycanimalrescue.org/org/friends-and-vets-helping-pets) · `data/orgs/friends-and-vets-helping-pets.json`
- Reenie's Rabbit Rescue: website unreachable for 3 weeks running  
  [entry](https://nycanimalrescue.org/org/reenies-rabbit-rescue) · `data/orgs/reenies-rabbit-rescue.json`

## Addresses not seen on their own site (15)

The stored street address was not found on the pages read. Often that only means the site shows it on a map or a page the check did not open, so this is a list to look through, not a set of errors. If an organization has moved, record the new address or close the old entry by hand.

- ASPCA Community Veterinary Clinic - South Bronx: 501 E 161st St (https://clinic.aspca.org/clinics/new-york-city/south-bronx)
- Astoria Animal Society: 30-89 38th Street (https://astoriaanimals.com)
- Banfield Pet Hospital: 238 Atlantic Ave (https://banfield.com)
- BBAWC Rescue Clinic: 76 Montague St (https://bbawc.org/clinic)
- Community Help in Park Slope (CHiPS): 200 Fourth Ave. (https://www.chipsonline.org)
- Friends of the Feathered and Furry Wildlife Center: 10846 Route 23A (https://fffwildlifecenter.weebly.com)
- Garden State Veterinary Services Woodbridge (New Jersey): 1200 Route 9 North (https://gsvs.org/woodbridge-nj)
- Holy Apostles Soup Kitchen Pantry: 296 Ninth Ave. (https://holyapostlesnyc.org)
- Hour Children Community Outreach: 36-49 11th St. (https://hourchildren.org/our-food-pantry/)
- Metropolitan Council on Jewish Poverty: 5361 Preston Court (https://www.metcouncil.org)
- Neighborhood Cats: 30 Prince St (https://www.neighborhoodcats.org)
- Project Hospitality: 205 Canal St. (https://projecthospitality.org)
- St. Mina Animal Clinic: 76-23 Jamaica Ave (https://stminaveterinaryclinic.com/)
- The Campaign Against Hunger: 2004 Fulton St. (https://www.tcahnyc.org)
- YMCA Community Market - Coney Island: 2980 West 29th St. (https://ymcanyc.org)

## Checked by a person only (15)

These sites are up but show automated checks a bot test or "access denied", so the checker cannot read them. They are not counted as failures. Each one is flagged above once nobody has confirmed it for 90 days. To record a check, open the site in a normal browser, confirm the contacts, and set `last_verified` for it in `data/agent-overlay.json` with a `manual` change-log entry.

| Entry | Site | Last confirmed by a person |
| --- | --- | --- |
| Col. Potter Cairn Rescue Network | https://cairnrescue.blogspot.com | never |
| Catstoria Cat Rescue Inc. (Kitty Haven) | https://catstoria.com | 2026-11-04 |
| Korean K9 Rescue (KK9R) | https://www.koreank9rescue.org | 2026-11-04 |
| Lost Cat (lost-cat.org) | https://www.lost-cat.org/en-us/ | 2026-11-04 |
| Lost Dog (lost-dog.org) | https://www.lost-dog.org/en-us/ | 2026-11-04 |
| NYC Second Chance Rescue | https://nycsecondchancerescue.org | 2026-11-04 |
| Petco Love Lost | https://petcolove.org/lost/ | 2026-11-04 |
| Petco Vetco / Vetco vaccine clinics | https://vetcoclinics.com | 2026-11-04 |
| Stray from the Heart | https://www.strayfromtheheart.org | 2026-11-04 |
| Urban Wildlife Alliance | https://urbanwildlifenyc.org | 2026-11-04 |
| Rescue Dogs Rescue Soldiers | http://rescuedogsrescuesoldiers.org | 2026-11-10 |
| Bow Wow Buddies Foundation | https://www.bowwowbuddies.com | 2026-11-23 |
| Pibbles & More Animal Rescue (PMAR) | https://www.pmarinc.org | 2026-11-23 |
| Voice for the Animals Foundation | https://www.vftafoundation.org | 2026-11-23 |
| Air Twiga Animal Rescue | https://www.airtwiga.org | 2026-11-30 |

---

This report is written by the weekly check in `scripts/agent`. It never changes a contact: it confirms the ones stored, and flags what it cannot confirm. Its bookkeeping lives in `data/agent-overlay.json`; to undo an entry, delete it from the overlay and re-run `npm run import`.
