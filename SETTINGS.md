# Midea for Homey 2.1.0 — Settings / Instellingen

## Nederlands

Via de geavanceerde apparaatinstellingen. Standaardwaarden zijn die van het manifest voor nieuwe apparaten; bestaande apparaten kunnen andere waarden hebben. De instellingen zijn in Homey gegroepeerd zoals hieronder, met korte Nederlandse en Engelse toelichtingen.

### Algemeen

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Polling-interval (`polling_interval`) | 15 (15–600 seconden) | Basisinterval voor het uitlezen van de airco. Bevestigde dynamische metingen krijgen voorrang; niet iedere protocolgroep wordt bij iedere cyclus gelezen. |
| Debug level (`debug_level`) | info | Logdetail: Error, Warning, Information, HTTP, Verbose, Debug, Silly. Gebruik Information normaal en uitgebreidere logging tijdelijk bij problemen. |
| Maximale aantal fouten voordat het apparaat onbeschikbaar wordt. (`max_number_of_errors_before_device_unavailable`) | 5 (0–20 ) | Drempel voor opeenvolgende mislukte statusuitlezingen. Een succesvolle uitlezing reset de foutteller. 0 betekent niet onbeperkt opnieuw proberen. |

### Energie

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Bron energiemeting (`midea_energy_source`) | auto | auto: geldige groep 04 of voorzichtige groep 07; external: externe meter via Flow; native: groep 04 met bekende ondersteuning en decodering; outdoor: groep 07 met geschatte cumulatieve kWh; disabled: geen nieuwe energieverzameling via deze bronselectie. De schatting is niet gekalibreerd voor de gehele airco. |
| Energieformaat (controleer voor jouw model) (`midea_energy_format`) | auto | Native groep 04: auto (alleen bevestigd BCD), disabled, bcd, binary (/10), binary100 (/100), mixed, bcdEnergyBinaryPower. Alleen een handmatig formaat kiezen als het model is gecontroleerd; geen invloed op groep 07. |

### Onderhoud en bediening

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Lokaal filterreinigingsinterval (`midea_filter_interval`) | 240 (200–2000 uur) | Lokale geschatte inschakeltijd tussen filterreinigingen. Teller begint na bevestigde reiniging. Geen meting van vuil of synchronisatie met cloudteller. |
| Filterreset toestaan (alleen bevestigd standaardprofiel) (`midea_filter_reset`) | Uit | Geeft toestemming voor hardwarefilterreset op bevestigd standaardprofiel met ondersteunde filtermelding. Voert zelf geen reset uit; lokale reinigingsbevestiging blijft apart. |
| Slaapbediening op compatibele C0-modellen (`midea_sleep_control`) | Uit | Expliciete opt-in voor slaapbediening op compatibele C0-modellen. Niet inschakelen als de bitindeling onbekend is. |
| Statusbitindeling (alleen bevestigd model) (`midea_state_profile`) | standard | standard: standaard C0. msmartAuxHeat: onafhankelijke bijverwarming, uitsluitend met bevestigd C0-profiel. Verkeerde bitindeling kan onjuiste bediening veroorzaken. |
| C0-profiel bevestigen voor geavanceerde bediening (`midea_confirm_c0_profile`) | Uit | Bevestigt dat de modelindeling bekend is voor geavanceerde C0-bediening. Alleen activeren na modelvalidatie; geen algemene detectieknop. |

