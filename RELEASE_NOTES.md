# Midea for Homey — 2.2.2

## Nederlands

### SmartHome koppelen vanuit een andere regio

Bij het toevoegen of repareren van een airco zoekt de app automatisch de server van je SmartHome-account. Dit helpt als je account in een andere regio is geregistreerd dan waar je Homey staat. Heb je bijvoorbeeld een Amerikaans account en lukt aanmelden vanuit Europa niet? Kies dan bij **Accountregio** voor **Amerikaanse server**.

SmartHome staat nu bovenaan de lijst. NetHome Plus en handmatige invoer van token en sleutel blijven beschikbaar. Bij aanmeldproblemen geeft de app duidelijkere uitleg, ook als de server geen aanmeldcode terugstuurt.

### Weer en temperatuur op je dashboard

- De weerachtergrond werkt nu ook buiten Nederland. In Nederland gebruikt de widget Buienradar. Elders en bij uitval van Buienradar gebruikt de widget Open-Meteo.
- Zet je de weerachtergrond uit, dan stopt de widget met het opvragen van weergegevens. De buitentemperatuur blijft zichtbaar als je airco die zelf doorgeeft. De link naar Buienradar vind je nu in de app-instellingen.
- De widgets tonen °C of °F volgens je Homey-instellingen en gebruiken de getalnotatie van je Homey-taal. De plus- en minknoppen blijven de temperatuurstappen van je airco volgen.

### Nederlandse Flow-kaarten

De Turbo-kaarten geven nu correct aan of de turbomodus is in- of uitgeschakeld. De actie voor het inschakelen van de ecostand heet nu **Schakel de ecostand in**. Alleen de titels zijn gewijzigd. Je hoeft bestaande Flows niet aan te passen.

## English

### Pair SmartHome devices across regions

When you add or repair an air conditioner, the app now looks up the server for your SmartHome account. This helps when your account is registered in a different region from your Homey. For example, if you have a US account and cannot sign in from Europe, select **US server** under **Account region**.

SmartHome is now the first option. You can still use NetHome Plus or enter a token and key manually. Sign-in errors are clearer, including when the server returns no login ID.

### Weather and temperature on your dashboard

- Weather backgrounds now work outside the Netherlands. The widget uses Buienradar in the Netherlands and Open-Meteo elsewhere or when Buienradar is unavailable.
- Turning off the weather background stops weather requests. You can still see the outdoor temperature if your air conditioner reports it. The Buienradar link has moved to the app settings.
- Widgets follow your Homey preference for °C or °F and format numbers according to your Homey language. The plus and minus buttons still use the temperature increments supported by your air conditioner.

### Dutch Flow cards

The Dutch Turbo titles now correctly indicate whether boost mode is on or off. The action to enable Eco mode now names the correct mode. Only the titles changed. Existing Flows need no edits.

---

# Midea for Homey — 2.2.0

**Cumulative release since 1.0.19 / Cumulatieve release sinds 1.0.19**

Versions 2.0.0, 2.0.1 and 2.1.0 describe intermediate development releases. Their changes are incorporated, superseded or consolidated in 2.2.0; this is the full update intended for certification after 1.0.19. Only the functionality present in 2.2.0 is described here. See [settings and explanations (NL/EN)](SETTINGS.md) and [architecture](ARCHITECTURE.md).

## Nederlands

### Uitgebreide bediening en automatische functiedetectie

- De app herkent modelafhankelijke mogelijkheden automatisch op basis van gemelde eigenschappen en geldige metingen. Bevestigde functies blijven bewaard bij tijdelijke verbindingsproblemen. Functiedetectie kan opnieuw worden uitgevoerd.
- Uitgebreide ventilatorstanden en traploze snelheid (0 voor automatisch, 1–100% indien ondersteund), verticale en horizontale lamellenposities en gesynchroniseerde swing.
- Slaapmodus, display, ionisatie, stille modus, geluidssignalen, Fahrenheit-weergave en Follow Me, inclusief een Flow-actie voor het doorgeven van externe temperatuur.
- Zelfreiniging, iECO, Jet Cool, windvrije/indirecte luchtstroom, verse lucht, vermogensbegrenzing en gewenste luchtvochtigheid; Smart Eye, natuurlijke wind, comfort, interne droging, bijverwarming en energiebesparing bij een passend bevestigd modelprofiel.
- 74 eigen capability-definities in het manifest (68 meer dan in 1.0.19). Niet elk model ondersteunt elke mogelijkheid; bestaande capability-ID’s blijven behouden.

