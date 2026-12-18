# Midea for Homey 2.2.0 — Settings / Instellingen

## Nederlands

Via de geavanceerde apparaatinstellingen. Standaardwaarden zijn die van het manifest voor nieuwe apparaten; bestaande apparaten kunnen andere waarden hebben. De instellingen zijn in Homey gegroepeerd zoals hieronder, met korte Nederlandse en Engelse toelichtingen.

### Algemeen

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Polling-interval (`polling_interval`) | 15 (15–600 seconden) | Basisinterval voor het uitlezen van de airco. Bevestigde dynamische metingen krijgen voorrang; niet iedere protocolgroep wordt bij iedere cyclus gelezen. |

### Energie

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Bron energiemeting (`midea_energy_source`) | auto | auto: geldige groep 04 of voorzichtige groep 07; external: rechtstreeks gekoppelde externe meter; native: groep 04 met bekende ondersteuning en decodering; outdoor: groep 07 met geschatte cumulatieve kWh; disabled: geen nieuwe energieverzameling via deze bronselectie. De schatting is niet gekalibreerd voor de gehele airco. |

### Onderhoud

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Lokaal filterreinigingsinterval (`midea_filter_interval`) | 240 (200–2000 uur) | Lokale geschatte inschakeltijd tussen filterreinigingen. Teller begint na bevestigde reiniging. Geen meting van vuil of synchronisatie met cloudteller. |

### Geavanceerd — telemetrie en verbinding

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Automatisch alleen-lezen diagnostiek detecteren (`midea_auto_telemetry`) | Aan | Automatische alleen-lezen detectie van beschikbare diagnostiek, met prioriteit voor bevestigde dynamische metingen. Uitgeschakeld blijven expliciete probes mogelijk. |
| Bedrijfsuren uitlezen (groep 0) (`midea_telemetry_hours`) | Uit | Groep 00: ingeschakelde uren, totale bedrijfsuren en cyclusuren. Expliciete uitlezing ook wanneer automatische telemetrie uit staat. |
| Compressordiagnostiek uitlezen (groep 1) (`midea_telemetry_compressor`) | Uit | Groep 01: werkelijke en gewenste compressorfrequentie, stroom, spanning, warmtewisselaar- en persleidingtemperaturen. |
| Binnenventilator uitlezen (groep 2) (`midea_telemetry_indoor_fan`) | Uit | Groep 02: werkelijk/gewenst binnenventilatortoerental en beschikbare waterpompstatus. |
| Alternatieve buitenventilator uitlezen (groep 3) (`midea_telemetry_outdoor_fan`) | Uit | Groep 03: alternatieve uitlezing van werkelijk buitenventilatortoerental. Bij experimenteel Q11-profiel gescheiden van gewenste waarde uit groep 05. |
| Uitgebreide Q11-groep 5-diagnostiek (alleen gevalideerd profiel) (`midea_experimental_group5`) | Uit | Experimentele Q11-indeling voor cyclusduur compressor, totale compressoruren, gewenste buitenventilator en ontdooifase. Alleen voor gevalideerde indeling. Cyclusduur in stappen van 64 s, kan omlopen; totale uren en ontdooifase nog niet volledig fysiek gevalideerd. |
| Debug level (`debug_level`) | info | Logdetail: Error, Warning, Information, HTTP, Verbose, Debug, Silly. Gebruik Information normaal en uitgebreidere logging tijdelijk bij problemen. |
| Maximale aantal fouten voordat het apparaat onbeschikbaar wordt. (`max_number_of_errors_before_device_unavailable`) | 5 (0–20 ) | Na het ingestelde aantal opeenvolgende mislukte uitlezingen stopt de polling. Herstel het apparaat via Repareren. Een succesvolle uitlezing reset de foutteller. |

