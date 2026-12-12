# Midea for Homey — 2.1.1 (development)

## Energy accuracy / Energiecorrectheid

- NL: Groep 01 wordt als compressordiagnostiek aangeboden, niet als netstroom of netspanning. Bestaande apparaten migreren automatisch naar nieuwe meetwaarden. De bestaande Midea-vergelijkingskaarten behouden hun ID; standaard Homey-kaarten, tags en Insights voor de oude stroom- en spanningscapabilities moeten mogelijk opnieuw worden gekoppeld. Historische logs kunnen verdwijnen bij verwijdering van capabilities.
- NL: Groep 07 wordt expliciet als schatting gemarkeerd. Verouderd vermogen wordt onbekend in plaats van onbeperkt herhaald. Auto blijft voorlopig native-only; disabled verzamelt geen nieuwe energiemetingen. Bij een externe energiestekker is disabled de aanbevolen stand om dubbeltelling door de app te beperken; controleer ook eventuele handmatige Homey Energy-instellingen.
- EN: Group 01 is exposed as reported compressor diagnostics, not mains current/voltage. Existing devices migrate automatically. App comparison card IDs are preserved; built-in Homey cards, tags and Insights using the old capabilities may need updating. Removing capabilities may remove old logs.
- EN: Group 07 is explicitly marked as estimated. Stale power is cleared instead of repeated indefinitely. Auto remains native-only and disabled collects no new energy readings. With an external socket, use disabled to limit duplicate app measurements and check any manually configured Homey Energy estimates.
- No universal calibration factor has been applied. External-meter integration and cross-model validation are separate follow-up work.

---

# Midea for Homey — 2.1.0

[Complete settings reference (NL/EN)](SETTINGS.md)

## Nederlands

### Instellingen

Alle 21 apparaatinstellingen zijn gegroepeerd in vijf categorieën met korte Nederlandse en Engelse toelichtingen. Bestaande instelling-ID's, standaardwaarden en keuzewaarden blijven ongewijzigd.

### Dashboardwidgets

- **Air Conditioner:** compacte halve temperatuurcirkel met actuele en gewenste temperatuur, buitentemperatuur en optionele weersachtergrond via Open-Meteo. Dag/nachtweergave en licht/donkerstijlen.
- Directe temperatuurregeling en een ronde aan/uit-shortcut (34 × 34 px), uitgelijnd met de Online-indicator. Verbeterde teruglezing van de fysieke aan/uit-status en foutmeldingen bij geweigerde commando's.
- Ventilatorsnelheid via een keuzelijst met ondersteunde presets; procentuele regeling blijft beschikbaar via de bestaande apparaatcapability. Modus, ventilator, swing en comfortbediening standaard ingeklapt.
- **Technical:** compacte technische visualisatie met compressorfrequentie, ventilatortoerentallen, temperaturen en beschikbare elektrische metingen. Aanvullende details standaard ingeklapt; verouderde dynamische metingen worden in deze widget verborgen.
- **Maintenance:** compacte filterindicator met resterende uren, reinigingsbevestiging en onderhoudsdetails.
- Widgets verversen hun Homey-snapshot elke vijf seconden; dit is geen extra fysieke uitlezing van de airco. Handmatige verversingsknop en sessietrends zijn verwijderd.
- De eerdere afzonderlijke Overview-, Energy- en Comfort-widgets zijn volledig verwijderd. Bestaande dashboards met deze widgets moeten mogelijk worden aangepast. Gebruik de overgebleven widgets en Homey Energy.

### Homey Energy

Nieuwe instelling per apparaat:
- Automatisch: uitsluitend native energiemetingen wanneer het energieformaat en ondersteuning bekend zijn.
- Native: groep 04 met ondersteunde/geconfigureerde decodering.
- Buitenunitvermogen: expliciete opt-in voor groep 07, gepubliceerd via `measure_power`, met lokaal geschat cumulatief verbruik via `meter_power`.
- Uitgeschakeld: geen nieuwe native energiemetingen of geschatte energiepublicatie vanuit deze bronselectie.

