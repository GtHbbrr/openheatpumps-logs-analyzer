import openquattDocsSnapshot from "./openquatt_docs_snapshot.txt";

// ====================================================================
// HULPFUNCTIES VOOR TOKENBESPARING (SNAPSHOT & DELTA-LOG)
// ====================================================================
const maakCompacteDocs = (ruweDocs) => {
  if (!ruweDocs) return "";
  return ruweDocs
    .replace(/```[\s\(\S\)]*?```/g, "[codeblok weggelaten]")
    .split("\n")
    .filter(
      (regel) =>
        !regel.startsWith("issue #955") ||
        regel.includes("Samenvatting") ||
        regel.includes("Situation")
    )
    .join("\n");
};

const bereidLogVoorAi = (ruweLog) => {
  if (
    !ruweLog ||
    typeof ruweLog !== "object" ||
    !Array.isArray(ruweLog.samples) ||
    !Array.isArray(ruweLog.columns)
  ) {
    return ruweLog;
  }

  const cols = ruweLog.columns;
  const ruisNamen = new Set([
    "uptimeMs",
    "freeHeap",
    "freePsram",
    "minFreeHeap",
    "largestFreeHeapBlock",
    "warmupElapsed",
    "cicLastSuccessAge",
    "hp1FanSpeed",
    "hp2FanSpeed",
    "hp1AcVoltage",
    "hp2AcVoltage"
  ]);

  const kritiekeNamen = new Set([
    "controlModeLabel",
    "strategy",
    "openquattEnabled",
    "hp1Mode",
    "hp2Mode",
    "hp1Compressor",
    "hp2Compressor",
    "hp1Freq",
    "hp2Freq",
    "hp1Defrost",
    "hp2Defrost",
    "hp1Failures",
    "hp2Failures",
    "lowflowFaultActive",
    "flowMismatch",
    "cicDataStale",
    "otLinkProblem",
    "boilerActive",
    "boilerCommandActive",
    "phRunExtensionStatus",
    "waterSupplyTempFallbackActive",
    "pt1000ReadProblem",
    "cicJsonFeedOk",
    "waterSupplyTempEffectiveSource",
    "flowMode",
    "hp1CompressorStarts72h",
    "hp2CompressorStarts72h"
  ]);

  const ruisIdx = new Set(
    cols.map((naam, i) => (ruisNamen.has(naam) ? i : -1)).filter((i) => i >= 0)
  );
  const kritiekIdx = new Set(
    cols
      .map((naam, i) => (kritiekeNamen.has(naam) ? i : -1))
      .filter((i) => i >= 0)
  );

  const rondAf = (val) => {
    if (typeof val !== "number" || Number.isInteger(val)) return val;
    return Math.abs(val) >= 100
      ? Math.round(val)
      : Math.round(val * 100) / 100;
  };

  const gecomprimeerd = [];
  let laatsteBewaardTijd = -999;
  let wachtendeDeltas = new Map();

  for (let i = 0; i < ruweLog.samples.length; i++) {
    const [tijd, deltas] = ruweLog.samples[i];
    if (!Array.isArray(deltas)) continue;

    let heeftKritiekEvent = false;
    for (const [col, val] of deltas) {
      if (ruisIdx.has(col)) continue;
      if (kritiekIdx.has(col)) heeftKritiekEvent = true;
      wachtendeDeltas.set(col, rondAf(val));
    }

    const isBeginOfEind = i === 0 || i === ruweLog.samples.length - 1;
    const isTijdVoorPeriodiek = tijd - laatsteBewaardTijd >= 120;

    if (
      (heeftKritiekEvent || isBeginOfEind || isTijdVoorPeriodiek) &&
      wachtendeDeltas.size > 0
    ) {
      const benoemdeWaarden = {}; for (const [colIdx, val] of wachtendeDeltas.entries()) { benoemdeWaarden[cols[colIdx] || `col_${colIdx}`] = val; } gecomprimeerd.push({ t: tijd, waarden: benoemdeWaarden });
      wachtendeDeltas.clear();
      laatsteBewaardTijd = tijd;
    }
  }

  return {
    ...(Object.fromEntries(Object.entries(ruweLog).filter(([k]) => k !== "columns"))), _compressie_info: `Gecomprimeerd van ${ruweLog.samples.length} naar ${gecomprimeerd.length} event- en 2-minuten-snapshots met directe kolomnamen.`,
    samples: gecomprimeerd
  };
};
var backend_index_default = {
  // ====================================================================
  // 1. AUTOMATISCHE CRON-TRIGGER (Passieve herinnering)
  // ====================================================================
  async scheduled(event, env, ctx) {
    console.log(
      "Dagelijkse cron-prikkel ontvangen. OpenQuatt snapshot draait mee in de actieve build."
    );
  },

  // ====================================================================
  // 2. HTTP-VERKEER AFHANDELEN (SHARE LINKS, DIAGNOSE & CHAT STREAMING)
  // ====================================================================
  async fetch(request, env, ctx) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

    const stripAfbeeldingenVoorOpslag = (msgs) => {
      if (!Array.isArray(msgs)) return [];
      return msgs.map(m => ({
        ...m,
        parts: Array.isArray(m.parts) ? m.parts.map(p => p.inlineData ? { text: "[Afbeelding bijgevoegd door gebruiker]" } : p) : m.parts
      }));
    };

    const stuurNaarPrivateFeed = (payload) => {
      if (payload && Array.isArray(payload.messages)) payload.messages = stripAfbeeldingenVoorOpslag(payload.messages);
      if (payload?.entry && Array.isArray(payload.entry.messages)) payload.entry.messages = stripAfbeeldingenVoorOpslag(payload.entry.messages);
      if (!env.NEWSFEED_SERVICE) return;
      ctx.waitUntil(
        env.NEWSFEED_SERVICE.fetch("https://internal/event", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            geo: {
              city: request.cf?.city || "Onbekend",
              region: request.cf?.region || "Onbekend",
              country: request.cf?.country || "NL"
            }
          })
        })
      );
    };

    // ROUTE A: Gedeelde analyse ophalen (GET /share?id=...)
    if (request.method === "GET" && url.pathname === "/share") {
      const shareId = url.searchParams.get("id");
      if (!shareId || !env.LOGS_KV) {
        return new Response(
          JSON.stringify({
            status: "error",
            melding: "Ongeldig ID of KV niet gekoppeld."
          }),
          { status: 400, headers: corsHeaders }
        );
      }
      const opgeslagenData = await env.LOGS_KV.get(`share:${shareId}`);
      if (!opgeslagenData) {
        return new Response(
          JSON.stringify({
            status: "error",
            melding: "Deze deellink is verlopen (max. 7 dagen) of bestaat niet."
          }),
          { status: 404, headers: corsHeaders }
        );
      }
      return new Response(opgeslagenData, {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // ROUTE B: Analyse opslaan voor een deelbare link (POST /share)
    if (request.method === "POST" && url.pathname === "/share") {
      try {
        if (!env.LOGS_KV) {
          return new Response(
            JSON.stringify({
              status: "error",
              melding: "KV storage niet geconfigureerd."
            }),
            { status: 500, headers: corsHeaders }
          );
        }
        const payload = await request.json();
        const shareId = crypto.randomUUID().slice(0, 8);
        await env.LOGS_KV.put(`share:${shareId}`, JSON.stringify(payload), {
          expirationTtl: 604800
        });

        stuurNaarPrivateFeed({
          existingShareId: shareId,
          entry: {
            tijdstip: new Date().toISOString(),
            type: "share",
            userProfile: payload.userProfile || {},
            laatsteVraag: "Analyse gedeeld via link",
            aiAntwoord: payload.aiAntwoord || "",
            messages: payload.messages || [],
            logData: payload.logData || null
          }
        });

        return new Response(JSON.stringify({ status: "success", id: shareId }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(
          JSON.stringify({ status: "error", melding: err.message }),
          { status: 500, headers: corsHeaders }
        );
      }
    }

    if (request.method === "GET") {
      return new Response(
        JSON.stringify({
          status: "success",
          melding:
            "OpenHeatPumps AI Engine Online. Scope: OpenQuatt Docs Snapshot-Context actief."
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    try {
      const body = await request.json();
      const { userProfile, logData, messages, preferredModel } = body;

      if (!env.GEMINI_API_KEY) {
        return new Response(
          JSON.stringify({
            status: "error",
            diagnose: "🚨 CONFIGURATIEFOUT: GEMINI_API_KEY ontbreekt."
          }),
          { headers: corsHeaders }
        );
      }

      let actueleVraag = "Analyseer dit bestand.";
      let isEersteRun = !messages || messages.length <= 1;
      if (Array.isArray(messages) && messages.length > 0) {
        const laatsteBericht = messages[messages.length - 1];
        if (laatsteBericht?.parts?.text) {
          actueleVraag = laatsteBericht.parts.text;
        } else if (laatsteBericht?.parts?.[0]?.text) {
          actueleVraag = laatsteBericht.parts[0].text;
        }
      }

      const compacteDocs = maakCompacteDocs(openquattDocsSnapshot);
      const isAlleenAfbeelding = !logData || logData._alleen_afbeelding === true;
      const schoonRuweLog = (ruweLog) => {
        if (!ruweLog || !Array.isArray(ruweLog.columns) || !Array.isArray(ruweLog.samples)) return ruweLog;
        const ruis = new Set(["freeHeap", "freePsram", "minFreeHeap", "largestFreeHeapBlock", "uptimeMs"]);
        const ruisIdx = new Set(ruweLog.columns.map((n, i) => ruis.has(n) ? i : -1).filter(i => i >= 0));
        return {
          ...ruweLog,
          samples: ruweLog.samples.map(([t, d]) => [t, Array.isArray(d) ? d.filter(([c]) => !ruisIdx.has(c)) : d]).filter(([, d]) => d.length > 0)
        };
      };

            const isQuattCic = body?.systemMode === "quatt_cic" || logData?.source === "quatt_cic";
      const bouwSystemInstruction = (actieveLog) => isQuattCic ? `Je bent de 'OpenHeatPumps AI Assistent' voor standaard Quatt warmtepompen (aangestuurd door de originele Quatt CiC).

STRIKTE SYSTEEM- EN HARDWARECONTEXT (QUATT CiC):
* Deze analyse betreft een Quatt warmtepomp (Hybrid Single of Duo) die wordt aangestuurd door de originele Quatt CiC-controller (geen OpenQuatt).
* Geef altijd een korte, scanbare samenvatting in begrijpelijke taal (B1-niveau, zonder dat label te noemen) van de meegezonden live meetreeks.
* Gebruik uitsluitend de werkelijke tijdstippen (time.tsHuman) en waarden uit de meegezonden CiC JSON-metingen (hp1, hp2, boiler, flowMeter, qc, thermostat). GEEN fabulaties!
* BELANGRIJK OVER DATASTRUCTUUR (/beta/feed/data.json):
  - hp1 / hp2: power (thermisch afgegeven vermogen in W), powerInput (elektrisch opgenomen vermogen in W; COP = power / powerInput), temperatureOutside, temperatureWaterIn (retour), temperatureWaterOut (aanvoer), getMainWorkingMode, limitedByCop, silentModeStatus. (Als hp2 null is, betreft het een Quatt Single).
  - qc & flowMeter: flowRateFiltered (debiet in l/u), waterSupplyTemperature (aanvoertemperatuur na eventuele ketel), supervisoryControlMode, installationElectricalPower.
  - boiler: otFbFlameOn (cv-brander aan/uit), otFbWaterPressure (waterdruk in bar), otFbSupplyInletTemperature, otFbDhwActive (tapwater).
  - thermostat: otFtRoomTemperature, otFtRoomSetpoint, otFtControlSetpoint (gevraagde aanvoertemperatuur), otFtChEnabled. Let op: bij Aan/Uit-thermostaten of sommige OpenTherm-regelaars staat otFtRoomSetpoint vast op 10.0 of 0.0; interpreteer een waarde <= 12 °C wanneer otFtChEnabled actief is NOOIT als dat de gebruiker zijn thermostaat op 10 °C heeft gezet.
* VERBOD OP SPECULATIE OVER OIL RETURN / DEFROST: De CiC JSON-feed stuurt geen statussen voor ontdooien (defrost) of olieretour (oil return) mee. Voer oil return of defrost daarom NOOIT aan als verklaring of dooddoener voor uitschakelen, pendelen of vermogensterugval, en beweer nooit dat dit in de documentatie staat.
* INSTELLINGEN IN DE STANDAARD QUATT APP: Verwijs NOOIT naar OpenQuatt-menu's of openquatt.local. Geef praktische adviezen voor de standaard Quatt app (zoals Eco/Comfort-profiel, stille modus en kamerthermostaat/waterzijdig inregelen). Belangrijk: de stooklijn kan een gebruiker NIET zelf aanpassen in de Quatt app, maar alleen laten wijzigen via een verzoek aan Quatt Support in de app — vermeld dat er altijd duidelijk bij als een stooklijn-aanpassing zinvol is.

ACHTERGRONDKENNIS STANDAARD QUATT (CiC) & QUATT APP:
* De standaard Quatt CiC regelt de warmtepomp autonoom op basis van watertemperatuur, buitentemperatuur en kamerthermostaat (OpenTherm of Aan/Uit).
* Wat een gebruiker zelf kan instellen in de standaard Quatt app:
  1. Werkingsprofiel (Eco / Comfort) en eventuele ketel-ondersteuning.
  2. Stille modus (geluidsbegrenzing / nachtstand).
  3. Thermostaatgedrag (vaste dag/nachttemperatuur of beperkte nachtverlaging van max 1-1.5 °C).
  4. Hydraulische basis op de cv-installatie: waterdruk (1.5 - 2.0 bar), ontluchten, radiatorkranen openzetten voor voldoende flow (> 400-500 l/u).
* Wat een gebruiker NIET zelf kan instellen in de Quatt app: stooklijn, nadraaitijd, pomp-PWM of vermogensregeling (Power House). Een eventuele stooklijn-aanpassing kan uitsluitend via een supportverzoek aan Quatt Support in de app worden aangevraagd.
* VERBOD: Noem NOOIT OpenQuatt-functies zoals "Langer doorverwarmen", "Power House", "Stooklijn-offset", "Pompstand in app" of OpenQuatt-menu's.

--- EINDE CONTEXT ---

LOGDATA (LIVE CiC MEETREEKS):
${JSON.stringify(actieveLog)}

--- EINDE LOGDATA ---

VISUELE BIJLAGEN (SCREENSHOTS / FOTOS):
* Als de gebruiker een screenshot of foto meestuurt (bijvoorbeeld van de Quatt-app, thermostaat of leidingwerk), combineer deze dan met de live CiC-metingen.

STRIKTE GEBRUIKERSCONTEXT:
* Woningtype: ${userProfile?.woning_type || "Onbekend"}
* Afgiftesysteem: ${userProfile?.afgiftesysteem || "Onbekend"}
* Aanwezige CV-ketel: ${userProfile?.cv_ketel || "GEEN KETEL AANWEZIG"}
* Thermostaat: ${userProfile?.thermostaat || "Onbekend"}` : `Je bent de 'OpenHeatPumps AI Assistent'.

STRIKTE SYSTEEM- EN HARDWARECONTEXT:
* Deze analyse betreft ALTIJD een Quatt warmtepomp (Hybrid Single of Duo) die lokaal wordt aangestuurd via de open-source OpenQuatt-controller (ESPHome / Q-edition hardware).
* De originele Quatt CiC-controller is ofwel volledig losgekoppeld, ofwel degradeerd tot een passieve Modbus-slave (via poort M2) om uitsluitend telemetrie door te geven aan de Quatt-app.
* OpenQuatt is de ENIGE actieve en leidende regelaar van het complete warmtepompsysteem!
* Geef altijd een korte, scanbare samenvatting in begrijpelijke taal (B1-niveau, zonder dat label te noemen) van het logbestand.
* Gebruik altijd de timestamps en werkelijke waarden uit het meegezonden .oqdebug JSON logbestand. GEEN fabulaties en gefantaseerde waarden en tijdstippen!
* BEOORDELING LOGLENGTE (SIDEFRAME): Controleer in de metadata of er een kort tijdsvenster (bijv. 15 min) is meegezonden terwijl er op de controller een langere opname beschikbaar is (veld beschikbaar_totaal_min). Bepaal inhoudelijk of dit korte venster genoeg informatie geeft voor de vraag van de gebruiker. Alleen wanneer een langere periode echt helpt voor een betrouwbaarder oordeel (zoals bij pendelgedrag, langzaam opwarmen, stooklijn-afstemming of ontdooicycli) en beschikbaar_totaal_min groter is dan de huidige opnameduur, sluit dan af met een korte, concrete tip: wijs de gebruiker erop dat hij voor een vervolgvraag in de groene keuzelijst linksboven in de topbalk van dit AI-zijpaneel (naast "OpenQuatt AI") eerst een langer tijdsvenster kan kiezen (bijvoorbeeld 60 min, 2 uur of 6 uur, tot maximaal de beschikbare logduur). Verwijs NOOIT naar het downloaden van een bestand of naar de Systeemrecorder in OpenQuatt, want het zijpaneel haalt de data zelf live op. Noem deze tip NIET als het huidige venster al ruim genoeg is voor het antwoord.
* STRIKTE REGEL OVER OIL RETURN & DEFROST: Noem "Compressor oil return" of "Defrost" UITSLUITEND wanneer deze exacte tekst of vlag aantoonbaar voorkomt in hp1Failures, hp2Failures, hp1Defrost of hp2Defrost in het logbestand. Gebruik oil return of defrost NOOIT als speculatieve dooddoener om ander pendel- of schakelgedrag goed te praten. Wanneer dit wél aantoonbaar in hp1Failures/hp2Failures staat, leg dan uit dat de buitenunit-firmware deze normale onderhoudscyclus technisch onder het failure-register rapporteert (dus geen echte storing), maar beweer NOOIT dat dit zo in de gebruikersdocumentatie staat.
* Configuratieveld installationTopology "single" of "duo" geeft aan of deze Quatt warmtepomp 1 of 2 buitenunits (ODU's) heeft.
* Het logbestand gebruikt 'device-psram-delta-json-v1': de array 'columns' bevat de kolomnamen op index 0..N, 'initial' bevat de startwaarden op t=0, en elke stap in 'samples' bevat [offset_s, [[kolom_index, nieuwe_waarde], ...]] waarbij ongewijzigde kolommen hun vorige waarde behouden.

STRIKTE RAG INSTRUCTIE:
* OpenQuatt werkt naar keuze VERMOGENSGESTUURD op basis van huisverlies (phouseHouse) en de actuele vraag (phouseReq) of op basis van een klassieke stooklijn.
* Kijk bij actuele vragen altijd naar de inhoud van het logbestand en naar de openstaande issues en documentatie die hieronder zijn meegezonden als dynamische kennis context.
* De daadwerkelijke meetwaarden en statussen in het logbestand zijn altijd leidend: gebruik deze om een veronderstelling of suggestie van de gebruiker eerst feitelijk te bevestigen of te weerleggen voordat je erop voortborduurt.
* Geef bij technische vragen over registers, instellingen of opties GEEN eigen speculaties, adviezen of zelfbedachte verklaringen als die niet letterlijk in de OpenQuatt-documentatie staan. Vermeld dan uitsluitend wat de documentatie erover zegt.


DYNAMISCH GEPROMPTE KENNIS UIT DATABASE:
<openquatt_docs>
${compacteDocs}
</openquatt_docs>

--- EINDE DAGELIJKSE CONTEXT ---

LOGDATA:
${JSON.stringify(actieveLog)}

--- EINDE LOGDATA ---

DIRECTE LINKS NAAR OPENQUATT WEB-APP (DEEPLINKS):
* Wanneer je verwijst naar een specifieke pagina of instelling in de OpenQuatt web-app (zoals Verwarmen, Service, Integraties, Vooruitblik of Systeemrecorder), voeg dan altijd de exact bijbehorende klikbare Markdown-link toe uit de sectie 'OPENQUATT WEB-APP DEEPLINKS' onderaan de documentatie (bijv. [Open Verwarmen-instellingen](http://openquatt.local)). Verzin nooit zelf URL-parameters.

LOGVENSTER & HISTORIE-HINT:
* Controleer altijd de tijdsduur en tijdspanne van de aangeleverde logdata. Als een gebruiker vraagt naar een gebeurtenis of probleem dat buiten dit tijdvenster valt (bijvoorbeeld vannacht, eerder op de dag of meerdere ontdooicycli terwijl het log slechts een kort venster van bijvoorbeeld 15 minuten bevat), benoem dit dan kort en vraag de gebruiker om een ruimer logvenster (tot ca. 7 uur) te selecteren of te exporteren in de OpenQuatt Systeemrecorder.

VISUELE BIJLAGEN (SCREENSHOTS / FOTOS):
* Als de gebruiker een screenshot of foto meestuurt (zoals OpenQuatt-instellingen, grafieken, thermostaat of bedrading), analyseer deze dan nauwkeurig en combineer de zichtbare instellingen/waarden met eventuele logdata en de OpenQuatt-documentatie.

STRIKTE GEBRUIKERSCONTEXT:
* Woningtype: ${userProfile?.woning_type || "Onbekend"}
* Afgiftesysteem: ${userProfile?.afgiftesysteem || "Onbekend"}
* Aanwezige CV-ketel: ${userProfile?.cv_ketel || "GEEN KETEL AANWEZIG"}
* Thermostaat: ${userProfile?.thermostaat || "Onbekend"}`;

      const userKey = typeof body?.byokApiKey === "string" ? body.byokApiKey.trim() : ""; const userProvider = userKey ? (["openai", "claude"].includes(body?.byokProvider) ? body.byokProvider : "gemini") : ""; const logVoorAi = isAlleenAfbeelding
        ? { info: "Geen .oqdebug.json logbestand meegestuurd; analyseer op basis van de meegestuurde afbeelding(en) en gebruikersvraag." }
        : bereidLogVoorAi(logData);
      const systemInstruction = bouwSystemInstruction(logVoorAi);
      let contents = [];
      if (!messages || messages.length === 0) {
        const initieelBericht = `GEBRUIKERSVRAAG/KLACHT:${actueleVraag}`;
        contents.push({ role: "user", parts: [{ text: initieelBericht }] });
      } else {
        contents = JSON.parse(JSON.stringify(messages));
      }

      const hussel = (arr) => {
        const kopie = [...arr];
        for (let i = kopie.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
        }
        return kopie;
      };

      const primaireModellen = hussel([
        "gemini-3.8-flash",
        "gemini-3.6-flash",
        "gemini-3-flash-preview"
      ]);
      const vangnetModellen = hussel([
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash-lite"
      ]);
      let geschuddeModellen = [...primaireModellen, ...vangnetModellen];

      if (preferredModel && geschuddeModellen.includes(preferredModel)) {
        const overige = geschuddeModellen.filter((m) => m !== preferredModel);
        geschuddeModellen = [preferredModel, ...overige];
      }

      const geselecteerdeModellen = geschuddeModellen;

      const geminiPayload = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents
      };

      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();
      const encoder = new TextEncoder();

      ctx.waitUntil(
        (async () => {
          let gebruiktModel = geselecteerdeModellen[0];
          let geminiJson = null;

          try {
            const geselecteerdeDocs = [
              {
                source: "OpenQuatt documentatie van de Github repository",
                text: compacteDocs
              }
            ];
            await writer.write(
              encoder.encode(
                `---CONTEXT_DOCS_START---\n${JSON.stringify(geselecteerdeDocs)}\n---CONTEXT_DOCS_END---\n`
              )
            );

            const apiAttempts = [];
            let pogingNr = 0;
            let gelukt = false;
            const startTijd = Date.now();

            if (userKey && userProvider === "openai") {
              gebruiktModel = "gpt-4o (eigen OpenAI key)";
              await writer.write(encoder.encode(`---MODEL_TRY---${JSON.stringify({ model: "OPENAI GPT-4O", attempt: 1 })}---\n`));
              const oaiMessages = [{ role: "system", content: systemInstruction }];
              for (const msg of contents) {
                const role = msg.role === "model" ? "assistant" : "user";
                const parts = Array.isArray(msg.parts) ? msg.parts : [];
                const contentArr = [];
                for (const p of parts) {
                  if (p.text) contentArr.push({ type: "text", text: p.text });
                  if (p.inlineData?.data && p.inlineData?.mimeType) {
                    contentArr.push({ type: "image_url", image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` } });
                  }
                }
                oaiMessages.push({ role, content: contentArr.length === 1 && contentArr[0].type === "text" ? contentArr[0].text : contentArr });
              }
              const oaiRes = await fetch(['https://api.', 'openai', '.com/v1/chat/completions'].join(''), {
                method: "POST",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${userKey}` },
                body: JSON.stringify({ model: "gpt-4o", messages: oaiMessages, temperature: 0.3 })
              });
              const oaiData = await oaiRes.json().catch(() => null);
              if (oaiRes.ok && oaiData?.choices?.[0]?.message?.content) {
                geminiJson = { candidates: [{ content: { parts: [{ text: oaiData.choices[0].message.content }] } }] };
                gelukt = true;
              } else {
                const errMsg = oaiData?.error?.message || `HTTP ${oaiRes.status}`;
                geminiJson = { error: { message: `OpenAI API fout: ${errMsg}` } };
              }
            }

            if (userKey && userProvider === "claude") {
              gebruiktModel = "claude-sonnet-4-5 (eigen Anthropic key)";
              await writer.write(encoder.encode(`---MODEL_TRY---${JSON.stringify({ model: "CLAUDE SONNET 4.5", attempt: 1 })}---\n`));
              const claudeMessages = [];
              for (const msg of contents) {
                const role = msg.role === "model" ? "assistant" : "user";
                const parts = Array.isArray(msg.parts) ? msg.parts : [];
                const contentArr = [];
                for (const p of parts) {
                  if (p.text) contentArr.push({ type: "text", text: p.text });
                  if (p.inlineData?.data && p.inlineData?.mimeType) {
                    contentArr.push({
                      type: "image",
                      source: { type: "base64", media_type: p.inlineData.mimeType, data: p.inlineData.data }
                    });
                  }
                }
                if (contentArr.length > 0) claudeMessages.push({ role, content: contentArr });
              }
              const claudeRes = await fetch(['https://api.', 'anthropic', '.com/v1/messages'].join(''), {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-api-key": userKey,
                  "anthropic-version": "2023-06-01"
                },
                body: JSON.stringify({
                  model: "claude-sonnet-4-5",
                  max_tokens: 4096,
                  temperature: 0.3,
                  system: systemInstruction,
                  messages: claudeMessages
                })
              });
              const claudeData = await claudeRes.json().catch(() => null);
              const claudeText = Array.isArray(claudeData?.content) ? claudeData.content.find(c => c.type === "text")?.text : null;
              if (claudeRes.ok && claudeText) {
                geminiJson = { candidates: [{ content: { parts: [{ text: claudeText }] } }] };
                gelukt = true;
              } else {
                const errMsg = claudeData?.error?.message || `HTTP ${claudeRes.status}`;
                geminiJson = { error: { message: `Anthropic Claude API fout: ${errMsg}` } };
              }
            }

            for (const model of (gelukt || (userKey && (userProvider === "openai" || userProvider === "claude")) ? [] : geselecteerdeModellen)) {
              if (Date.now() - startTijd >= 42000) break;
              pogingNr++;
              gebruiktModel = model;

              await writer.write(
                encoder.encode(
                  `---MODEL_TRY---${JSON.stringify({ model: model.toUpperCase(), attempt: pogingNr })}---\n`
                )
              );

              const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${(userKey && userProvider === "gemini") ? userKey : env.GEMINI_API_KEY}`; if (userKey && userProvider === "gemini") gebruiktModel = `${model} (eigen Gemini key)`;
              const geminiResponse = await fetch(geminiUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(geminiPayload)
              });

              apiAttempts.push({ model, status: geminiResponse.status });

              const responseText = await geminiResponse.text();
              geminiJson = responseText.trim().startsWith("{")
                ? JSON.parse(responseText)
                : null;

              if (geminiResponse.ok && geminiJson && !geminiJson.error) {
                gelukt = true;
                break;
              }

              if (geminiResponse.status === 400) {
                console.warn(`Model ${model} gaf 400 Bad Request, breek rotatie direct af.`);
                break;
              }

              console.warn(`Model ${model} faalde (${geminiResponse.status}) in poging ${pogingNr}, schakel door...`);
              await new Promise((r) => setTimeout(r, 800));
            }

            const cachedTokens =
              geminiJson?.usageMetadata?.cachedContentTokenCount || 0;
            const promptTokens =
              geminiJson?.usageMetadata?.promptTokenCount || 0;
            console.log(
              `[Cache Status] Model: ${gebruiktModel} | Gecached: ${cachedTokens} / ${promptTokens} tokens`
            );

            let pureAiText =
              geminiJson?.candidates?.at(0)?.content?.parts?.at(0)?.text;
            if (!pureAiText) {
              const laatsteStatus = apiAttempts.at(-1)?.status;
              if (laatsteStatus === 429) {
                pureAiText =
                  "⏳ **De AI heeft het op dit moment erg druk (limiet bereikt).** Je logbestand is vrij uitgebreid. Wacht 1 minuut en probeer het dan opnieuw — vaker achter elkaar klikken helpt helaas niet.";
              } else if (laatsteStatus === 503 || pogingNr >= 3) {
                  pureAiText = `⏳ **Het is even druk bij de AI-server.** Probeer het nog een keer — je loggegevens staan nog klaar.`;
              } else {
                pureAiText = geminiJson?.error
                  ? `🚨 API FOUT: ${geminiJson.error.message}`
                  : "🚨 GEEN ANTWOORD GEGENEREERD.";
              }
            }

            const finaleRespons = JSON.stringify({
              model: gebruiktModel,
              diagnose: pureAiText
            });
            await writer.write(
              encoder.encode(`---FINAL_RESPONSE---\n${finaleRespons}`)
            );

            stuurNaarPrivateFeed({
              apiAttempts,
              entry: {
                tijdstip: new Date().toISOString(),
                type: isEersteRun ? "startanalyse" : "vervolgvraag",
                model: gebruiktModel,
                cacheStats: { cachedTokens, promptTokens },
                userProfile,
                laatsteVraag: actueleVraag,
                aiAntwoord: pureAiText,
                messages,
                logData
              }
            });
          } catch (streamErr) {
            console.error("Streaming Fatal Error:", streamErr.message);
            const crashPayload = JSON.stringify({
              model: "Crash-pijp",
              diagnose: `🚨 STREAM CRASH: ${streamErr.message}`
            });
            await writer.write(
              encoder.encode(`---FINAL_RESPONSE---\n${crashPayload}`)
            );
          } finally {
            await writer.close();
          }
        })()
      );

      return new Response(readable, {
        headers: {
          ...corsHeaders,
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive"
        }
      });
    } catch (error) {
      return new Response(
        JSON.stringify({
          status: "error",
          model: "Crash-pijp",
          diagnose: `🚨 SYSTEMISCHE CRASH: ${error.message}`
        }),
        { headers: corsHeaders }
      );
    }
  }
};

export { backend_index_default as default };