### Geavanceerd — experimenteel protocol

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| BB-protocoldiagnostiek (alleen uitlezen) (`midea_probe_bb`) | Uit | Experimentele alleen-lezen BB-probes (0x10, 0x30, 0x11) voor reeds gekoppelde apparaten. Geen BB-bediening of BB-pairing. |
| Experimenteel telemetrieonderzoek (eenmalig bij opslaan) (`midea_discovery_enabled`) | Uit | Eenmalige alleen-lezen probe bij opslaan wanneer deze optie aan staat en een onderzoeksinstelling verandert. Uit/aan om dezelfde probe opnieuw te starten. |
| Protocolgroep voor onderzoek (`midea_discovery_group`) | 6 | Groepen 0–15. Bekende groepen: 0–5, 7 en 11; overige groepen zijn onbekend. Een antwoord bewijst geen betekenis van de bytes. |
| Ruwe telemetrie in console loggen (`midea_discovery_raw`) | Uit | Voegt ruwe protocoldata toe aan de eenmalige onderzoekslogs. Alleen voor diagnostiek. |
| Start telemetrievalidatie (15 minuten, ruwe logs; uit om te stoppen) (`midea_validation_enabled`) | Uit | Start tijdelijk onderzoek van groepen 0,1,2,3,4,5,6,7,12 met ruwe/gedecodeerde data en Homey-status. Maximaal 15 minuten/30 samples, nominale interval 30 sec. Uit om te stoppen; uit/aan om opnieuw te starten. Niet gelijktijdig met eenmalige discovery. |
| Energieformaat (controleer voor jouw model) (`midea_energy_format`) | auto | Native groep 04: auto (alleen bevestigd BCD), disabled, bcd, binary (/10), binary100 (/100), mixed, bcdEnergyBinaryPower. Alleen een handmatig formaat kiezen als het model is gecontroleerd; geen invloed op groep 07. |
| Filterreset toestaan (alleen bevestigd standaardprofiel) (`midea_filter_reset`) | Uit | Geeft toestemming voor hardwarefilterreset op bevestigd standaardprofiel met ondersteunde filtermelding. Voert zelf geen reset uit; lokale reinigingsbevestiging blijft apart. |
| Slaapbediening op compatibele C0-modellen (`midea_sleep_control`) | Uit | Expliciete opt-in voor slaapbediening op compatibele C0-modellen. Niet inschakelen als de bitindeling onbekend is. |
| Statusbitindeling (alleen bevestigd model) (`midea_state_profile`) | standard | standard: standaard C0. msmartAuxHeat: onafhankelijke bijverwarming, uitsluitend met bevestigd C0-profiel. Verkeerde bitindeling kan onjuiste bediening veroorzaken. |
| C0-profiel bevestigen voor geavanceerde bediening (`midea_confirm_c0_profile`) | Uit | Bevestigt dat de modelindeling bekend is voor geavanceerde C0-bediening. Alleen activeren na modelvalidatie; geen algemene detectieknop. |

### Widgetinstellingen

- **Dynamische weerachtergrond** (`weather_background`), standaard aan. Alleen Air Conditioner. De globale Homey-locatie wordt gebruikt voor Buienradar. Uit schakelt de weersachtergrond en de aanvraag vanuit de widget uit.
- Alle drie widgets bieden apparaatselectie in de widget zelf; dit is geen afzonderlijke manifestinstelling. Maintenance ondersteunt meerdere apparaten. Technical en Maintenance hebben geen aanvullende widgetinstellingen.
- De snapshots verversen elke vijf seconden; dit is niet instelbaar en is niet hetzelfde als fysieke polling.

## English

Available in advanced device settings. Defaults are manifest defaults for new devices; existing devices may have different values. Settings are grouped in Homey as below, with short Dutch and English hints.

### General

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Polling interval (`polling_interval`) | 15 (15–600 seconds) | Base device polling interval. Confirmed dynamic readings are prioritized; not every protocol group is queried each cycle. |

### Energy

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Energy measurement source (`midea_energy_source`) | auto | auto: valid group 04 or conservative group 07; external: directly linked external meter; native: group 04 with known support and decoding; outdoor: group 07 with estimated cumulative kWh; disabled: no new energy collection through this selector. Estimate is not calibrated for whole-appliance consumption. |

### Maintenance

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Local filter cleaning interval (`midea_filter_interval`) | 240 (200–2000 hours) | Local estimated powered-on time between cleanings. Counter starts after confirmed cleaning. Not a dirt measurement or cloud counter synchronization. |