De schatting integreert opeenvolgende vermogensmetingen in kWh, bewaart de meterstand bij herstart en overbrugt geen langere meetgaten. Native en geschatte energie worden niet gelijktijdig verzameld voor dezelfde bronselectie. Groep 07 is niet onafhankelijk gekalibreerd en kan afwijken van het totale energieverbruik van de binnen- en buitenunit. De technische weergave onderscheidt de schatting van native metingen. Geen automatische overschakeling naar schattingen voor bestaande gebruikers.

### Technische opschoning

- Gedeelde widgetcomponenten en aparte renderers; verwijderde widgetfuncties zijn niet meer onderdeel van de runtime.
- Driverlogica opgesplitst in verbinding, bediening, telemetrie, energie, onderhoud en capability-modules, met behoud van bestaande ID's.
- Google-style Prettier en automatische controle op lege regels tussen functies en class-methoden in app en library.

### Telemetrie en betrouwbaarheid

- Dynamische, bevestigde metingen krijgen voorrang in geserialiseerde polling; onbekende en langzame functies worden met begrensde achtergrondprobes onderzocht. Foutafhandeling met backoff.
- Optionele alleen-lezen protocolontdekking en tijdelijke validatiesessies voor ontwikkelaars en gevorderde gebruikers.
- Experimentele Q11-groep 05, expliciet in te schakelen per apparaat: compressordraaitijd huidige cyclus, totale compressoruren, gewenst buitenventilatortoerental en ontdooifase. Vier nieuwe wijzigingstriggers. Werkelijk en gewenst buitenventilatortoerental worden bij dit profiel gescheiden.
- De cyclustijd wordt gerapporteerd in stappen van 64 seconden en kan omlopen. Totale compressoruren en ontdooifase zijn nog niet volledig fysiek gevalideerd; beschikbaarheid hangt af van firmware en model.
- Ongeldige nulmetingen voor slapende buitenunits worden niet zonder meer als geldige spannings- of persleidingtemperatuurmetingen gepubliceerd.
- De ronde aan/uit-shortcut blijft bedienbaar bij een bekende booleanstatus, ook als het opvragen van native capability-opties mislukt. De apparaatselectie, beschikbaarheidscontrole en booleaanse validatie blijven intact.

## English

### Settings

All 21 device settings are grouped into five categories with short Dutch and English hints. Existing setting IDs, defaults and option values are unchanged.

### Dashboard widgets

- **Air Conditioner:** compact semicircular temperature dial, indoor/target/outdoor temperatures, optional Open-Meteo weather background, day/night appearance and light/dark styling.
- Direct temperature adjustments and a 34 × 34 px circular power shortcut aligned with the Online indicator. Improved physical power readback and command error feedback.
- Fan speed dropdown using supported presets; existing device-level percentage control remains available. Mode, fan, swing and comfort controls are collapsed by default.
- **Technical:** compact animated technical display with compressor frequency, fan speeds, temperatures and available electrical readings. Additional details are collapsed by default; stale dynamic readings are hidden in this widget.
- **Maintenance:** compact filter indicator, remaining hours, cleaning confirmation and maintenance details.
- Five-second Homey snapshot refresh without additional physical device polling. Removed the manual refresh button and session trend displays.
- The previous standalone Overview, Energy and Comfort widgets have been removed. Existing dashboards using them may require reconfiguration. Use the remaining widgets and Homey Energy.

### Homey Energy

A new per-device energy source selector supports automatic native-only readings, native group 04 readings with supported/configured decoding, explicit outdoor-unit group 07 power with estimated cumulative kWh, or disabled energy collection.

The outdoor estimate publishes power through `measure_power` and cumulative energy through `meter_power`. It integrates successive power samples, persists the meter reading across restarts and does not bridge long measurement gaps. Native and estimated readings are not collected simultaneously by the selected energy source. The estimate is not a calibrated measurement of total appliance consumption; no automatic fallback to estimated energy is enabled for existing users.

### Internal code quality

- Shared widget components and dedicated renderers; removed widget render functions are no longer part of the runtime.
- Driver code split into connection, control, telemetry, energy, maintenance and capability modules, preserving existing IDs.
- Google-style Prettier and automated blank-line checks between functions and class methods in both repositories.

### Telemetry and reliability