### Klimaat, energie en technische metingen

- Luchtvochtigheid, vermogen, verbruik, spanning, stroom, binnen- en buitenventilatortoerental, compressorfrequentie en doelwaarden, bedrijfsuren, cyclusenergie, warmtewisselaar- en persleidingtemperaturen, filtermelding, ontdooistatus en waterpompstatus, voor zover gerapporteerd.
- Leesbare Nederlandse en Engelse statusmeldingen, met behoud van de numerieke foutcode. Code 0 betekent geen storing gemeld; onbekende codes blijven expliciet onbekend.
- Voorrang voor bevestigde dynamische metingen; verouderde of ongeldige technische meetwaarden worden niet als actuele waarden weergegeven. Extra diagnostiek is alleen-lezen en wordt begrensd uitgelezen.
- Optionele experimentele BB- en Q11-diagnostiek, waaronder compressordraaitijd, totale compressoruren, gewenste buitenventilatorsnelheid en ontdooifase. Niet alle experimentele waarden zijn op alle modellen fysiek gevalideerd.

### Betere energiemeting en externe sensoren

- **Auto (standaard):** voorkeur voor geldig, actueel native vermogen (groep 04); voorzichtige terugval naar buitenunitvermogen (groep 07) na bevestigde bruikbare metingen. De lokale kWh-teller integreert vermogen, blijft behouden bij een herstart en verbindt geen lange meetonderbrekingen of verschillende bronnen.
- Expliciete energiebronnen **Native**, **Buitenunit**, **Externe meter** en **Uitgeschakeld**. Native decodering vereist bevestigde/ingestelde schaalfactoren. Buitenunitvermogen en daaruit berekende energie zijn schattingen, geen gekalibreerde totaalmeting.
- Vier Flow-acties voor externe ruimtetemperatuur, luchtvochtigheid, vermogen en meterstand vervangen directe sensorkoppelingen. Stel hiervoor nieuwe Flows in.
- De fysieke meter blijft verantwoordelijk voor Homey Energie. De app toont werkelijke W en beschikbare kWh in afzonderlijke capabilities, Insights en Flow-tags. Eigen standaardvermogen wordt leeggemaakt en de standaard kWh-teller niet meer bijgewerkt zolang de meter gekoppeld is. Er wordt niets aan de zichtbaarheid of instellingen van de externe meter gewijzigd.
- Bij multi-split: één meter voor de complete installatie koppelen en energie bij de andere binnenunits uitschakelen; de app detecteert de gedeelde buitenunit niet automatisch. Een uitgesloten fysieke meter telt niet mee in Homey Energie.
- Externe kamersensoren vervangen weergegeven meetwaarden, niet de eigen regeling van de airco. De technische widget toont de gebruikte meetbronnen en energiekwaliteit.

### Drie nieuwe dashboardwidgets

- **Airco bedienen:** compacte halve temperatuurcirkel, actuele en gewenste temperatuur, buitentemperatuur, optionele weerachtergrond (dag/nacht, Buienradar), aan/uit-knop en aanklikbare binnenunit met statusindicator en gekleurde luchtstroom bij bevestigde ventilatormetingen. Temperatuur aanpassen met plus/min, ingeklapte regeling voor modus, ventilator, swing en comfort. Geen overbodige succesmeldingen of luchtvochtigheidstegel.
- **Technische monitoring:** schematische binnen- en buitenunit, ventilatoren, compressor, temperaturen, elektrische gegevens en meetbronnen; extra details ingeklapt.
- **Onderhoud en diagnose:** filterstatus, lokale reinigingsindicator, resterende uren, reinigingsbevestiging, diagnose en selectie van meerdere airco’s.
- Alle drie ondersteunen apparaatselectie, Engelse en Nederlandse teksten en licht/donkerweergave. Widgets lezen elke vijf seconden een Homey-snapshot, zonder extra fysieke airco-polling.
- De tijdelijke Overview-, Energy- en Comfort-widgets uit 2.0.0 zijn niet opgenomen in deze eindversie. Gebruik de overgebleven drie widgets en Homey Energie.