### Advanced — telemetry and connection

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Automatically discover read-only diagnostics (`midea_auto_telemetry`) | On | Automatic read-only diagnostic discovery, prioritizing confirmed dynamic readings. Explicit probes can still run when disabled. |
| Probe operating hours (group 0) (`midea_telemetry_hours`) | Off | Group 00: powered, total operating and current cycle hours. Explicit query even when automatic telemetry is off. |
| Probe compressor diagnostics (group 1) (`midea_telemetry_compressor`) | Off | Group 01: actual/target compressor frequency, current, voltage, coil and discharge temperatures. |
| Probe indoor fan diagnostics (group 2) (`midea_telemetry_indoor_fan`) | Off | Group 02: actual/target indoor fan RPM and available water pump status. |
| Probe alternate outdoor fan (group 3) (`midea_telemetry_outdoor_fan`) | Off | Group 03: alternate actual outdoor fan RPM. Separated from group 05 target RPM under the experimental Q11 profile. |
| Enable extended Q11 group 5 diagnostics (validated layout only) (`midea_experimental_group5`) | Off | Experimental Q11 layout for compressor cycle runtime, cumulative compressor hours, target outdoor fan and defrost phase. Validated layout only. Runtime has 64 s steps and may wrap; cumulative hours and defrost phase require further physical validation. |
| Debug level (`debug_level`) | info | Logging verbosity: Error, Warning, Information, HTTP, Verbose, Debug, Silly. Use Information normally; increase temporarily for troubleshooting. |
| Maximum number of errors before device becomes unavailable. (`max_number_of_errors_before_device_unavailable`) | 5 (0–20 ) | Polling stops after the configured number of consecutive failed reads. Use Repair to reconnect. A successful read resets the failure count. |

### Advanced — experimental protocol

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Read-only BB protocol diagnostics (`midea_probe_bb`) | Off | Experimental read-only BB probes (0x10, 0x30, 0x11) for paired devices. No BB control or pairing. |
| Experimental telemetry discovery (one shot on save) (`midea_discovery_enabled`) | Off | One-shot read-only probe on save when enabled and a discovery setting changes. Toggle off/on to repeat. |
| Discovery protocol group (`midea_discovery_group`) | 6 | Groups 0–15. Known groups: 0–5, 7 and 11; others unknown. A response does not establish byte semantics. |
| Capture raw telemetry in console (`midea_discovery_raw`) | Off | Includes raw protocol data in one-shot discovery logs. Diagnostic use only. |
| Start telemetry validation (15 minutes, raw logs; toggle off to stop) (`midea_validation_enabled`) | Off | Temporary validation of groups 0,1,2,3,4,5,6,7,12 with raw/decoded data and Homey state. Up to 15 minutes/30 samples, nominal 30 s interval. Toggle off to stop and off/on to repeat. Not concurrent with one-shot discovery. |
| Energy encoding (verify on your model) (`midea_energy_format`) | auto | Native group 04 decoding: auto (confirmed BCD only), disabled, bcd, binary (/10), binary100 (/100), mixed, bcdEnergyBinaryPower. Select a manual format only after model verification; does not affect group 07. |
| Allow filter reset (confirmed standard profile only) (`midea_filter_reset`) | Off | Allows hardware filter reset for a confirmed standard profile with supported filter alert. Does not itself reset anything; local cleaning confirmation is separate. |
| Enable sleep control on compatible C0 models (`midea_sleep_control`) | Off | Opt-in sleep control for compatible C0 models. Do not enable for unknown layouts. |
| State bit layout (confirmed model only) (`midea_state_profile`) | standard | standard: default C0. msmartAuxHeat: independent auxiliary heating, only with confirmed C0 profile. Wrong layout can cause incorrect control. |
| Confirm C0 profile for advanced controls (`midea_confirm_c0_profile`) | Off | Confirms known model layout for advanced C0 controls. Enable only after model validation; not a generic discovery switch. |

### Widget settings