- Prioritized serialized polling of confirmed dynamic readings, bounded background discovery and failure backoff.
- Optional read-only protocol discovery and temporary validation sessions.
- Opt-in experimental Q11 group 05 diagnostics: current compressor cycle runtime, cumulative compressor hours, target outdoor fan speed and defrost phase. Four additional value-change triggers. Actual and target outdoor fan speeds are separated for this profile.
- Cycle runtime advances in 64-second steps and may wrap. Cumulative compressor hours and defrost phase still require further physical validation. Availability depends on model and firmware.
- Invalid sleeping-unit zero readings are not blindly published as valid voltage or discharge temperature.
- Improved power shortcut behavior when native capability options cannot be retrieved but a readable boolean power state is available. Device selection, availability and boolean validation remain enforced.

## Developer release checklist

- App version 2.1.0, pinned Midea library revision `2eaa1be4d8b857d9ea4b730f1fc474e4dd68bc15` (1.1.12).
- CI covers library tests, Homey build, regression tests and generated manifest consistency. Chromium preview generation also checks power shortcut hit testing and simulated off/on operations.
- Confirm CI on the exact release revision and inspect dependency audit results.
- Confirm physical power shortcut on Homey, energy counter continuity and real-world energy accuracy, model compatibility, and existing dashboard migration.
- Complete publish-level validation and library/app release process before store publication. This document does not signify publication.

---

# Midea for Homey — 2.0.1

## Nederlands

- Leesbare statusmeldingen in Nederlands en Engels, met behoud van de numerieke storingscode. Code 0 betekent geen storing gemeld. De betekenis van andere codes, waaronder 29, is nog niet modelafhankelijk bevestigd.
- Smart Filter Management: lokale, permanente schatting van inschakeltijd per airco vanaf de eerste bevestigde reiniging. Instelbaar interval 200–2000 uur, standaard 240 uur, resterende uren en percentage, onderhoudswaarschuwingen en laatste reinigingsdatum.
- Onderhoudswidget met selectie van meerdere airco's, lokaal interval en expliciete bevestiging van filterreiniging.
- 23 nieuwe Flow-kaarten (293 in totaal). Bestaande kaart-ID's blijven behouden.
- Oorspronkelijk Midea-filteralarm en optionele hardware-reset blijven gescheiden. Geen synchronisatie met de MSmartHome-cloudteller.

## English

- Localized readable status messages while preserving raw numeric codes. Zero means no fault reported; unverified codes, including 29, remain explicitly unknown.
- Smart Filter Management: persistent per-device estimate of powered-on time after confirmed cleaning, configurable 200–2000 hour interval (default 240), remaining hours and percentage, warnings and last cleaning date.
- Multi-device maintenance widget with local interval settings and explicit cleaning confirmation.
- 23 additional Flow cards (293 total), preserving existing IDs.
- The original Midea filter alert and optional hardware reset remain separate. No MSmartHome cloud counter synchronization.

The local estimate is not measured fan runtime or actual filter dirt. Downtime and unknown sample gaps are not counted. Physical dashboard and upgrade validation remain required before publication. Library remains at 1.1.11; Homey firmware 12.3.0 or later is required.

---

# Midea for Homey — 2.0.0

A major feature release based on library **1.1.11**. This document describes the changes relative to app version 1.0.19 on develop. This is a prepared release, not a claim that the app has been published or all models have been tested.

## Nederlands

### Slimmere herkenning van je airco

Homey detecteert de functies die jouw airco daadwerkelijk ondersteunt. Optionele bediening en sensoren worden toegevoegd op basis van gemelde eigenschappen en geldige metingen. De mogelijkheden worden opgeslagen, zodat tijdelijke verbindingsproblemen de eerder bevestigde functies niet zomaar laten verdwijnen. Een nieuwe detectie kan via een Flow worden gestart.

De app ondersteunt maximaal 67 verschillende capabilities: 58 eigen en 9 standaard Homey-capabilities. Niet alle functies zijn op ieder model beschikbaar. Onbekende of niet bevestigde functies worden niet zomaar geactiveerd. Bestaande capabilities worden niet automatisch verwijderd.

