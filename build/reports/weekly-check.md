# Weekly data check — 2026-11-30

Checked **520** organizations.

| Outcome | Count |
| --- | ---: |
| Unchanged | 424 |
| …of those, contacts re-confirmed on their own site | 230 |
| Flagged for a person | 2 |
| Website unreachable | 5 |
| Site turns automated checks away (a person checks these) | 13 |
| Not checkable (social only, or no website) | 77 |

## Needs a person (2)

Nothing here has been changed. The checker reports what it saw and a person decides what it means.

- Halo Veterinary Hospital (Albertson): The recorded phone number is no longer on their site, and there are 20 other numbers there. Someone needs to pick the right one. (https://www.haloveterinaryhospital.com/)  
  [entry](https://nycanimalrescue.org/org/halo-veterinary-hospital) · `data/orgs/halo-veterinary-hospital.json`
- Reenie's Rabbit Rescue: the website's domain no longer exists (https://www.reeniesrabbitrescue.com). The organization may have moved to a new site; find it and record it in the overlay by hand.  
  [entry](https://nycanimalrescue.org/org/reenies-rabbit-rescue) · `data/orgs/reenies-rabbit-rescue.json`

## Addresses not seen on their own site (30)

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
- Queens Low Cost Vet: 28-27 Steinway St (https://queensvet.online/)
- St. Mina Animal Clinic: 76-23 Jamaica Ave (https://stminaveterinaryclinic.com/)
- The Campaign Against Hunger: 2004 Fulton St. (https://www.tcahnyc.org)
- VEG (Veterinary Emergency Group): 1215 2nd Avenue (https://www.veg.com/locations/new-york/upper-east-side)
- VEG Carle Place (Long Island): 204b Glen Cove Road (https://www.veg.com/locations/new-york/carle-place)
- VEG Chelsea: 735 6th Avenue (https://www.veg.com/locations/new-york/chelsea)
- VEG Clifton (New Jersey): 790 New Jersey 3 (https://www.veg.com/locations/new-jersey/clifton)
- VEG Greenwich (Connecticut): 409 East Putnam Avenue (https://www.veg.com/locations/connecticut/greenwich-cos-cob)
- VEG Hoboken (New Jersey): 1327 Willow Avenue (https://www.veg.com/locations/new-jersey/hoboken)
- VEG Millburn (New Jersey): 720 Morris Tpke (https://www.veg.com/locations/new-jersey/millburn)
- VEG Nanuet (Rockland): 123 NY-59 (https://www.veg.com/locations/new-york/nanuet)
- VEG New Dorp (Staten Island): 2546 Hylan Blvd (https://www.veg.com/locations/new-york/new-dorp)
- VEG Paramus (New Jersey): 141 State Route 17 (https://www.veg.com/locations/new-jersey/paramus)
- VEG Princeton (New Jersey): 3512 Brunswick Pike (https://www.veg.com/locations/new-jersey/princeton)
- VEG Ralph Ave: 1950 Ralph Ave (https://www.veg.com/locations/new-york/ralph-ave-brooklyn)
- VEG White Plains (Westchester): 201 Tarrytown Road (https://www.veg.com/locations/new-york/white-plains)
- VEG Williamsburg: 87 Kent Ave (https://www.veg.com/locations/new-york/williamsburg)
- YMCA Community Market - Coney Island: 2980 West 29th St. (https://ymcanyc.org)

## Checked by a person only (13)

These sites are up but show automated checks a bot test or "access denied", so the checker cannot read them. They are not counted as failures. Each one is flagged above once nobody has confirmed it for 90 days. To record a check, open the site in a normal browser, confirm the contacts, and set `last_verified` for it in `data/agent-overlay.json` with a `manual` change-log entry.

| Entry | Site | Last confirmed by a person |
| --- | --- | --- |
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

---

This report is written by the weekly check in `scripts/agent`. It never changes a contact: it confirms the ones stored, and flags what it cannot confirm. Its bookkeeping lives in `data/agent-overlay.json`; to undo an entry, delete it from the overlay and re-run `npm run import`.