### Smart Filter Management

Een blijvende lokale schatting van inschakeltijd per airco, vanaf een bevestigde reiniging, met instelbaar interval van 200–2000 uur (standaard 240), resterende uren/percentage, waarschuwing en laatste reinigingsdatum. Expliciete reinigingsbevestiging via widget of Flow. Dit is geen vuilmeting en geen synchronisatie met de Midea-cloudteller; het originele filteralarm en de optionele hardware-reset blijven gescheiden.

### Flows en Advanced Flows

Van 24 naar **304 kaarten: 280 nieuwe**, met behoud van de oorspronkelijke ID’s. Extra bedieningen, statusveranderingen, drempelovergangen, numerieke vergelijkingen, functiedetectie, externe sensormetingen en filteronderhoud.

| Type | 1.0.19 | Nieuw | 2.2.0 |
| --- | ---: | ---: | ---: |
| ALS (triggers) | 9 | 160 | 169 |
| EN (voorwaarden) | 6 | 65 | 71 |
| DAN (acties) | 9 | 51 | 60 |
| **Totaal** | **24** | **276** | **300** |

### Betrouwbaarheid en gebruiksgemak

- Verbeterde MSmartHome-aanmelding en token/sleutelopvraag, met behoud van NetHome Plus. Geverifieerd automatisch terugvinden bij gewijzigd IP-adres.
- Geserialiseerde bediening en polling, gecontroleerde teruglezing, temperatuurvalidatie en gedoseerde achtergronddetectie. Na herhaalde verbindingsfouten stopt de polling en wordt het apparaat onbeschikbaar; via Repareren kan het opnieuw worden geïnitialiseerd.
- 21 instellingen in vijf categorieën met Nederlandse en Engelse uitleg; bestaande instelling-ID’s en apparaat-ID’s blijven behouden. Vernieuwde iconen voor eigen capabilities.
- Midea-library 1.1.12. **Homey-firmware 12.3.0 of nieuwer vereist.** Beschikbaarheid varieert per model, wifi-module en firmware.

## English

### Expanded controls and feature detection

- Automatic model-specific discovery; confirmed capabilities are cached and retained across temporary connection failures. Discovery can be rerun.
- Fan presets and continuous fan speed (0 for auto, 1–100% if supported), individual vertical/horizontal louver positions and synchronized swing.
- Sleep, display, ionisation, silent mode, sound, physical Fahrenheit display and Follow Me, including an external-temperature Flow action.
- Self-cleaning, iECO, Jet Cool, breezeless and indirect airflow, fresh air, power limiting and target humidity; Smart Eye, natural wind, comfort, internal drying, auxiliary heating and power saving on appropriate confirmed model profiles.
- 74 manifest-defined custom capabilities (68 more than 1.0.19); actual availability depends on the device. Existing capability IDs are retained.

### Climate, energy and technical readings

- Humidity; power and energy; voltage and current; indoor/outdoor fan RPM; compressor frequency and targets; operating and cycle hours/energy; coil and discharge temperatures; filter, defrost and water-pump status, where reported.
- Localized readable status descriptions retain the numeric code. Code 0 means no fault reported; unverified codes remain explicitly unknown.
- Prioritized dynamic readings and bounded read-only discovery. Invalid or stale dynamic readings are not presented as current data in the technical widget.
- Opt-in experimental BB and Q11 diagnostics include compressor cycle runtime, cumulative compressor hours, target outdoor fan and defrost phase. Not every experimental reading is physically validated for every model.

### Improved energy accounting and external sensors

- **Automatic (default):** prefers valid fresh native power (group 04), with a conservative fallback to outdoor-unit power (group 07) after evidence of usable measurements. A persistent local integrated kWh counter avoids joining long measurement gaps or different sources.
- Explicit **Native**, **Outdoor**, **External meter** and **Disabled** source options. Native decoding requires supported/configured scaling. Outdoor power and its integrated energy are estimates, not calibrated whole-system consumption.
- Four Flow actions for external room temperature, humidity, power and cumulative energy replace direct sensor links. Recreate links as Flows.
- The physical meter remains responsible for Homey Energy. Actual W and available kWh are mirrored in separate capabilities, Insights and Flow tags. Standard AC power is cleared and the standard cumulative counter is frozen while linked. The meter's visibility and settings are not changed.
- For multi-split systems, link one meter for the complete system and disable energy for the remaining indoor units; shared outdoor units are not automatically detected. Excluded physical meters do not count in Homey Energy.
- External room sensors replace displayed measurements, not the air conditioner's own regulation. Technical monitoring identifies measurement sources and energy quality.