### Uitgebreide bediening

- Ventilatorstanden en nauwkeurige ventilatorsnelheid (1–100%, met 0 voor automatisch) op modellen die traploze regeling ondersteunen.
- Verticale en horizontale lamellenposities, automatische swing en synchronisatie van de vaste posities met de actieve swingrichting.
- Slaapmodus, display aan/uit, ionisatie, stille modus, geluidssignalen en Fahrenheit-weergave op het fysieke aircodisplay.
- Follow Me en een afzonderlijke Flow-actie voor het doorgeven van een externe temperatuur.
- Zelfreiniging, iECO, Jet Cool, windvrije en indirecte luchtstroom, verse luchttoevoer, vermogensbegrenzing en gewenste luchtvochtigheid.
- Smart Eye, natuurlijke wind, comfort, interne droging, bijverwarming en energiebesparing op modellen met een passend, bevestigd protocolprofiel.

Functies worden alleen aangeboden wanneer de benodigde ondersteuning is vastgesteld; sommige modelprofielen en servicefuncties vereisen expliciete instellingen.

### Energie en technische informatie

- Actueel vermogen en cumulatief energieverbruik, indien het model dit rapporteert en het energieformaat bekend is.
- Luchtvochtigheid, stroom, spanning, ventilatortoerentallen binnen en buiten, compressorfrequentie en doelwaarden.
- Bedrijfsuren, ingeschakelde uren, cyclusuren en cyclusenergie, vermogen buitenunit, warmtewisselaar- en uitblaas-/persleidingtemperaturen (voor zover gerapporteerd).
- Filtermelding, ontdooistatus, waterpompstatus, foutcodes en aanvullende diagnostiek.
- Optionele, alleen-lezen BB-protocoldiagnostiek voor reeds werkende C0-apparaten.

Energiewaarden worden niet geschat als het apparaat ze niet rapporteert. Onbekende schaalfactoren worden niet geraden. Foutcodes zijn ruwe statuscodes, geen volledige storingsdiagnose.

### Flows en Advanced Flows

De app bevat nu **270 Flow-kaarten**, tegenover 24 in versie 1.0.19.

| Type | Bestaand | Nieuw | Totaal |
| --- | ---: | ---: | ---: |
| ALS (triggers) | 9 | 139 | 148 |
| EN (voorwaarden) | 6 | 60 | 66 |
| DAN (acties) | 9 | 47 | 56 |
| Totaal | 24 | 246 | 270 |

Bestaande kaart-ID’s zijn behouden. Nieuwe kaarten bieden onder meer drempeloverschrijdingen, vergelijkingen, statusveranderingen, klimaatbediening, detectie van functies en externe temperatuur voor Follow Me. Beschikbare kaarten zijn afhankelijk van de capabilities van het apparaat. Vergelijkingen gebruiken de laatst gerapporteerde meting; drempeloverschrijdingen worden bij uitlezing vastgesteld.

### Zes nieuwe dashboardwidgets

1. **Airco bedienen:** temperatuur, modus, ventilator, swing en comfortbediening voor één airco.
2. **Airco-overzicht:** meerdere airco’s overzichtelijk bedienen.
3. **Energieoverzicht:** gerapporteerd vermogen, meterstanden en gemeten verbruik sinds de eerste geldige meting van de dag; optioneel een kostenindicatie op basis van een zelf opgegeven tarief.
4. **Comfort:** aanvullende ondersteunde comfortfuncties.
5. **Technische informatie:** compressor, ventilatoren, temperaturen en overige gerapporteerde technische gegevens.
6. **Onderhoud:** filtermelding, bedrijfsuren, foutcodes en opnieuw detecteren van functies.

Widgets bevatten apparaatselectie, instelbare verversing, Nederlands/Engels en licht/donkerweergave. De energietrend is een trend binnen de huidige dashboardsessie; het dagtotaal is geen gegarandeerd volledig etmaalverbruik. De widgets zijn geautomatiseerd getest, maar de definitieve werking op fysieke mobiele dashboards moet nog worden bevestigd.

### Betrouwbaarheid en gebruiksgemak