### Telemetrie

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| Automatisch alleen-lezen diagnostiek detecteren (`midea_auto_telemetry`) | Aan | Automatische alleen-lezen detectie van beschikbare diagnostiek, met prioriteit voor bevestigde dynamische metingen. Uitgeschakeld blijven expliciete probes mogelijk. |
| Bedrijfsuren uitlezen (groep 0) (`midea_telemetry_hours`) | Uit | Groep 00: ingeschakelde uren, totale bedrijfsuren en cyclusuren. Expliciete uitlezing ook wanneer automatische telemetrie uit staat. |
| Compressordiagnostiek uitlezen (groep 1) (`midea_telemetry_compressor`) | Uit | Groep 01: werkelijke en gewenste compressorfrequentie, stroom, spanning, warmtewisselaar- en persleidingtemperaturen. |
| Binnenventilator uitlezen (groep 2) (`midea_telemetry_indoor_fan`) | Uit | Groep 02: werkelijk/gewenst binnenventilatortoerental en beschikbare waterpompstatus. |
| Alternatieve buitenventilator uitlezen (groep 3) (`midea_telemetry_outdoor_fan`) | Uit | Groep 03: alternatieve uitlezing van werkelijk buitenventilatortoerental. Bij experimenteel Q11-profiel gescheiden van gewenste waarde uit groep 05. |
| Uitgebreide Q11-groep 5-diagnostiek (alleen gevalideerd profiel) (`midea_experimental_group5`) | Uit | Experimentele Q11-indeling voor cyclusduur compressor, totale compressoruren, gewenste buitenventilator en ontdooifase. Alleen voor gevalideerde indeling. Cyclusduur in stappen van 64 s, kan omlopen; totale uren en ontdooifase nog niet volledig fysiek gevalideerd. |

### Experimenteel protocolonderzoek

| Instelling / ID | Standaard / bereik | Uitleg |
| --- | --- | --- |
| BB-protocoldiagnostiek (alleen uitlezen) (`midea_probe_bb`) | Uit | Experimentele alleen-lezen BB-probes (0x10, 0x30, 0x11) voor reeds gekoppelde apparaten. Geen BB-bediening of BB-pairing. |
| Experimenteel telemetrieonderzoek (eenmalig bij opslaan) (`midea_discovery_enabled`) | Uit | Eenmalige alleen-lezen probe bij opslaan wanneer deze optie aan staat en een onderzoeksinstelling verandert. Uit/aan om dezelfde probe opnieuw te starten. |
| Protocolgroep voor onderzoek (`midea_discovery_group`) | 6 | Groepen 0–15. Bekende groepen: 0–5, 7 en 11; overige groepen zijn onbekend. Een antwoord bewijst geen betekenis van de bytes. |
| Ruwe telemetrie in console loggen (`midea_discovery_raw`) | Uit | Voegt ruwe protocoldata toe aan de eenmalige onderzoekslogs. Alleen voor diagnostiek. |
| Start telemetrievalidatie (15 minuten, ruwe logs; uit om te stoppen) (`midea_validation_enabled`) | Uit | Start tijdelijk onderzoek van groepen 0,1,2,3,4,5,6,7,12 met ruwe/gedecodeerde data en Homey-status. Maximaal 15 minuten/30 samples, nominale interval 30 sec. Uit om te stoppen; uit/aan om opnieuw te starten. Niet gelijktijdig met eenmalige discovery. |

### Widgetinstellingen

- **Dynamische weerachtergrond** (`weather_background`), standaard aan. Alleen Air Conditioner. De globale Homey-locatie wordt gebruikt voor Open-Meteo. Uit schakelt de weersachtergrond en de aanvraag vanuit de widget uit.
- Alle drie widgets bieden apparaatselectie in de widget zelf; dit is geen afzonderlijke manifestinstelling. Maintenance ondersteunt meerdere apparaten. Technical en Maintenance hebben geen aanvullende widgetinstellingen.
- De snapshots verversen elke vijf seconden; dit is niet instelbaar en is niet hetzelfde als fysieke polling.

## English

Available in advanced device settings. Defaults are manifest defaults for new devices; existing devices may have different values. Settings are grouped in Homey as below, with short Dutch and English hints.

