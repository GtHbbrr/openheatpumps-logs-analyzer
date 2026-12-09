export const QUATT_CIC_MANUAL_DOCS = `
=== OFFICIËLE QUATT HEATPUMP GEBRUIKERSHANDLEIDING (SAMENVATTING) ===

1. SYSTEEM & REGELING (CiC)
- Quatt HeatPump is een lucht/water monoblock warmtepomp (R290, Single of Duo) aangestuurd door de Commander-in-Chief (CiC).
- Hybride werking: De warmtepomp verwarmt zoveel mogelijk. Zodra het vermogen onvoldoende is, schakelt de cv-ketel bij als naverwarmer. Bij voldoende capaciteit gaat de cv-ketel weer uit.
- Duo-configuratie: Bij lage warmtevraag kan de CiC één buitenunit draaien en na verloop van tijd wisselen tussen beide units voor gelijke levensduur.
- Thermostaten: Via OpenTherm gebruikt de CiC gemeten en gewenste kamertemperatuur. Bij zonesystemen zoals Honeywell EvoHome of Google Nest (die geen kamertemperatuur sturen) schakelt Quatt Support de CiC over op regeling via gevraagde watertemperatuur.

2. INSTELLINGEN IN DE QUATT-APP
- Tabblad 'Home-screen': Toont opgewekte warmte (kW), elektriciteitsverbruik (kW), status cv-ketel, buiten- en kamertemperatuur.
- Tabblad 'Inzicht': Dag/week/maand/jaar-overzicht van besparingen en COP. Via tabblad 'Instellingen' -> 'Uitgebreid inzicht' zijn grafieken van buiten-, kamer- en watertemperatuur zichtbaar.
- Tabblad 'Mijn Quatt':
  * SoundSlider: Instelbaar voor Dag (07:00-19:00) en Nacht (19:00-07:00) met 4 standen:
    1) Normal (Aanbevolen, hoogste prestaties en besparing, 55/58 dB(A))
    2) Library (Iets stiller, iets lagere efficiëntie)
    3) Silent (Lager geluidsniveau, lagere efficiëntie, 50/53 dB(A))
    4) Building 87 (Stilste stand, laagste vermogen en efficiëntie)
  * Stroom- en gastarieven: Enkel, Dubbel of Dynamisch invoeren voor juiste kostenoptimalisatie.
  * Verwarmingsopties:
    - 'Besparen': Kiest de goedkoopste warmtebron (warmtepomp of cv-ketel) op basis van energietarieven.
    - 'Duurzaam': Geeft maximale voorkeur aan de warmtepomp om CO2 te verlagen.
- Stooklijn & netwerk: Gebruikers kunnen de stooklijn of WiFi/kabel-verbinding van de CiC niet zelf wijzigen in de app; dit kan alleen via een hulpverzoek aan Quatt Support in het Help center.

3. TECHNISCHE SPECIFICATIES & ONDERHOUD
- Waterdruk: Aanbevolen tussen 1,5 en 2,0 bar. Bijvullen verplicht als druk onder 0,8 bar zakt.
- Nominaal waterdebiet: 800 l/u (condensorweerstand 20 kPa).
- Bedrijfslimieten: Buitentemperatuur -25 tot 45 °C, watertemperatuur 18 tot 70 °C.
- Vorstbescherming & uitschakelen: CiC en buitenunit moeten altijd op stroom blijven voor vorstbescherming en pompbeveiliging. Onder 0 °C opent bij stroomuitval de mechanische antivriesklep (sluit weer bij 7 °C).
- Nadraaien: De buitenunit kan blijven draaien nadat de kamertemperatuur is bereikt als de CiC een constant laag warmteniveau nodig acht om de temperatuur vast te houden.
`;
