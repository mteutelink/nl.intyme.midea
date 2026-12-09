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