### General

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Polling interval (`polling_interval`) | 15 (15–600 seconds) | Base device polling interval. Confirmed dynamic readings are prioritized; not every protocol group is queried each cycle. |
| Debug level (`debug_level`) | info | Logging verbosity: Error, Warning, Information, HTTP, Verbose, Debug, Silly. Use Information normally; increase temporarily for troubleshooting. |
| Maximum number of errors before device becomes unavailable. (`max_number_of_errors_before_device_unavailable`) | 5 (0–20 ) | Threshold for consecutive failed state reads. Successful reads reset the failure counter. Zero does not mean unlimited retries. |

### Energy

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Energy measurement source (`midea_energy_source`) | auto | auto: valid group 04 or conservative group 07; external: external meter via Flow; native: group 04 with known support and decoding; outdoor: group 07 with estimated cumulative kWh; disabled: no new energy collection through this selector. Estimate is not calibrated for whole-appliance consumption. |
| Energy encoding (verify on your model) (`midea_energy_format`) | auto | Native group 04 decoding: auto (confirmed BCD only), disabled, bcd, binary (/10), binary100 (/100), mixed, bcdEnergyBinaryPower. Select a manual format only after model verification; does not affect group 07. |

### Maintenance and controls

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Local filter cleaning interval (`midea_filter_interval`) | 240 (200–2000 hours) | Local estimated powered-on time between cleanings. Counter starts after confirmed cleaning. Not a dirt measurement or cloud counter synchronization. |
| Allow filter reset (confirmed standard profile only) (`midea_filter_reset`) | Off | Allows hardware filter reset for a confirmed standard profile with supported filter alert. Does not itself reset anything; local cleaning confirmation is separate. |
| Enable sleep control on compatible C0 models (`midea_sleep_control`) | Off | Opt-in sleep control for compatible C0 models. Do not enable for unknown layouts. |
| State bit layout (confirmed model only) (`midea_state_profile`) | standard | standard: default C0. msmartAuxHeat: independent auxiliary heating, only with confirmed C0 profile. Wrong layout can cause incorrect control. |
| Confirm C0 profile for advanced controls (`midea_confirm_c0_profile`) | Off | Confirms known model layout for advanced C0 controls. Enable only after model validation; not a generic discovery switch. |

### Telemetry

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Automatically discover read-only diagnostics (`midea_auto_telemetry`) | On | Automatic read-only diagnostic discovery, prioritizing confirmed dynamic readings. Explicit probes can still run when disabled. |
| Probe operating hours (group 0) (`midea_telemetry_hours`) | Off | Group 00: powered, total operating and current cycle hours. Explicit query even when automatic telemetry is off. |
| Probe compressor diagnostics (group 1) (`midea_telemetry_compressor`) | Off | Group 01: actual/target compressor frequency, current, voltage, coil and discharge temperatures. |
| Probe indoor fan diagnostics (group 2) (`midea_telemetry_indoor_fan`) | Off | Group 02: actual/target indoor fan RPM and available water pump status. |
| Probe alternate outdoor fan (group 3) (`midea_telemetry_outdoor_fan`) | Off | Group 03: alternate actual outdoor fan RPM. Separated from group 05 target RPM under the experimental Q11 profile. |
| Enable extended Q11 group 5 diagnostics (validated layout only) (`midea_experimental_group5`) | Off | Experimental Q11 layout for compressor cycle runtime, cumulative compressor hours, target outdoor fan and defrost phase. Validated layout only. Runtime has 64 s steps and may wrap; cumulative hours and defrost phase require further physical validation. |

### Experimental protocol diagnostics

| Setting / ID | Default / range | Explanation |
| --- | --- | --- |
| Read-only BB protocol diagnostics (`midea_probe_bb`) | Off | Experimental read-only BB probes (0x10, 0x30, 0x11) for paired devices. No BB control or pairing. |
| Experimental telemetry discovery (one shot on save) (`midea_discovery_enabled`) | Off | One-shot read-only probe on save when enabled and a discovery setting changes. Toggle off/on to repeat. |
| Discovery protocol group (`midea_discovery_group`) | 6 | Groups 0–15. Known groups: 0–5, 7 and 11; others unknown. A response does not establish byte semantics. |
| Capture raw telemetry in console (`midea_discovery_raw`) | Off | Includes raw protocol data in one-shot discovery logs. Diagnostic use only. |
| Start telemetry validation (15 minutes, raw logs; toggle off to stop) (`midea_validation_enabled`) | Off | Temporary validation of groups 0,1,2,3,4,5,6,7,12 with raw/decoded data and Homey state. Up to 15 minutes/30 samples, nominal 30 s interval. Toggle off to stop and off/on to repeat. Not concurrent with one-shot discovery. |