### Three dashboard widgets

- **Air conditioner:** compact semicircular dial, current/target/outdoor temperatures, optional Buienradar day/night weather background, power shortcut and tappable indoor unit with status light and animated airflow when confirmed fan data is available. Temperature plus/minus, collapsed mode/fan/swing/comfort controls. No unnecessary action-success messages or humidity tile.
- **Technical monitoring:** schematic indoor/outdoor unit, fans, compressor, temperatures, electrical readings and sensor sources; additional details collapsed.
- **Maintenance and diagnosis:** filter status, local cleaning estimate, remaining hours, cleaning confirmation, diagnostics and multi-device selection.
- In-widget device selection, Dutch/English, light/dark appearance and five-second Homey snapshot updates without additional physical device polling.
- The interim Overview, Energy and Comfort widgets from 2.0.0 are not included in the final release. Use the three remaining widgets and Homey Energy.

### Smart Filter Management

Persistent per-device estimate of powered-on time from confirmed cleaning, configurable 200–2000 hour interval (240 default), remaining hours/percentage, warnings and last cleaning date. Explicit cleaning confirmation via the widget or a Flow. This does not measure actual dirt or synchronize the Midea cloud counter; the original filter alert and optional hardware reset remain separate.

### Flows and Advanced Flows

**304 total cards, 280 more than 1.0.19:** 169 triggers (+160), 71 conditions (+65) and 64 actions (+55). All 24 original IDs remain. New cards cover controls, status changes, thresholds, numeric comparisons, rediscovery, external sensor readings and maintenance.

### Reliability and usability

- Improved MSmartHome sign-in and token/key retrieval, retained NetHome Plus support and authenticated IP-address recovery.
- Serialized operations and polling, validated commands and physical state feedback, bounded background discovery. Polling stops and marks the device unavailable after repeated connection failures; explicit Repair reinitializes the device.
- 21 settings in five categories with Dutch and English hints; existing setting and device IDs retained. Redesigned custom capability icons.
- Midea library 1.1.12. **Requires Homey firmware 12.3.0 or later.** Features vary by model, Wi-Fi module and firmware.

## Certification notes for the Homey review team

Thank you for reviewing the previous submissions. Version 2.2.0 replaces the earlier unaccepted submissions and describes all functionality added since 1.0.19.

The six store preview PNGs have been replaced with simplified, text-free illustrations rather than screenshots, with light/dark variants, transparent backgrounds and 1024 × 1024 dimensions. The browser test now writes its diagnostic screenshots separately; it no longer overwrites the store artwork.

Permission rationale:
- `homey:manager:geolocation` selects a nearby Buienradar station locally. With the weather background enabled the radar request uses coordinates rounded to two decimal places.
- Sensor actions receive numeric values from user-configured Flows. No owner token or cross-device API access.

## Release verification

- Baseline manifest: 1.0.19, commit `0febe35df42fa5eea70c2a9c0ba0fad07871e461`. The Git tag named 1.0.19 points to an earlier manifest still marked 1.0.18; this comparison uses the actual 1.0.19 manifest.
- Manifest comparison confirms all 24 original Flow-card IDs and all six original custom capability IDs remain.
- Package version, composed manifest, lockfile root and store changelog: 2.2.0. The installed library revision remains `2eaa1be4d8b857d9ea4b730f1fc474e4dd68bc15` (1.1.12).
- Before submission: run formatting, full build and regression suite, Homey publish-level validation, and physical-device tests. In particular verify existing pairing/Flows, on/off controls, repair after unavailability, native/estimated/external energy, multi-split configuration, filter counter and all three widgets on Homey. Review dependency audit findings and requested permissions.
- These notes describe the prepared release; they do not assert that Homey has certified it.

---

# Historical development notes (superseded by 2.2.0)

The original intermediate release notes below are retained for development history. They are not a description of separately published functionality or the current 2.2.0 behavior.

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