- Herstelde MSmartHome-token- en sleutelopvraag; NetHome Plus blijft beschikbaar.
- Automatisch terugvinden van een bekend apparaat wanneer het IP-adres wijzigt, met verificatie van apparaat-ID en LAN-authenticatie.
- Verbeterde afhandeling van verbindingsfouten en herstel van polling na netwerkproblemen.
- Geserialiseerde commando’s, gecontroleerde terugkoppeling, betere validatie van temperatuurgrenzen en minder risico op het overschrijven van onbekende meetwaarden.
- 58 vernieuwde, gevulde SVG-iconen voor de eigen capabilities.
- Bestaande gekoppelde apparaten en Flow-kaart-ID’s blijven behouden; automatische migratie zonder opnieuw koppelen is het uitgangspunt.

### Vereisten

Homey-firmware **12.3.0 of nieuwer**, verhoogd van 12.2.0 vanwege dashboardwidgets. Ondersteuning hangt af van model, wifi-module, firmware en gerapporteerde mogelijkheden.

## English

### Smarter device discovery

The app detects supported functions per air conditioner, caches confirmed capabilities and refreshes discovery. Optional controls and readings are added when supported by reported evidence. Up to 67 capabilities are implemented (58 custom and 9 standard Homey capabilities); availability varies by model. Existing capabilities are not removed automatically.

### Extended climate controls

Continuous fan speed, individual louver positions and synchronized swing, sleep, display, ionisation, silent mode, sound, physical Fahrenheit display, Follow Me and external temperature action, self-cleaning, iECO, Jet Cool, breezeless and indirect airflow, fresh air, power limiting and target humidity. Smart Eye, natural wind, comfort, internal drying, auxiliary heating and power saving are available only with appropriate confirmed model profiles.

### Energy, sensors and diagnostics

Reported power and cumulative energy usage, humidity, current, voltage, indoor and outdoor fan RPM, compressor frequency and targets, operating/powered/cycle hours, cycle energy, outdoor unit power, coil and discharge temperatures, filter and defrost alerts, pump status and raw error codes. Optional BB diagnostics are read-only and explicitly enabled on existing C0 devices. Energy scaling must be confirmed or explicitly configured; unavailable readings are not invented.

### Flow automation

**246 new cards, 270 total:** 148 triggers, 66 conditions and 56 actions. All 24 original card IDs remain. New cards cover controls, state changes, threshold crossings, numeric comparisons, feature rescans and Follow Me external temperature. Cards and readings are model-dependent; comparisons use last reported readings and crossings are observed at polling time.

### Six dashboard widgets

Air conditioner control, multi-device overview, energy, comfort, technical monitoring and maintenance. Includes device selection, configurable refresh intervals, Dutch/English and light/dark styling. Daily energy is partial from the first valid measurement of the day; cost is an optional estimate and charts show session trends. Physical mobile dashboard confirmation is still required.

### Reliability and compatibility

Improved MSmartHome authentication and token/key retrieval, retained NetHome Plus support, authenticated IP-address recovery, polling recovery, serial commands, reported state feedback, supported temperature limits and 58 redesigned filled-path icons. Existing paired devices and Flow card IDs are preserved by design.

Requires **Homey firmware 12.3.0 or later**.

## Developer release checklist

- Library 1.1.11 is merged to master and develop; this app pins the tested develop merge commit `d3decb68d62e0b684c53b5be845331e0e0b7bb1a` (same library source content as master release merge).
- The pre-version-bump integrated CI passed 56 library and 50 Homey tests, including six simulated widget startup tests, formatting and Homey debug manifest validation.
- Re-run validation on the exact 2.0.0 commit; inspect CI for results.
- Confirm migration of existing devices/Flows, new pairing and both cloud providers, reconnect after DHCP/Wi-Fi interruption, optional model-specific controls, native percentage display and icon rendering.
- Confirm all widgets load and work on physical Homey/mobile dashboards. A simulated DOM is not proof of actual client integration.
- Experimental BB writes, BB-only pairing, automatic A0/A1/7E model selection and unresolved timer/PMV layouts are not supported Homey features. Do not claim universal compatibility.
- Run publish-level validation and use Homey Test before live publication. No store publication is part of this version bump.