### Widget settings

- **Dynamic weather background** (`weather_background`), on by default, Air Conditioner only. Approximate Homey location is used for Open-Meteo. Disable to turn off the background and widget weather request.
- All three widgets offer in-widget device selection; not a separate manifest setting. Maintenance supports multiple devices. Technical and Maintenance have no additional widget settings.
- Snapshots refresh every five seconds, not configurable and distinct from physical polling.


## Externe energiemeter / External energy meter (experimental)

**NL:** Optioneel; de automatische Midea-meting blijft standaard. Gebruik een fysieke meter die alleen deze airco meet. Kies bij de meter in Homey *Geavanceerde instellingen → Uitsluiten van Energie*. Verberg de meter desgewenst via *Apparaten → Verborgen apparaten*; hij blijft vindbaar en Flows blijven behouden. Verbergen alleen voorkomt geen dubbeltelling.

Kies daarna bij de airco **Externe energiemeter (via Flow)**, geef een unieke meternaam op en bevestig dat de fysieke meter is uitgesloten. Maak een Flow die elke minuut de actuele vermogentag en, indien aanwezig, de cumulatieve kWh-tag van dezelfde meter naar de kaart **Extern vermogen ontvangen** of **Extern vermogen en energie ontvangen** stuurt. Gebruik dezelfde meternaam/sleutel in de kaart. Gebruik uitsluitend één van beide kaarten. Stuur geen waarde als de bron onbereikbaar is. De app kan zonder brede Homey API-permissie niet controleren of een tag actueel is of werkelijk van de genoemde meter afkomstig is; stuur daarom geen herhaalde oude tags. Dezelfde opgegeven sleutel mag niet bij meerdere airco's worden gebruikt. Deel een fysieke meter niet over verschillende sleutels. Bij een gedeelde buitenunit moet de installatie als geheel slechts eenmaal worden geregistreerd; deze Flow-koppeling detecteert de fysieke topologie niet.

De app gebruikt werkelijke kWh-verschillen of integreert vermogen over de tijd. Een meterreset, bronwissel of lange meetonderbreking leidt niet tot geïmporteerd historisch verbruik. Na twee minuten zonder nieuwe Flow-metingen vervalt de actuele waarde; er is geen automatische terugval naar de interne meting. Bij ontkoppelen: stop de Flow, zet de airco terug op Automatisch of Uitgeschakeld en herstel de uitsluiting/zichtbaarheid van de meter zelf, zoals gewenst. De app kan de meterinstellingen niet automatisch wijzigen of verifiëren. Controleer Homey Energy op andere virtuele of fysieke dubbeltellingen.

**EN:** Optional Flow-based external source. Use a meter dedicated to this AC. Exclude it from Homey Energy first and optionally hide it using Homey's Hidden Devices. In AC settings select External energy meter, enter a unique meter name/key and confirm exclusion. Send fresh power and optional cumulative kWh tags from that same meter every minute using exactly one of the two new Flow actions. Use the same key. Do not send stale tags or share a physical meter across ACs/keys. The app cannot verify the tag's source, freshness or exclusion without broad Homey API permission. The app integrates W or uses kWh differences, skips resets and gaps, and expires live power after two minutes without input. No silent native fallback. On unlink, stop the Flow, switch the AC source, and manually restore the meter's previous Energy and visibility settings. Shared outdoor topology is not detected.