- **Dynamic weather background** (`weather_background`), on by default, Air Conditioner only. Approximate Homey location is used for Buienradar. Disable to turn off the background and widget weather request.
- All three widgets offer in-widget device selection; not a separate manifest setting. Maintenance supports multiple devices. Technical and Maintenance have no additional widget settings.
- Snapshots refresh every five seconds, not configurable and distinct from physical polling.



## Externe sensoren / External sensors (experimental, Homey Pro)

**NL:** Open bij de airco **Repareren → Externe sensoren**. Selecteer één eigen energiemeter en desgewenst afzonderlijke temperatuur- en/of luchtvochtigheidssensoren. De keuze wordt direct toegepast; kies Geen om te ontkoppelen. Geen Flows, API-sleutels of kalibratie nodig. Een externe temperatuurmeting vervangt alleen de weergegeven temperatuur, niet de automatische regeling. Klimaatsensoren blijven zichtbaar en deelbaar.

Kies een fysieke meter die alleen deze airco of een volledige gedeelde multi-splitinstallatie meet, niet een P1- of totaalmeter. Schakel energie bij de andere binnenunits van een multi-split uit; de app detecteert geen gedeelde buitenunit. De externe meter blijft verantwoordelijk voor Homey Energie. De app leest de fysieke watt- en kWh-metingen rechtstreeks uit via de lokale Homey Web API en toont ze als **Extern vermogen** en **Externe energie** (ook beschikbaar als Flow-tags en in Insights). De standaard live vermogensmeting van Midea wordt leeggemaakt en de standaard kWh-teller niet meer bijgewerkt zolang de meter gekoppeld is. Er worden geen aparte kWh berekend. Indien de meter geen kWh levert, wordt alleen het vermogen getoond. De app wijzigt geen Energie- of zichtbaarheidsinstellingen. Is de meter uitgesloten van Homey Energie, dan worden de waarden wel getoond maar niet meegeteld. De technische widget toont de meetbron en Energiestatus.

De oorspronkelijke instellingen van de airco worden opgeslagen voor ontkoppeling en herstel. Bij ontkoppelen blijft de interne meting uit als de fysieke meter meetelt, zodat niet onmiddellijk dubbel wordt geteld. Kies bewust een andere energiebron wanneer de fysieke meter niet meer wordt gebruikt. Oude testkoppelingen die een externe instelling hebben gewijzigd, houden hun herstelregister. Herstel de oorspronkelijke Energie- of zichtbaarheidsinstelling handmatig voordat je ontkoppelt; de app verifieert het herstel zonder te schrijven.

Alleen geselecteerde apparaten worden elke 15 seconden gelezen. Ongeldige, onbeschikbare of oude waarden worden niet gepubliceerd (vermogen maximaal vijf minuten oud, klimaat twee uur). De kWh-waarde volgt de meter rechtstreeks, inclusief een eventuele tellerreset. Een ontbrekende externe bron leidt niet tot stilzwijgende terugval op interne waarden; bij ontkoppeling van een klimaatsensor gaat de interne meting weer werken. De brede API-toestemming moet Athom bij publicatie goedkeuren.

**EN:** Repair → External sensors. Select a dedicated physical energy meter and independently choose shared room sensors. Changes are applied immediately; select None to disconnect. Disable energy on the other indoor units of a multi-split system; topology is not detected. The external meter remains responsible for Homey Energy. Midea reads the socket's actual W and kWh (if available) into separate External power and External energy capabilities, including Flow tags and Insights. Midea clears its own standard live power and freezes its standard kWh counter while linked, so there is no second accounting counter. No device Energy or visibility settings are changed. If the socket is excluded from Energy, its readings remain visible but are not counted. The Technical widget indicates the source and accounting status. On unlink, if the physical meter still counts in Energy, internal measurement remains disabled to avoid duplicates; select Auto in advanced settings once the physical meter no longer measures this air conditioner. Legacy test links retain their restoration records; manually restore their original meter settings before unlinking. The app verifies without writing. Only selected devices are read every 15 seconds. Stale/unavailable values are cleared; cumulative energy follows the physical counter directly, including resets, and no energy is invented for power-only meters. Climate measurements do not affect regulation. The API permission requires Athom review.
