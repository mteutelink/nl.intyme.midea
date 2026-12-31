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
| Bron energiemeting (`midea_energy_source`) | auto | auto: geldige groep 04 of voorzichtige groep 07; external: externe meter via Flow; native: groep 04 met bekende ondersteuning en decodering; outdoor: groep 07 met geschatte cumulatieve kWh; disabled: geen nieuwe energieverzameling via deze bronselectie. De schatting is niet gekalibreerd voor de gehele airco. |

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

- **Dynamische weerachtergrond** (`weather_background`), standaard aan. Alleen Air Conditioner. De locatie wordt afgerond op twee decimalen. In Nederland gebruikt de widget Buienradar. Elders en bij uitval gebruikt hij [Open-Meteo](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Bij uitgeschakeld weer of ontbrekende gegevens verschijnt de buitensensor indien beschikbaar. De taal en eenheden van Homey bepalen getalnotatie en °C/°F. De knoppen volgen de stappen van de airco.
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
| Energy measurement source (`midea_energy_source`) | auto | auto: valid group 04 or conservative group 07; external: external meter via Flow; native: group 04 with known support and decoding; outdoor: group 07 with estimated cumulative kWh; disabled: no new energy collection through this selector. Estimate is not calibrated for whole-appliance consumption. |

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

- **Dynamic weather background** (`weather_background`), on by default, Air Conditioner only. Coordinates are rounded to two decimals. The widget uses Buienradar in the Netherlands and [Open-Meteo](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) elsewhere or as fallback. When disabled or unavailable, the outdoor sensor is used if present. Homey language and units determine number formatting and °C/°F. Controls retain native AC steps.
- All three widgets offer in-widget device selection; not a separate manifest setting. Maintenance supports multiple devices. Technical and Maintenance have no additional widget settings.
- Snapshots refresh every five seconds, not configurable and distinct from physical polling.



## Externe sensoren via Flow / External sensors via Flow

**NL** Maak per airco een Flow die elke minuut de actuele numerieke tags doorgeeft aan de acties voor ruimtetemperatuur, luchtvochtigheid, vermogen of meterstand. Oude directe koppelingen moeten opnieuw worden ingericht. Stuur alleen geldige, recente waarden. De app ziet het moment van ontvangst, niet de leeftijd van de brontag. Na vijf minuten zonder invoer vervalt elke waarde afzonderlijk. De volgende interne klimaatmeting neemt het over. Voor temperatuurregeling is Follow Me een aparte actie.

Kies voor W en kWh eerst **Externe meter (Flow)** bij de energiebron. Bestaande externe bronnen behouden deze instelling. De fysieke meter verzorgt de energietelling. Controleer zelf of deze in Homey Energie meetelt. Laat bij multi-split slechts één binnenunit de metingen tonen en schakel de energiemeting van de andere uit. Bij uitval blijft de interne teller gepauzeerd om dubbeltelling te voorkomen. Schakel alleen terug naar Automatisch als de fysieke meter niet meer meetelt.

**EN** Recreate direct links as Flows. Send current numeric tags every minute for room temperature, humidity, power or cumulative energy. Only send fresh data. The app knows the receipt time only. Each reading expires separately after five minutes. Internal climate readings resume on the next sample. Follow Me is a separate control action.

For W and kWh select **External meter (Flow)**. Existing external source settings are retained. Check that the physical meter is counted in Homey Energy. Use only one indoor unit per shared meter and disable energy on the others. Internal accounting stays paused on timeout. Switch back to Automatic only when the physical meter no longer counts.
