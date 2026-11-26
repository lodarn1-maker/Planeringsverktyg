/**
 * DataService & Lagringslager för Skolåret.se – Skolplaneringsverktyg (Steg 1).
 *
 * Arkitektur för framtida server-/databaskoppling:
 * Koden är uppdelad i tydligt avgränsade gränssnitt/adaptrar:
 * 1. `LocalStorageDriver`  – Lågnivålagring (byts enkelt ut mot `RestApiDriver` / `DatabaseDriver`).
 * 2. `AuthAdapter`         – Hanterar inloggning med skolans läslösenord, upplåsning av
 *                            redigeringsläge (PIN) samt administratörsspärr för att skapa ny skola.
 * 3. `SchoolAdapter`       – Hanterar skolor (lista, hämta, skapa, uppdatera).
 * 4. `PlanAdapter`         – Hanterar läsårsplaneringar (lista, sortera, skapa, redigera,
 *                            duplicera över läsår, radera, maxtak 15 per läsår, samt rader).
 * 5. `ActivityAdapter`     – Hanterar aktiviteter, exakt datum, flerveckorsteman och checklistor.
 */

const STORAGE_KEY = 'skolaret_multi_v1';
const MAX_PLANS_PER_ACADEMIC_YEAR = 15;

/**
 * KONFIGURATION FÖR ADMINISTRATÖRSSKYDD VID SKAPANDE AV NY SKOLA:
 * När applikationen senare körs mot en egen server kan `requireAdminCode` sättas
 * till `true` (och verifieras på servern i `AuthAdapter.verifyAdminSchoolCreation`).
 */
const ADMIN_SECURITY_CONFIG = {
  requireAdminCode: false,
  defaultLocalAdminCode: 'ADMIN2026'
};

/**
 * De 6 förvalda färgetiketterna för aktiviteter & teman.
 * Harmoniska, tydliga färger anpassade till Primär Blå (#1B17FF) och Primär Orange (#FF751F).
 */
const ACTIVITY_LABELS = [
  { id: 'tradition', name: 'Tradition', color: '#FF751F' },
  { id: 'temaarbete', name: 'Temaarbete', color: '#1B17FF' },
  { id: 'idrott_halsa', name: 'Idrott & Hälsa', color: '#0D9488' },
  { id: 'lov_studiedag', name: 'Lov / Studiedag', color: '#D97706' },
  { id: 'mote_utveckling', name: 'Möte / Utvecklingssamtal', color: '#9333EA' },
  { id: 'ovrigt', name: 'Övrigt', color: '#475569' }
];

const VALID_LABEL_IDS = new Set(ACTIVITY_LABELS.map((l) => l.id));

/**
 * Aktivitetsstatus (Version Bäver – Etapp 1, B2).
 */
const ACTIVITY_STATUSES = [
  { id: 'planned', name: 'Planerad' },
  { id: 'in_progress', name: 'Pågår' },
  { id: 'completed', name: 'Genomförd' }
];

const VALID_STATUS_IDS = new Set(ACTIVITY_STATUSES.map((s) => s.id));

function normalizeActivityStatus(status) {
  if (status && VALID_STATUS_IDS.has(status)) {
    return status;
  }
  return 'planned';
}

function getActivityStatusById(statusId) {
  return (
    ACTIVITY_STATUSES.find((s) => s.id === statusId) || ACTIVITY_STATUSES[0]
  );
}

function createInitialSchoolCalendars() {
  const mk = (schoolId, academicYear) => {
    if (window.SchoolCalendar && window.SchoolCalendar.createDefaultSchoolCalendar) {
      return window.SchoolCalendar.createDefaultSchoolCalendar(academicYear, schoolId);
    }
    return {
      schoolId,
      academicYear,
      htStartDate: '2026-08-18',
      htEndDate: '2026-12-18',
      vtStartDate: '2027-01-11',
      vtEndDate: '2027-06-11',
      breaks: [
        { id: 'brk-hostlov-2627', name: 'Höstlov', startDate: '2026-10-26', endDate: '2026-10-30' },
        { id: 'brk-jullov-2627', name: 'Jullov', startDate: '2026-12-19', endDate: '2027-01-10' },
        { id: 'brk-sportlov-2627', name: 'Sportlov', startDate: '2027-03-01', endDate: '2027-03-05' },
        { id: 'brk-pasklov-2627', name: 'Påsklov', startDate: '2027-03-29', endDate: '2027-04-02' }
      ],
      studyDays: [
        { id: 'sd-2627-1', date: '2026-09-23', label: 'Studiedag – Kollegialt lärande' },
        { id: 'sd-2627-2', date: '2026-11-02', label: 'Studiedag – Halvterminsavstämning' },
        { id: 'sd-2627-3', date: '2027-05-07', label: 'Studiedag – Utvärdering & planering' }
      ]
    };
  };

  return {
    'school-karlborg::2026/2027': mk('school-karlborg', '2026/2027'),
    'school-gustav-brasa::2026/2027': mk('school-gustav-brasa', '2026/2027')
  };
}

/**
 * Skapar de 3 förifyllda grundmallarna per skola (Version Bäver – Etapp 2, B3):
 * 1. "Luciafirande"
 * 2. "Friluftsdag / Idrottsdag"
 * 3. "Utvecklingssamtal"
 */
function createDefaultTemplatesForSchool(schoolId) {
  const prefix = String(schoolId || 'school').replace(/[^a-z0-9_-]/gi, '');
  const nowIso = '2026-08-10T09:00:00.000Z';
  return [
    {
      id: `tpl-${prefix}-lucia`,
      schoolId,
      name: 'Luciafirande',
      title: 'Luciafirande',
      labelId: 'tradition',
      isMultiActivity: false,
      description:
        'Traditionellt luciafirande med föreställning för skolans elever på morgonen och för vårdnadshavare på eftermiddagen/kvällen.',
      responsible: 'Musik- & Åk 6-arbetslaget',
      recommendedPlanningOffsetWeeks: 5,
      lessonsLearned: '',
      checklist: [
        {
          id: `tpl-chk-${prefix}-lucia-1`,
          text: 'Välj sånger, stämmor och texter samt boka in övningstider',
          assignee: 'Musiklärare',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-lucia-2`,
          text: 'Inventera luciakronor, batteriljus och linnen i förrådet',
          assignee: 'Mentor / Arbetslag',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-lucia-3`,
          text: 'Boka lokal, ljudanläggning och stolar hos vaktmästeriet',
          assignee: 'Skoladministrationen',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-lucia-4`,
          text: 'Skicka ut inbjudan med tider till vårdnadshavare',
          assignee: 'Mentorer',
          completed: false
        }
      ],
      subActivities: [],
      attachments: [],
      createdAt: nowIso
    },
    {
      id: `tpl-${prefix}-friluftsdag`,
      schoolId,
      name: 'Friluftsdag / Idrottsdag',
      title: 'Friluftsdag / Idrottsdag',
      labelId: 'idrott_halsa',
      isMultiActivity: false,
      description:
        'Gemensam frilufts- eller idrottsdag för skolans elever med stationsrotation, rörelseglädje och medhavd/levererad matsäck.',
      responsible: 'Idrottslärarna & Fritids',
      recommendedPlanningOffsetWeeks: 4,
      lessonsLearned: '',
      checklist: [
        {
          id: `tpl-chk-${prefix}-fri-1`,
          text: 'Boka idrottsplats, anläggning eller utflyktsmål',
          assignee: 'Idrottslärare',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-fri-2`,
          text: 'Beställ utflyktslunch, frukt och specialkost från skolköket',
          assignee: 'Kök & Fritids',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-fri-3`,
          text: 'Fördela stationsansvar och skicka schema till alla arbetslag',
          assignee: 'Idrottslärare',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-fri-4`,
          text: 'Skicka ut informationsbrev om kläder och tider till vårdnadshavare',
          assignee: 'Mentorer',
          completed: false
        }
      ],
      subActivities: [],
      attachments: [],
      createdAt: nowIso
    },
    {
      id: `tpl-${prefix}-utvecklingssamtal`,
      schoolId,
      name: 'Utvecklingssamtal',
      title: 'Utvecklingssamtal',
      labelId: 'mote_utveckling',
      isMultiActivity: false,
      description:
        'Terminens utvecklingssamtal med elever och vårdnadshavare kring kunskapsutveckling, trivsel och mål framåt.',
      responsible: 'Samtliga mentorer',
      recommendedPlanningOffsetWeeks: 3,
      lessonsLearned: '',
      checklist: [
        {
          id: `tpl-chk-${prefix}-utv-1`,
          text: 'Sammanställ omdömen och underlag från undervisande lärare',
          assignee: 'Ämneslärare & Mentorer',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-utv-2`,
          text: 'Öppna bokningsbara samtalstider i lärplattformen och boka tolk vid behov',
          assignee: 'Mentorer',
          completed: false
        },
        {
          id: `tpl-chk-${prefix}-utv-3`,
          text: 'Skicka ut förberedelsefrågor till elever och vårdnadshavare',
          assignee: 'Mentorer',
          completed: false
        }
      ],
      subActivities: [],
      attachments: [],
      createdAt: nowIso
    }
  ];
}

function createInitialTemplatesForSeedSchools() {
  return [
    ...createDefaultTemplatesForSchool('school-karlborg'),
    ...createDefaultTemplatesForSchool('school-gustav-brasa')
  ];
}

function getActivityLabelById(labelId) {
  return (
    ACTIVITY_LABELS.find((l) => l.id === labelId) ||
    ACTIVITY_LABELS[ACTIVITY_LABELS.length - 1]
  );
}

/**
 * Returnerar aktivitetens etikett om den är giltig, eller härleder en passande
 * standardetikett för befintliga aktiviteter i localStorage som saknar etikett.
 */
function inferActivityLabelId(act) {
  if (act && act.labelId && VALID_LABEL_IDS.has(act.labelId)) {
    return act.labelId;
  }
  const title = String(act?.title || '');
  if (/friidrott|idrott|friluftsdag|hälsa/i.test(title)) {
    return 'idrott_halsa';
  }
  if (/lov|studiedag|höstlov|sportlov|påsklov/i.test(title)) {
    return 'lov_studiedag';
  }
  if (/möte|utvecklingssamtal|enkät|trygghetsvandring/i.test(title)) {
    return 'mote_utveckling';
  }
  if (act?.isMultiActivity || /tema|fn-dagen|läsfestival/i.test(title)) {
    return 'temaarbete';
  }
  if (/lucia|avslutning|vårfest|sommarfest|skördefest|julpyssel|värdegrundsdag|ljusmanifestation/i.test(title)) {
    return 'tradition';
  }
  return 'ovrigt';
}

/**
 * Returnerar de två grundläggande systemraderna som varje ny läsårsplanering startar med:
 * 1. "Planera" (Överst i tidslinjen: kompakt automatisk planeringsindikator)
 * 2. "Att genomföra" (Genomföranderad)
 */
function createDefaultSystemRows() {
  return [
    {
      id: 'borja_planera',
      name: 'Planera',
      subtitle: 'När planeringen ska påbörjas',
      type: 'planning_auto',
      isSystem: true
    },
    {
      id: 'genomforande',
      name: 'Att genomföra',
      subtitle: 'Planerade aktiviteter & teman',
      type: 'execution',
      isSystem: true
    }
  ];
}

/**
 * Säkerställer att raden "Planera" (borja_planera) alltid ligger allra överst (rad 1),
 * följt av "Att genomföra" (genomforande) och därefter eventuella egna kategorirader.
 */
function sortPlanRowsWithPlanningFirst(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return createDefaultSystemRows();
  }
  const cloned = rows.map((r) => ({ ...r }));
  const planningRow =
    cloned.find((r) => r.id === 'borja_planera') || {
      id: 'borja_planera',
      name: 'Planera',
      subtitle: 'När planeringen ska påbörjas',
      type: 'planning_auto',
      isSystem: true
    };
  const execRow =
    cloned.find((r) => r.id === 'genomforande') || {
      id: 'genomforande',
      name: 'Att genomföra',
      subtitle: 'Planerade aktiviteter & teman',
      type: 'execution',
      isSystem: true
    };
  const customRows = cloned.filter(
    (r) => r.id !== 'borja_planera' && r.id !== 'genomforande'
  );
  return [planningRow, execRow, ...customRows];
}

/**
 * Skapar en giltig 1-sidig PDF-fil (data:application/pdf;base64,...) för förifyllda exempelbilagor
 * så att både förhandsgranskning av PDF och nedladdning kan testas direkt.
 */
function createSeedPdfDataUrl(heading, lines = []) {
  const toPdfAscii = (str) =>
    String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/[\u0080-\uFFFF]/g, (ch) => {
        const code = ch.charCodeAt(0);
        if (code <= 255) {
          return '\\' + code.toString(8).padStart(3, '0');
        }
        return '?';
      });

  const textOps = [
    'BT',
    '/F1 18 Tf',
    '54 750 Td',
    `(${toPdfAscii(heading)}) Tj`,
    '/F1 12 Tf',
    '0 -28 Td'
  ];

  lines.forEach((line, idx) => {
    if (idx > 0) textOps.push('0 -20 Td');
    textOps.push(`(${toPdfAscii(line)}) Tj`);
  });
  textOps.push('ET');

  const streamContent = textOps.join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj) => {
    offsets.push(pdf.length);
    pdf += obj;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return {
    dataUrl: 'data:application/pdf;base64,' + window.btoa(pdf),
    size: pdf.length
  };
}

/**
 * Skapar en visuell SVG-bild (data:image/svg+xml;base64,...) för förifyllda exempelbilagor.
 */
function createSeedSvgAttachment(id, name, title, subtitle, stations = []) {
  const stationBoxes = stations
    .map((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 40 + col * 270;
      const y = 125 + row * 82;
      const accent = idx % 2 === 0 ? '#1B17FF' : '#FF751F';
      const bg = idx % 2 === 0 ? '#F2F2FF' : '#FFF6F0';
      return `
        <rect x="${x}" y="${y}" width="245" height="64" rx="12" fill="${bg}" stroke="${accent}" stroke-width="2"/>
        <circle cx="${x + 26}" cy="${y + 32}" r="14" fill="${accent}"/>
        <text x="${x + 26}" y="${y + 37}" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="bold">${idx + 1}</text>
        <text x="${x + 52}" y="${y + 28}" fill="#0F172A" font-family="sans-serif" font-size="14" font-weight="bold">${st.title}</text>
        <text x="${x + 52}" y="${y + 47}" fill="#475569" font-family="sans-serif" font-size="12">${st.detail}</text>
      `;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 390" width="600" height="390">
    <rect width="600" height="390" rx="18" fill="#FFFFFF" stroke="#E2E6F2" stroke-width="3"/>
    <rect x="20" y="20" width="560" height="82" rx="14" fill="#F2F2FF" stroke="#1B17FF" stroke-width="2"/>
    <text x="44" y="54" fill="#1B17FF" font-family="sans-serif" font-size="20" font-weight="bold">${title}</text>
    <text x="44" y="80" fill="#334155" font-family="sans-serif" font-size="13">${subtitle}</text>
    ${stationBoxes}
  </svg>`;

  const encoded = window.btoa(unescape(encodeURIComponent(svg)));
  return {
    id,
    name,
    mimeType: 'image/svg+xml',
    size: svg.length,
    createdAt: '2026-08-22T09:30:00.000Z',
    dataUrl: `data:image/svg+xml;base64,${encoded}`
  };
}

function createSeedSportsAttachments(prefix) {
  const pdfObj = createSeedPdfDataUrl('Informationsbrev & Schema: Friidrottsdag', [
    'Skola: Gemensam friidrottsdag pa kommunens idrottsplats',
    'Samling: Kl. 08.30 pa skolgarden med respektive mentor',
    'Stationer: 1. Langdhopp  2. Kula  3. 60m Sprint  4. Vortexkast  5. Stafett',
    'Lunch: Skolkoket levererar matsack och frukt till alla klasser kl. 11.30',
    'Utrustning: Idrottsklader efter vader, gymnastikskor och vattenflaska',
    'Avslutning: Dagen avslutas gemensamt ca kl. 13.45'
  ]);

  return [
    {
      id: `${prefix}-att-sports-pdf`,
      name: 'Informationsbrev_och_Schema_Friidrottsdag.pdf',
      mimeType: 'application/pdf',
      size: pdfObj.size,
      createdAt: '2026-08-20T10:15:00.000Z',
      dataUrl: pdfObj.dataUrl
    },
    createSeedSvgAttachment(
      `${prefix}-att-sports-map`,
      'Stationskarta_Idrottsplatsen.svg',
      'Stationskarta – Friidrottsdag',
      'Översikt över dagens 4 huvudstationer och samlingsplats på idrottsplatsen',
      [
        { title: 'Station 1: Längdhopp', detail: 'Groparna vid norra läktaren' },
        { title: 'Station 2: Kula & Kast', detail: 'Kastplanen vid materialboden' },
        { title: 'Station 3: 60 m Sprint', detail: 'Huvudbanan (Bana 1–6)' },
        { title: 'Station 4: Stafett & Lunch', detail: 'Inre gräsplanen & målområdet' }
      ]
    )
  ];
}

function createSeedWaterSubAttachments(prefix) {
  return [
    createSeedSvgAttachment(
      `${prefix}-att-water-guide`,
      'Experimentguide_Vattenrening.svg',
      'Laborationsguide – Tema Vatten',
      'Steg-för-steg för praktiska experimentstationer under uppstartsveckan',
      [
        { title: 'Steg 1: Grovfilter', detail: 'Grus & småsten fångar större partiklar' },
        { title: 'Steg 2: Sandfilter', detail: 'Fin sand filtrerar bort grumlighet' },
        { title: 'Steg 3: Aktivt kol', detail: 'Renar lukt och färgämnen i vattnet' },
        { title: 'Steg 4: Reflektion', detail: 'Jämför före och efter i protokollet' }
      ]
    )
  ];
}

function createSeedPlanAttachments(prefix) {
  const pdfObj = createSeedPdfDataUrl('Lasarstider och Lovdagar 2026/2027', [
    'Hostterminen 2026: Tisdag 18 augusti - Fredag 18 december',
    'Studiedagar HT: 28 september samt 2 november',
    'Hostlov (Laslov): Vecka 44 (26 oktober - 30 oktober)',
    'Varterminen 2027: Fredag 8 januari - Fredag 11 juni',
    'Sportlov: Vecka 8 / 9 enligt kommunens beslut',
    'Pasklov: Vecka 13 (29 mars - 2 april)'
  ]);

  return [
    {
      id: `${prefix}-att-year-pdf`,
      name: 'Lasarstider_och_Lovdagar_2026_2027.pdf',
      mimeType: 'application/pdf',
      size: pdfObj.size,
      createdAt: '2026-08-12T11:00:00.000Z',
      dataUrl: pdfObj.dataUrl
    }
  ];
}

/**
 * Skapar förifyllda exempelaktiviteter för en skola så att både Översiktsvy och Listvy
 * fungerar direkt med realistiska skolaktiviteter, teman, exakta datum, checklistor och bilagor.
 */
function createSeedActivitiesForSchool(prefix, schoolVariant = 'karlborg') {
  if (schoolVariant === 'gustav') {
    return [
      {
        id: `${prefix}-act-ht-1`,
        term: 'ht',
        labelId: 'idrott_halsa',
        status: 'completed',
        lessonsLearned:
          'Uppdelningen mellan F–5 på förmiddagen och åk 6–9 på eftermiddagen gav lugnare stationer. Nästa år bör vi lägga till en extra vattenstation vid längdhoppet.',
        title: 'Friidrottsdag F–9',
        rowId: 'genomforande',
        isMultiActivity: false,
        executionWeek: 37,
        endWeek: 37,
        exactDate: '2026-09-10',
        planningWeek: 34,
        responsible: 'Idrottslärarna & Elevhälsan',
        description:
          'Gemensam friidrotts- och hälsodag på stadion för hela Gustav Brasas skola. Förmiddag för F–5 och eftermiddag för åk 6–9.',
        checklist: [
          {
            id: `${prefix}-chk-1`,
            text: 'Boka idrottsplatsen och sekretariatet via kommunen',
            assignee: 'Henrik Åström (Idrott)',
            completed: true
          },
          {
            id: `${prefix}-chk-2`,
            text: 'Samordna matsäck och fruktleverans med skolköket',
            assignee: 'Köksansvarig',
            completed: true
          },
          {
            id: `${prefix}-chk-3`,
            text: 'Skicka ut funktionärslista till alla arbetslag',
            assignee: 'Henrik Åström (Idrott)',
            completed: false
          }
        ],
        attachments: createSeedSportsAttachments(prefix),
        subActivities: []
      },
      {
        id: `${prefix}-act-ht-2`,
        term: 'ht',
        labelId: 'temaarbete',
        title: 'FN-dagen temaarbete: Vatten & Framtiden',
        rowId: 'genomforande',
        isMultiActivity: true,
        executionWeek: 42,
        endWeek: 44,
        exactDate: '',
        planningWeek: 38,
        responsible: 'SO/NO-arbetslaget',
        description:
          'Ämnesövergripande temaarbete kring FN-dagen, globala målen och rent vatten. Sträcker sig över vecka 42–44 med flera delaktiviteter.',
        checklist: [],
        attachments: [],
        subActivities: [
          {
            id: `${prefix}-sub-201`,
            title: 'Kickoff & Vattenlaborationer',
            week: 42,
            exactDate: '2026-10-13',
            responsible: 'NO-lärarna',
            description:
              'Uppstart i aulan följt av praktiska laborationer om vattenrening och kretslopp.',
            checklist: [
              {
                id: `${prefix}-chk-201a`,
                text: 'Plocka fram laborationsmaterial och skyddsförkläden',
                assignee: 'Sara Lindqvist (NO)',
                completed: true
              }
            ],
            attachments: createSeedWaterSubAttachments(prefix)
          },
          {
            id: `${prefix}-sub-202`,
            title: 'FN-rollspel & Föreläsning',
            week: 43,
            exactDate: '2026-10-23',
            responsible: 'SO-lärarna & Elevrådet',
            description:
              'Högtidlighållande av FN-dagen med elevledda presentationer och rollspel om de globala målen.',
            checklist: [
              {
                id: `${prefix}-chk-202a`,
                text: 'Förbered talarlista och ljud i aulan',
                assignee: 'Marcus Berg (SO)',
                completed: false
              }
            ]
          },
          {
            id: `${prefix}-sub-203`,
            title: 'Utställning för vårdnadshavare',
            week: 44,
            exactDate: '2026-10-29',
            responsible: 'Alla mentorer',
            description:
              'Öppet hus på torsdag eftermiddag där eleverna visar upp sina projektarbeten.',
            checklist: [
              {
                id: `${prefix}-chk-203a`,
                text: 'Skicka ut inbjudan i veckobrevet',
                assignee: 'Mentorer F–9',
                completed: false
              }
            ]
          }
        ]
      },
      {
        id: `${prefix}-act-ht-3`,
        term: 'ht',
        labelId: 'tradition',
        status: 'in_progress',
        lessonsLearned: '',
        title: 'Luciafirande & Vinterkonsert',
        rowId: 'genomforande',
        isMultiActivity: false,
        executionWeek: 50,
        endWeek: 50,
        exactDate: '2026-12-11',
        planningWeek: 45,
        responsible: 'Estetiska arbetslaget & Åk 9',
        description:
          'Traditionellt luciatåg och vinterkonsert i idrottshallen med två morgonföreställningar för skolan och en kvällsföreställning.',
        checklist: [
          {
            id: `${prefix}-chk-301`,
            text: 'Planera körövningar med musiklärare och klasser',
            assignee: 'Camilla Roos (Musik)',
            completed: true
          },
          {
            id: `${prefix}-chk-302`,
            text: 'Kontrollera ljudanläggning, scenljus och batteriljus',
            assignee: 'Vaktmästare',
            completed: false
          }
        ],
        subActivities: []
      },
      {
        id: `${prefix}-act-vt-1`,
        term: 'vt',
        labelId: 'idrott_halsa',
        title: 'Vinterfriluftsdag',
        rowId: 'genomforande',
        isMultiActivity: false,
        executionWeek: 8,
        endWeek: 8,
        exactDate: '2027-02-24',
        planningWeek: 4,
        responsible: 'Idrottslärarna',
        description:
          'Gemensam vinteraktivitetsdag med skridskor, längdskidor och utomhusmatlagning.',
        checklist: [
          {
            id: `${prefix}-chk-401`,
            text: 'Boka bussar och ishall',
            assignee: 'Henrik Åström (Idrott)',
            completed: false
          }
        ],
        subActivities: []
      },
      {
        id: `${prefix}-act-vt-2`,
        term: 'vt',
        labelId: 'tradition',
        title: 'Skolavslutning & Sommarfest',
        rowId: 'genomforande',
        isMultiActivity: false,
        executionWeek: 23,
        endWeek: 23,
        exactDate: '2027-06-11',
        planningWeek: 18,
        responsible: 'Skolledning & Kulturgruppen',
        description: 'Gemensam skolavslutning med sång, musik och betygsutdelning.',
        checklist: [
          {
            id: `${prefix}-chk-501`,
            text: 'Fastställ program för skolavslutningen',
            assignee: 'Rektor',
            completed: false
          }
        ],
        subActivities: []
      }
    ];
  }

  // Standard (Karlborg skola)
  return [
    {
      id: `${prefix}-act-ht-1`,
      term: 'ht',
      labelId: 'idrott_halsa',
      status: 'completed',
      lessonsLearned:
        'Stafetten på slutet var mycket uppskattad! Till nästa år: beställ 20 extra vattenflaskor från köket och låt F–1 starta 15 minuter senare vid längdhoppet så kön blir kortare.',
      title: 'Friidrottsdag',
      rowId: 'genomforande',
      isMultiActivity: false,
      executionWeek: 38,
      endWeek: 38,
      exactDate: '2026-09-16',
      planningWeek: 34,
      responsible: 'Idrottslärarna & Fritids',
      description:
        'Gemensam friidrottsdag på kommunens idrottsplats för F–6. Eleverna roterar stationsvis mellan längdhopp, kula, 60 meter, vortexkast och stafett. Skolköket levererar matsäck till samtliga klasser.',
      checklist: [
        {
          id: `${prefix}-chk-101`,
          text: 'Boka kommunens idrottsplats och materialbod',
          assignee: 'Johan Lind (Idrott)',
          completed: true
        },
        {
          id: `${prefix}-chk-102`,
          text: 'Beställ utflyktslunch och specialkost från skolköket',
          assignee: 'Maria Sjöberg (Kök & Fritids)',
          completed: true
        },
        {
          id: `${prefix}-chk-103`,
          text: 'Skicka ut schema, stationskartor och gruppindelning till alla mentorer',
          assignee: 'Johan Lind (Idrott)',
          completed: false
        },
        {
          id: `${prefix}-chk-104`,
          text: 'Publicera informationsbrev till vårdnadshavare i lärplattformen',
          assignee: 'Klasslärare F–6',
          completed: false
        }
      ],
      attachments: createSeedSportsAttachments(prefix),
      subActivities: []
    },
    {
      id: `${prefix}-act-ht-1b`,
      term: 'ht',
      labelId: 'lov_studiedag',
      status: 'completed',
      lessonsLearned: '',
      title: 'Studiedag för personalen',
      rowId: 'genomforande',
      isMultiActivity: false,
      executionWeek: 39,
      endWeek: 39,
      exactDate: '2026-09-23',
      planningWeek: 35,
      responsible: 'Skolledningen',
      description:
        'Gemensam studiedag för hela skolans personal med fokus på kollegialt lärande och terminens planering. Eleverna är lediga från ordinarie undervisning.',
      checklist: [
        {
          id: `${prefix}-chk-105`,
          text: 'Boka konferenslokal och beställ lunch till personalen',
          assignee: 'Skoladministrationen',
          completed: true
        }
      ],
      subActivities: []
    },
    {
      id: `${prefix}-act-ht-1c`,
      term: 'ht',
      labelId: 'mote_utveckling',
      status: 'completed',
      lessonsLearned: '',
      title: 'Utvecklingssamtal F–6',
      rowId: 'genomforande',
      isMultiActivity: false,
      executionWeek: 40,
      endWeek: 40,
      exactDate: '',
      planningWeek: 37,
      responsible: 'Samtliga mentorer',
      description:
        'Höstterminens utvecklingssamtal med elever och vårdnadshavare. Tider bokas via skolans lärplattform.',
      checklist: [
        {
          id: `${prefix}-chk-106`,
          text: 'Öppna bokningsbara samtalstider för vårdnadshavare',
          assignee: 'Mentorer F–6',
          completed: false
        }
      ],
      subActivities: []
    },
    {
      id: `${prefix}-act-ht-2`,
      term: 'ht',
      labelId: 'temaarbete',
      status: 'completed',
      lessonsLearned:
        'Studiebesöket på reningsverket fungerade utmärkt i mindre grupper. Nästa år bör vi boka bussarna redan i v. 37 så alla klasser får förmiddagstider.',
      title: 'FN-dagen temaarbete (Tema: Vatten)',
      rowId: 'genomforande',
      isMultiActivity: true,
      executionWeek: 42,
      endWeek: 44,
      exactDate: '',
      planningWeek: 38,
      responsible: 'SO/NO-gruppen & Elevrådet',
      description:
        'Övergripande temaarbete om rent vatten, kretslopp och hållbar utveckling i samband med FN-dagen. Sträcker sig över tre veckor med gemensam uppstart, studiebesök och avslutande utställning.',
      checklist: [],
      attachments: [],
      subActivities: [
        {
          id: `${prefix}-sub-ht-201`,
          title: 'Uppstart & Vattenexperiment',
          week: 42,
          exactDate: '2026-10-13',
          responsible: 'NO-lärarna F–6',
          description:
            'Gemensam temainledning i aulan följt av praktiska experimentstationer på skolgården och i NO-salen kring vattnets kretslopp, rening och ytspänning.',
          checklist: [
            {
              id: `${prefix}-chk-201a`,
              text: 'Förbered experimentlådor och filtermaterial till alla årskurser',
              assignee: 'Anders Käll (NO)',
              completed: true
            },
            {
              id: `${prefix}-chk-201b`,
              text: 'Boka aulan för gemensam introduktionsfilm på tisdag morgon',
              assignee: 'Karin Holm (SO)',
              completed: true
            }
          ],
          attachments: createSeedWaterSubAttachments(prefix)
        },
        {
          id: `${prefix}-sub-ht-202`,
          title: 'FN-samling & Besök vid Reningsverket',
          week: 43,
          exactDate: '2026-10-22',
          responsible: 'SO-gruppen & Åk 4–6',
          description:
            'Studiebesök vid kommunens vatten- och reningsverk för mellanstadiet samt FN-dagssamling kring Barnkonventionen och tillgång till rent vatten i världen.',
          checklist: [
            {
              id: `${prefix}-chk-202a`,
              text: 'Bekräfta besökstider och busskort till reningsverket',
              assignee: 'Karin Holm (SO)',
              completed: true
            },
            {
              id: `${prefix}-chk-202b`,
              text: 'Samla in frågor från elevrådet till guiden på reningsverket',
              assignee: 'Erik Svensson (Elevråd)',
              completed: false
            }
          ]
        },
        {
          id: `${prefix}-sub-ht-203`,
          title: 'Vattenutställning & Redovisning',
          week: 44,
          exactDate: '2026-10-30',
          responsible: 'Bild/Slöjd & Klasslärare',
          description:
            'Gemensam utställning i matsalen där klasserna visar sina modeller, affischer och texter om temat Vatten. Öppet hus för vårdnadshavare kl. 15.00–17.00.',
          checklist: [
            {
              id: `${prefix}-chk-203a`,
              text: 'Ställ upp skärmväggar och utställningsbord i matsalen',
              assignee: 'Anna Berg (Bild) & Vaktmästare',
              completed: false
            },
            {
              id: `${prefix}-chk-203b`,
              text: 'Skicka ut inbjudan till vårdnadshavare inför fredagens öppet hus',
              assignee: 'Mentorer F–6',
              completed: false
            }
          ]
        }
      ]
    },
    {
      id: `${prefix}-act-ht-3`,
      term: 'ht',
      labelId: 'tradition',
      status: 'in_progress',
      lessonsLearned: '',
      title: 'Luciafirande',
      rowId: 'genomforande',
      isMultiActivity: false,
      executionWeek: 50,
      endWeek: 50,
      exactDate: '2026-12-11',
      planningWeek: 45,
      responsible: 'Musik- & Åk 6-arbetslaget',
      description:
        'Traditionellt luciafirande i idrottshallen fredag 11/12 med två föreställningar: kl. 08.30 för skolans elever och kl. 17.30 för vårdnadshavare med efterföljande glögg- och pepparkaksmingel.',
      checklist: [
        {
          id: `${prefix}-chk-301`,
          text: 'Välj sånger, stämmor och texter samt boka in övningstider med Åk 6',
          assignee: 'Sofia Ek (Musiklärare)',
          completed: true
        },
        {
          id: `${prefix}-chk-302`,
          text: 'Inventera luciakronor, batteriljus och linnen i förrådet',
          assignee: 'Peter Nyström (Mentor Åk 6)',
          completed: false
        },
        {
          id: `${prefix}-chk-303`,
          text: 'Skicka ut inbjudan till vårdnadshavare samt boka stolar hos vaktmästeriet',
          assignee: 'Skoladministrationen',
          completed: false
        }
      ],
      subActivities: []
    },
    {
      id: `${prefix}-act-ht-4`,
      term: 'ht',
      labelId: 'tradition',
      status: 'planned',
      lessonsLearned: '',
      title: 'Julavslutning i aulan',
      rowId: 'genomforande',
      isMultiActivity: false,
      executionWeek: 51,
      endWeek: 51,
      exactDate: '2026-12-18',
      planningWeek: 48,
      responsible: 'Skolledning & Musiklärare',
      description:
        'Höstterminens avslutning fredag 18/12 med gemensam sångstund i aulan och fika i klassrummen.',
      checklist: [
        {
          id: `${prefix}-chk-401`,
          text: 'Fastställ körschema och gemensamma julsånger',
          assignee: 'Sofia Ek (Musiklärare)',
          completed: false
        },
        {
          id: `${prefix}-chk-402`,
          text: 'Beställ lussekatter och saft från skolköket',
          assignee: 'Skoladministrationen',
          completed: false
        }
      ],
      subActivities: []
    },
    {
      id: `${prefix}-act-vt-1`,
      term: 'vt',
      labelId: 'idrott_halsa',
      title: 'Friluftsdag Vinter',
      rowId: 'genomforande',
      isMultiActivity: false,
      executionWeek: 7,
      endWeek: 7,
      exactDate: '2027-02-17',
      planningWeek: 3,
      responsible: 'Idrottslärarna & Åk 4–6',
      description:
        'Vinterfriluftsdag med val mellan skridskoåkning i ishallen, längdskidor och vintervandring med korvgrillning.',
      checklist: [
        {
          id: `${prefix}-chk-501`,
          text: 'Boka istid i kommunens ishall samt låneutrustning hos Fritidsbanken',
          assignee: 'Johan Lind (Idrott)',
          completed: true
        },
        {
          id: `${prefix}-chk-502`,
          text: 'Beställ grillkorv, bröd och varm dryck från skolköket',
          assignee: 'Maria Sjöberg (Kök & Fritids)',
          completed: false
        }
      ],
      subActivities: []
    },
    {
      id: `${prefix}-act-vt-2`,
      term: 'vt',
      labelId: 'temaarbete',
      title: 'Tema: Läsfestival & Världsbokdagen',
      rowId: 'genomforande',
      isMultiActivity: true,
      executionWeek: 16,
      endWeek: 17,
      exactDate: '',
      planningWeek: 12,
      responsible: 'Skolbibliotekarie & Svensklärare',
      description:
        'Tvåveckorstema kring läslust, berättande och böcker med författarbesök, bokbytarbord och gemensam avslutning på Världsbokdagen.',
      checklist: [],
      subActivities: [
        {
          id: `${prefix}-sub-vt-301`,
          title: 'Författarbesök & Skrivarverkstad',
          week: 16,
          exactDate: '2027-04-20',
          responsible: 'Lina Fors (Skolbibliotekarie)',
          description: 'Barnboksförfattare besöker klasserna och håller i kreativ skrivarverkstad.',
          checklist: [
            {
              id: `${prefix}-chk-701`,
              text: 'Boka författare via Skapande skola',
              assignee: 'Lina Fors',
              completed: true
            }
          ]
        },
        {
          id: `${prefix}-sub-vt-302`,
          title: 'Stora Bokbytardagen & Läsfest',
          week: 17,
          exactDate: '2027-04-23',
          responsible: 'Svensklärargruppen',
          description: 'Bokbytarbord i biblioteket och gemensam högläsning på hela skolan.',
          checklist: [
            {
              id: `${prefix}-chk-703`,
              text: 'Förbered bokbytarbord och samla in böcker under veckan före',
              assignee: 'Svensklärargruppen',
              completed: false
            }
          ]
        }
      ]
    },
    {
      id: `${prefix}-act-vt-3`,
      term: 'vt',
      labelId: 'tradition',
      title: 'Vårfest & Skolavslutning',
      rowId: 'genomforande',
      isMultiActivity: false,
      executionWeek: 24,
      endWeek: 24,
      exactDate: '2027-06-11',
      planningWeek: 19,
      responsible: 'Trivselgruppen & Skolledning',
      description:
        'Gemensam skolavslutning på skolgården fredag 11/6 med sång, musik, rektorstal och fika i klassrummen.',
      checklist: [
        {
          id: `${prefix}-chk-801`,
          text: 'Fastställ program och sångrepertoar för avslutningen',
          assignee: 'Sofia Ek (Musiklärare)',
          completed: false
        }
      ],
      subActivities: []
    }
  ];
}

/**
 * Skapar initial exempeldatabas med de två förifyllda skolorna:
 * 1. "Karlborg skola"
 * 2. "Gustav Brasas skola"
 */
function getInitialSeedDatabase() {
  return {
    version: 5,
    schoolCalendars: createInitialSchoolCalendars(),
    templates: createInitialTemplatesForSeedSchools(),
    schools: [
      {
        id: 'school-karlborg',
        name: 'Karlborg skola',
        description:
          'F–6-skola med fokus på gemenskap, tydliga traditioner och gemensamma temaarbeten under läsåret.',
        readPassword: 'karlborg',
        editPin: '1234',
        createdAt: '2026-08-01T08:00:00.000Z'
      },
      {
        id: 'school-gustav-brasa',
        name: 'Gustav Brasas skola',
        description:
          'Grundskola F–9 med gemensamt årshjul för temaarbeten, idrottsdagar, kulturdagar och ämnesövergripande projekt.',
        readPassword: 'gustav',
        editPin: '5678',
        createdAt: '2026-08-02T09:00:00.000Z'
      }
    ],
    plans: [
      // === Planeringar för Karlborg skola ===
      {
        id: 'plan-karlborg-main-2627',
        schoolId: 'school-karlborg',
        name: 'Gemensamt Årshjul F–6',
        academicYear: '2026/2027',
        description:
          'Huvudplanering för Karlborg skolas gemensamma traditioner, idrottsdagar och temaarbeten under läsåret 2026/2027.',
        createdAt: '2026-08-12T09:30:00.000Z',
        selectedTerm: 'ht',
        selectedYear: 2026,
        rows: createDefaultSystemRows(),
        attachments: createSeedPlanAttachments('kb-plan'),
        activities: createSeedActivitiesForSchool('kb-main', 'karlborg')
      },
      {
        id: 'plan-karlborg-fritids-2627',
        schoolId: 'school-karlborg',
        name: 'Fritidshemmets Terminsöversikt',
        academicYear: '2026/2027',
        description:
          'Planering för fritidshemmets lovaktiviteter, utflykter och gemensamma temaveckor.',
        createdAt: '2026-08-18T13:15:00.000Z',
        selectedTerm: 'ht',
        selectedYear: 2026,
        rows: createDefaultSystemRows(),
        activities: [
          {
            id: 'kb-fri-1',
            term: 'ht',
            labelId: 'tradition',
            status: 'completed',
            lessonsLearned: 'Äppelmustningen blev en succé! Förbered två pressstationer nästa höst så väntetiden blir kortare.',
            title: 'Fritidshemmets Dag & Skördefest',
            rowId: 'genomforande',
            isMultiActivity: false,
            executionWeek: 39,
            endWeek: 39,
            exactDate: '2026-09-24',
            planningWeek: 35,
            responsible: 'Fritidsarbetslaget',
            description: 'Gemensam skördefest och aktivitetsstationer på skolgården under eftermiddagen.',
            checklist: [
              {
                id: 'kb-fri-chk-1',
                text: 'Köp in frukt och grönsaker till provsmakning',
                assignee: 'Maria Sjöberg',
                completed: true
              }
            ],
            subActivities: []
          },
          {
            id: 'kb-fri-2',
            term: 'ht',
            labelId: 'lov_studiedag',
            status: 'completed',
            lessonsLearned: '',
            title: 'Höstlovsprogram (Läslov)',
            rowId: 'genomforande',
            isMultiActivity: false,
            executionWeek: 44,
            endWeek: 44,
            exactDate: '',
            planningWeek: 40,
            responsible: 'Fritidshemmet Blåbär & Lingon',
            description: 'Heldagsaktiviteter, skogsutflykt och höstpyssel under vecka 44.',
            checklist: [
              {
                id: 'kb-fri-chk-2',
                text: 'Samla in närvarotider för höstlovet från vårdnadshavare',
                assignee: 'Samtliga avdelningar',
                completed: false
              }
            ],
            subActivities: []
          },
          {
            id: 'kb-fri-3',
            term: 'ht',
            labelId: 'tradition',
            status: 'planned',
            lessonsLearned: '',
            title: 'Julpyssel & Pepparkaksbak',
            rowId: 'genomforande',
            isMultiActivity: false,
            executionWeek: 49,
            endWeek: 49,
            exactDate: '2026-12-03',
            planningWeek: 46,
            responsible: 'Fritidsarbetslaget',
            description: 'Traditionellt julpyssel på alla fritidsavdelningar.',
            checklist: [
              {
                id: 'kb-fri-chk-3a',
                text: 'Köp in pepparkaksdeg, kristyr och pysselmaterial',
                assignee: 'Fritidsarbetslaget',
                completed: false
              },
              {
                id: 'kb-fri-chk-3b',
                text: 'Boka hemkunskapssalen för bakpass',
                assignee: 'Maria Sjöberg',
                completed: false
              }
            ],
            subActivities: []
          }
        ]
      },

      // === Planeringar för Gustav Brasas skola ===
      {
        id: 'plan-gustav-main-2627',
        schoolId: 'school-gustav-brasa',
        name: 'Hela Skolans Årshjul F–9',
        academicYear: '2026/2027',
        description:
          'Gemensam läsårsplanering för Gustav Brasas skola med fokus på traditioner, temaveckor och gemensamma friluftsdagar.',
        createdAt: '2026-08-14T10:00:00.000Z',
        selectedTerm: 'ht',
        selectedYear: 2026,
        rows: createDefaultSystemRows(),
        attachments: createSeedPlanAttachments('gb-plan'),
        activities: createSeedActivitiesForSchool('gb-main', 'gustav')
      },
      {
        id: 'plan-gustav-trygghet-2627',
        schoolId: 'school-gustav-brasa',
        name: 'Elevhälsa & Värdegrundsarbete',
        academicYear: '2026/2027',
        description:
          'Årshjul för trygghetsvandringar, trivselenkäter, klassrådsveckor och värdegrundsdagar.',
        createdAt: '2026-08-20T14:20:00.000Z',
        selectedTerm: 'ht',
        selectedYear: 2026,
        rows: createDefaultSystemRows(),
        activities: [
          {
            id: 'gb-trygg-1',
            term: 'ht',
            labelId: 'tradition',
            title: 'Gemensam Värdegrundsdag',
            rowId: 'genomforande',
            isMultiActivity: false,
            executionWeek: 35,
            endWeek: 35,
            exactDate: '2026-08-27',
            planningWeek: 33,
            responsible: 'Trygghetsteamet',
            description: 'Samarbetsövningar och fadderaktiviteter över årskursgränserna.',
            checklist: [
              {
                id: 'gb-trygg-chk-1',
                text: 'Dela ut faddergruppslistor till alla mentorer',
                assignee: 'Kurator',
                completed: true
              }
            ],
            subActivities: []
          },
          {
            id: 'gb-trygg-2',
            term: 'ht',
            labelId: 'mote_utveckling',
            title: 'Trygghetsvandring & Trivselenkät',
            rowId: 'genomforande',
            isMultiActivity: false,
            executionWeek: 41,
            endWeek: 41,
            exactDate: '',
            planningWeek: 38,
            responsible: 'Elevhälsoteamet & Elevrådet',
            description: 'Genomförande av höstens trivselenkät och trygghetsvandring på skolan.',
            checklist: [],
            subActivities: []
          },
          {
            id: 'gb-trygg-3',
            term: 'ht',
            labelId: 'tradition',
            title: 'Ljusmanifestation & Gemenskapsvecka',
            rowId: 'genomforande',
            isMultiActivity: false,
            executionWeek: 47,
            endWeek: 47,
            exactDate: '2026-11-20',
            planningWeek: 44,
            responsible: 'Trygghetsteamet',
            description: 'Uppmärksammande av Barnkonventionens dag med gemensamma aktiviteter.',
            checklist: [],
            subActivities: []
          }
        ]
      }
    ]
  };
}

/**
 * Normaliserar ett bilageobjekt (attachment) på en aktivitet eller delaktivitet.
 */
function normalizeAttachmentObject(att, fallbackIdx = 0) {
  return {
    id:
      att.id ||
      `att-${Date.now()}-${fallbackIdx}-${Math.floor(Math.random() * 10000)}`,
    name: String(att.name || 'Bifogad_fil').trim(),
    mimeType: String(att.mimeType || 'application/octet-stream').trim(),
    size: Number(att.size) || 0,
    createdAt: att.createdAt || new Date().toISOString(),
    dataUrl: String(att.dataUrl || '')
  };
}

/**
 * Normaliserar ett aktivitetsobjekt så att alla fält alltid är väldefinierade.
 */
function normalizeActivityObject(activityData, fallbackTerm = 'ht') {
  const execWeek = Number(activityData.executionWeek) || 36;
  const isMulti = Boolean(activityData.isMultiActivity);
  let endWeek = isMulti && activityData.endWeek ? Number(activityData.endWeek) : execWeek;
  if (endWeek < execWeek) endWeek = execWeek;

  const subActivities = Array.isArray(activityData.subActivities)
    ? activityData.subActivities.map((sub, idx) => {
        let subWeek = Number(sub.week) || execWeek;
        if (subWeek < execWeek) subWeek = execWeek;
        if (subWeek > endWeek) subWeek = endWeek;
        return {
          id: sub.id || `sub-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
          title: String(sub.title || '').trim() || `Delaktivitet ${idx + 1}`,
          week: subWeek,
          exactDate: String(sub.exactDate || '').trim(),
          responsible: String(sub.responsible || '').trim(),
          description: String(sub.description || '').trim(),
          checklist: Array.isArray(sub.checklist)
            ? sub.checklist.map((item, cIdx) => ({
                id: item.id || `chk-sub-${Date.now()}-${cIdx}-${Math.floor(Math.random() * 10000)}`,
                text: String(item.text || '').trim(),
                assignee: String(item.assignee || '').trim(),
                completed: Boolean(item.completed)
              }))
            : [],
          attachments: Array.isArray(sub.attachments)
            ? sub.attachments.map((att, aIdx) => normalizeAttachmentObject(att, aIdx))
            : []
        };
      })
    : [];

  return {
    id: activityData.id || 'act-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    term:
      activityData.term === 'vt'
        ? 'vt'
        : activityData.term === 'ht'
        ? 'ht'
        : fallbackTerm === 'vt'
        ? 'vt'
        : 'ht',
    labelId: inferActivityLabelId(activityData),
    status: normalizeActivityStatus(activityData.status),
    lessonsLearned: String(activityData.lessonsLearned || '').trim(),
    title: String(activityData.title || '').trim() || 'Namnlös aktivitet',
    rowId: activityData.rowId || 'genomforande',
    isMultiActivity: isMulti,
    executionWeek: execWeek,
    endWeek: isMulti ? endWeek : execWeek,
    exactDate: isMulti ? '' : String(activityData.exactDate || '').trim(),
    planningWeek:
      activityData.planningWeek !== null &&
      activityData.planningWeek !== undefined &&
      activityData.planningWeek !== ''
        ? Number(activityData.planningWeek)
        : null,
    responsible: String(activityData.responsible || '').trim(),
    description: String(activityData.description || '').trim(),
    checklist: Array.isArray(activityData.checklist)
      ? activityData.checklist.map((item, cIdx) => ({
          id: item.id || `chk-${Date.now()}-${cIdx}-${Math.floor(Math.random() * 10000)}`,
          text: String(item.text || '').trim(),
          assignee: String(item.assignee || '').trim(),
          completed: Boolean(item.completed)
        }))
      : [],
    attachments: Array.isArray(activityData.attachments)
      ? activityData.attachments.map((att, aIdx) => normalizeAttachmentObject(att, aIdx))
      : [],
    subActivities: isMulti ? subActivities : []
  };
}

// ============================================================================
// 1. LÅGNIVÅ-LAGRINGSDRIVER (LocalStorageDriver)
// ============================================================================

class LocalStorageDriver {
  constructor(storageKey) {
    this.storageKey = storageKey;
  }

  readDatabase() {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) {
        const seed = getInitialSeedDatabase();
        seed.migratedAttachmentsV2 = true;
        seed.migratedFileLibraryV3 = true;
        seed.migratedLabelsV4 = true;
        seed.migratedBeaverStage1V5 = true;
        seed.migratedBeaverStage2V6 = true;
        this.writeDatabase(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.schools) || !Array.isArray(parsed.plans)) {
        const seed = getInitialSeedDatabase();
        seed.migratedAttachmentsV2 = true;
        seed.migratedFileLibraryV3 = true;
        seed.migratedLabelsV4 = true;
        seed.migratedBeaverStage1V5 = true;
        seed.migratedBeaverStage2V6 = true;
        this.writeDatabase(seed);
        return seed;
      }

      // Säkerställ att ev. tidigare sparade rader med "Att genomgöra" i localStorage uppdateras till "Att genomföra"
      // samt att raden "Planera" (borja_planera) alltid ligger överst (rad 1) i varje planering
      let didMigrate = false;
      parsed.plans.forEach((plan) => {
        if (Array.isArray(plan.rows)) {
          plan.rows.forEach((row) => {
            if (row.id === 'genomforande' && row.name === 'Att genomgöra') {
              row.name = 'Att genomföra';
              didMigrate = true;
            }
          });
          if (!plan.rows[0] || plan.rows[0].id !== 'borja_planera') {
            plan.rows = sortPlanRowsWithPlanningFirst(plan.rows);
            didMigrate = true;
          }
        }
      });

      // Migrera in förifyllda exempelbilagor på ursprungliga exempelaktiviteter om de skapades i Steg 1
      if (!parsed.migratedAttachmentsV2) {
        parsed.plans.forEach((plan) => {
          if (!Array.isArray(plan.activities)) return;
          plan.activities.forEach((act) => {
            if (
              (act.id === 'kb-main-act-ht-1' || act.id === 'gb-main-act-ht-1') &&
              (!Array.isArray(act.attachments) || act.attachments.length === 0)
            ) {
              const prefix = act.id.startsWith('gb') ? 'gb-main' : 'kb-main';
              act.attachments = createSeedSportsAttachments(prefix);
            }
            if (
              (act.id === 'kb-main-act-ht-2' || act.id === 'gb-main-act-ht-2') &&
              Array.isArray(act.subActivities) &&
              act.subActivities[0] &&
              (!Array.isArray(act.subActivities[0].attachments) ||
                act.subActivities[0].attachments.length === 0)
            ) {
              const prefix = act.id.startsWith('gb') ? 'gb-main' : 'kb-main';
              act.subActivities[0].attachments = createSeedWaterSubAttachments(prefix);
            }
          });
        });
        parsed.migratedAttachmentsV2 = true;
        didMigrate = true;
      }

      if (!parsed.migratedFileLibraryV3) {
        parsed.plans.forEach((plan) => {
          if (!Array.isArray(plan.attachments)) {
            if (plan.id === 'plan-karlborg-main-2627') {
              plan.attachments = createSeedPlanAttachments('kb-plan');
            } else if (plan.id === 'plan-gustav-main-2627') {
              plan.attachments = createSeedPlanAttachments('gb-plan');
            } else {
              plan.attachments = [];
            }
          }
        });
        parsed.migratedFileLibraryV3 = true;
        didMigrate = true;
      }

      if (!parsed.migratedLabelsV4) {
        parsed.plans.forEach((plan) => {
          if (!Array.isArray(plan.activities)) return;
          plan.activities.forEach((act) => {
            if (!act.labelId || !VALID_LABEL_IDS.has(act.labelId)) {
              act.labelId = inferActivityLabelId(act);
            }
          });
        });
        parsed.migratedLabelsV4 = true;
        didMigrate = true;
      }

      // Version Bäver – Etapp 1 migrering: Skolkalendrar (läsårstider & lov), status och lärdomar
      if (!parsed.migratedBeaverStage1V5) {
        if (!parsed.schoolCalendars || typeof parsed.schoolCalendars !== 'object') {
          parsed.schoolCalendars = createInitialSchoolCalendars();
        } else {
          const defaults = createInitialSchoolCalendars();
          Object.keys(defaults).forEach((key) => {
            if (!parsed.schoolCalendars[key]) {
              parsed.schoolCalendars[key] = defaults[key];
            }
          });
        }

        const seedLessonsById = {
          'kb-main-act-ht-1':
            'Stafetten på slutet var mycket uppskattad! Till nästa år: beställ 20 extra vattenflaskor från köket och låt F–1 starta 15 minuter senare vid längdhoppet så kön blir kortare.',
          'kb-main-act-ht-2':
            'Studiebesöket på reningsverket fungerade utmärkt i mindre grupper. Nästa år bör vi boka bussarna redan i v. 37 så alla klasser får förmiddagstider.',
          'kb-fri-1':
            'Äppelmustningen blev en succé! Förbered två pressstationer nästa höst så väntetiden blir kortare.',
          'gb-main-act-ht-1':
            'Uppdelningen mellan F–5 på förmiddagen och åk 6–9 på eftermiddagen gav lugnare stationer. Nästa år bör vi lägga till en extra vattenstation vid längdhoppet.'
        };
        const seedStatusById = {
          'kb-main-act-ht-1': 'completed',
          'kb-main-act-ht-1b': 'completed',
          'kb-main-act-ht-1c': 'completed',
          'kb-main-act-ht-2': 'completed',
          'kb-main-act-ht-3': 'in_progress',
          'kb-fri-1': 'completed',
          'kb-fri-2': 'completed',
          'gb-main-act-ht-1': 'completed',
          'gb-main-act-ht-3': 'in_progress'
        };

        parsed.plans.forEach((plan) => {
          if (!Array.isArray(plan.activities)) return;
          plan.activities.forEach((act) => {
            if (!act.status || !VALID_STATUS_IDS.has(act.status)) {
              act.status = seedStatusById[act.id] || 'planned';
            }
            if (act.lessonsLearned === undefined || act.lessonsLearned === null) {
              act.lessonsLearned = seedLessonsById[act.id] || '';
            }
          });
        });

        parsed.migratedBeaverStage1V5 = true;
        didMigrate = true;
      }

      // Version Bäver – Etapp 2 migrering: 3 förifyllda aktivitetsmallar per skola (B3)
      if (!parsed.migratedBeaverStage2V6) {
        if (!Array.isArray(parsed.templates)) {
          parsed.templates = [];
        }
        (parsed.schools || []).forEach((school) => {
          const existingForSchool = parsed.templates.filter(
            (t) => t.schoolId === school.id
          );
          if (existingForSchool.length === 0) {
            parsed.templates.push(...createDefaultTemplatesForSchool(school.id));
          }
        });
        parsed.migratedBeaverStage2V6 = true;
        didMigrate = true;
      }

      if (didMigrate) {
        this.writeDatabase(parsed);
      }

      return parsed;
    } catch (err) {
      console.error('Kunde inte läsa från localStorage, använder exempeldata:', err);
      return getInitialSeedDatabase();
    }
  }

  writeDatabase(db) {
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(db));
    } catch (err) {
      // Om en mycket stor fil (t.ex. > 4 MB) lagts till så att localStorage-kvoten nås,
      // spara metadata i localStorage medan själva fildatan ligger i IndexedDB & minnet.
      try {
        const lightDb = {
          ...db,
          plans: (db.plans || []).map((plan) => ({
            ...plan,
            attachments: (plan.attachments || []).map((att) =>
              att.dataUrl && att.dataUrl.length > 200000
                ? { ...att, dataUrl: '__IDB__' }
                : att
            ),
            activities: (plan.activities || []).map((act) => ({
              ...act,
              attachments: (act.attachments || []).map((att) =>
                att.dataUrl && att.dataUrl.length > 200000
                  ? { ...att, dataUrl: '__IDB__' }
                  : att
              ),
              subActivities: (act.subActivities || []).map((sub) => ({
                ...sub,
                attachments: (sub.attachments || []).map((att) =>
                  att.dataUrl && att.dataUrl.length > 200000
                    ? { ...att, dataUrl: '__IDB__' }
                    : att
                )
              }))
            }))
          }))
        };
        window.localStorage.setItem(this.storageKey, JSON.stringify(lightDb));
      } catch (innerErr) {
        console.error('Kunde inte spara till localStorage:', innerErr);
      }
    }
  }
}

// ============================================================================
// 2. AUTENTISERINGS-ADAPTER (AuthAdapter)
// ============================================================================

class AuthAdapter {
  constructor(getDbFn) {
    this._getDb = getDbFn;
  }

  /**
   * Verifierar en skolas läslösenord (skiftlägesokänsligt för enkelhet för lärare).
   */
  verifySchoolReadPassword(schoolId, inputPassword) {
    const db = this._getDb();
    const school = db.schools.find((s) => s.id === schoolId);
    if (!school) return false;
    const expected = String(school.readPassword || '').trim().toLowerCase();
    const actual = String(inputPassword || '').trim().toLowerCase();
    return Boolean(expected && actual === expected);
  }

  /**
   * Verifierar en skolas redigeringslösenord / PIN.
   */
  verifySchoolEditPin(schoolId, inputPin) {
    const db = this._getDb();
    const school = db.schools.find((s) => s.id === schoolId);
    if (!school) return false;
    const expected = String(school.editPin || '').trim().toLowerCase();
    const actual = String(inputPin || '').trim().toLowerCase();
    return Boolean(expected && actual === expected);
  }

  /**
   * Framtida server-hook för administratörskod vid skapande av ny skola.
   * När `ADMIN_SECURITY_CONFIG.requireAdminCode` är `true` kontrolleras adminkoden här
   * (eller via ett autentiserat POST-anrop mot servern).
   */
  verifyAdminSchoolCreation(adminCodeInput = '') {
    if (!ADMIN_SECURITY_CONFIG.requireAdminCode) {
      return true;
    }
    return (
      String(adminCodeInput || '').trim() === ADMIN_SECURITY_CONFIG.defaultLocalAdminCode
    );
  }
}

// ============================================================================
// 3. SKOL-ADAPTER (SchoolAdapter)
// ============================================================================

class SchoolAdapter {
  constructor(getDbFn, persistFn, authAdapter) {
    this._getDb = getDbFn;
    this._persist = persistFn;
    this._auth = authAdapter;
  }

  /**
   * Returnerar lista över alla skolor (för startsidans väljare och hjälpruta).
   */
  getAllSchools() {
    return this._getDb().schools.map((s) => ({ ...s }));
  }

  getSchoolById(schoolId) {
    const school = this._getDb().schools.find((s) => s.id === schoolId);
    return school ? { ...school } : null;
  }

  /**
   * Skapar en ny skola och lägger även in en första tom standardplanering för läsåret 2026/2027
   * med de två systemraderna "Att genomföra" och "Planera".
   */
  createSchool({ name, description, readPassword, editPin, adminCode = '' }) {
    if (!this._auth.verifyAdminSchoolCreation(adminCode)) {
      return {
        ok: false,
        error: 'Ogiltig administratörskod för att lägga till ny skola.'
      };
    }

    const cleanName = String(name || '').trim();
    const cleanReadPwd = String(readPassword || '').trim();
    const cleanEditPin = String(editPin || '').trim();

    if (!cleanName || !cleanReadPwd || !cleanEditPin) {
      return {
        ok: false,
        error: 'Fyll i skolans namn, läslösenord och redigerings-PIN.'
      };
    }

    const db = this._getDb();
    const newSchool = {
      id: 'school-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      name: cleanName,
      description:
        String(description || '').trim() ||
        'Gemensamt årshjul och terminsöversikt för skolans personal.',
      readPassword: cleanReadPwd,
      editPin: cleanEditPin,
      createdAt: new Date().toISOString()
    };

    db.schools.push(newSchool);

    // Skapa en första grundplanering för den nya skolan med "Att genomföra" och "Planera"
    const initialPlan = {
      id: 'plan-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      schoolId: newSchool.id,
      name: 'Gemensamt Årshjul 2026/2027',
      academicYear: '2026/2027',
      description: `Huvudplanering för ${cleanName}.`,
      createdAt: new Date().toISOString(),
      selectedTerm: 'ht',
      selectedYear: 2026,
      rows: createDefaultSystemRows(),
      activities: []
    };

    db.plans.push(initialPlan);
    if (!Array.isArray(db.templates)) {
      db.templates = [];
    }
    db.templates.push(...createDefaultTemplatesForSchool(newSchool.id));
    this._persist();

    return { ok: true, school: { ...newSchool }, initialPlan };
  }

  updateSchool(schoolId, { name, description }) {
    const db = this._getDb();
    const idx = db.schools.findIndex((s) => s.id === schoolId);
    if (idx === -1) return null;

    if (name !== undefined && String(name).trim()) {
      db.schools[idx].name = String(name).trim();
    }
    if (description !== undefined) {
      db.schools[idx].description = String(description).trim();
    }

    this._persist();
    return { ...db.schools[idx] };
  }
}

// ============================================================================
// 4. PLANERINGS-ADAPTER (PlanAdapter)
// ============================================================================

class PlanAdapter {
  constructor(getDbFn, persistFn, getFilesAdapterFn) {
    this._getDb = getDbFn;
    this._persist = persistFn;
    this._getFilesAdapter = getFilesAdapterFn || (() => null);
  }

  /**
   * Hämtar planeringar för en skola, eventuellt filtrerade på läsår och sorterade.
   * @param {string} schoolId
   * @param {{ academicYear?: string, sortBy?: 'created_desc' | 'created_asc' | 'name_asc' | 'name_desc' }} options
   */
  getPlansForSchool(schoolId, options = {}) {
    const { academicYear = 'all', sortBy = 'created_desc' } = options;
    let list = this._getDb().plans.filter((p) => p.schoolId === schoolId);

    if (academicYear && academicYear !== 'all') {
      list = list.filter((p) => p.academicYear === academicYear);
    }

    list.sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name, 'sv');
      }
      if (sortBy === 'name_desc') {
        return b.name.localeCompare(a.name, 'sv');
      }
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      if (sortBy === 'created_asc') {
        return timeA - timeB;
      }
      // Standard: 'created_desc' (Nyast först)
      return timeB - timeA;
    });

    return list.map((p) => this._clonePlan(p));
  }

  /**
   * Returnerar antal planeringar för en skola under ett specifikt läsår.
   */
  countPlansForAcademicYear(schoolId, academicYear) {
    return this._getDb().plans.filter(
      (p) => p.schoolId === schoolId && p.academicYear === academicYear
    ).length;
  }

  getPlanById(planId) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    return plan ? this._clonePlan(plan) : null;
  }

  /**
   * Skapar en ny läsårsplanering med de två ursprungliga systemraderna:
   * "Att genomföra" och "Planera".
   */
  createPlan(schoolId, { name, academicYear, description }) {
    const cleanName = String(name || '').trim();
    const cleanYear = String(academicYear || '2026/2027').trim();
    if (!cleanName) {
      return { ok: false, error: 'Ange ett namn på läsårsplaneringen.' };
    }

    const currentCount = this.countPlansForAcademicYear(schoolId, cleanYear);
    if (currentCount >= MAX_PLANS_PER_ACADEMIC_YEAR) {
      return {
        ok: false,
        error: `Det finns redan ${MAX_PLANS_PER_ACADEMIC_YEAR} planeringar för läsåret ${cleanYear}. Ta bort en planering eller välj ett annat läsår.`
      };
    }

    const { htYear } = window.DateUtils.parseAcademicYear(cleanYear, 2026);

    const newPlan = {
      id: 'plan-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      schoolId,
      name: cleanName,
      academicYear: cleanYear,
      description: String(description || '').trim(),
      createdAt: new Date().toISOString(),
      selectedTerm: 'ht',
      selectedYear: htYear,
      rows: createDefaultSystemRows(),
      attachments: [],
      activities: []
    };

    this._getDb().plans.push(newPlan);
    this._persist();
    return { ok: true, plan: this._clonePlan(newPlan) };
  }

  /**
   * Uppdaterar metadata eller aktiv termin/år för en läsårsplanering.
   */
  updatePlan(planId, partialData) {
    const db = this._getDb();
    const idx = db.plans.findIndex((p) => p.id === planId);
    if (idx === -1) return { ok: false, error: 'Planeringen hittades inte.' };

    const existing = db.plans[idx];

    // Om man byter läsår på en befintlig planering, kontrollera maxtaket på det nya läsåret
    if (
      partialData.academicYear &&
      partialData.academicYear !== existing.academicYear
    ) {
      const targetCount = this.countPlansForAcademicYear(
        existing.schoolId,
        partialData.academicYear
      );
      if (targetCount >= MAX_PLANS_PER_ACADEMIC_YEAR) {
        return {
          ok: false,
          error: `Maxtaket på ${MAX_PLANS_PER_ACADEMIC_YEAR} planeringar för läsåret ${partialData.academicYear} är redan nått.`
        };
      }
    }

    db.plans[idx] = {
      ...existing,
      ...partialData,
      name:
        partialData.name !== undefined
          ? String(partialData.name).trim() || existing.name
          : existing.name
    };

    this._persist();
    return { ok: true, plan: this._clonePlan(db.plans[idx]) };
  }

  /**
   * Duplicerar en hel läsårsplanering (inklusive alla rader, aktiviteter, delaktiviteter,
   * valfria checklistnollställningar, datumflytt och referenssäkert klonade filer i IndexedDB).
   * Aktivitetsstatus återställs alltid till 'planned', medan 'lessonsLearned' alltid följer med.
   */
  async duplicatePlan(
    sourcePlanId,
    {
      newName,
      targetAcademicYear,
      dateMode = 'shift',
      resetChecklists = true,
      includeAttachments = true,
      reviewedActivities = null
    }
  ) {
    const db = this._getDb();
    const source = db.plans.find((p) => p.id === sourcePlanId);
    if (!source) {
      return { ok: false, error: 'Källplaneringen kunde inte hittas.' };
    }

    const cleanYear = String(targetAcademicYear || source.academicYear).trim();
    const cleanName =
      String(newName || '').trim() || `${source.name} (Kopia)`;
    const isSameYear = cleanYear === source.academicYear;

    const currentCount = this.countPlansForAcademicYear(source.schoolId, cleanYear);
    if (currentCount >= MAX_PLANS_PER_ACADEMIC_YEAR) {
      return {
        ok: false,
        error: `Kan inte duplicera: Det finns redan ${MAX_PLANS_PER_ACADEMIC_YEAR} planeringar för läsåret ${cleanYear}.`
      };
    }

    const { htYear } = window.DateUtils.parseAcademicYear(cleanYear, 2026);
    const nowStamp = Date.now();
    const filesAdapter = this._getFilesAdapter();

    const reviewedMap = new Map();
    if (Array.isArray(reviewedActivities)) {
      reviewedActivities.forEach((item) => {
        if (item && item.sourceActivityId) {
          reviewedMap.set(item.sourceActivityId, item);
        }
      });
    }

    const cloneAttachmentSafe = async (att, idx) => {
      if (filesAdapter && filesAdapter.cloneAttachmentReferenceSafe) {
        return filesAdapter.cloneAttachmentReferenceSafe(att, idx);
      }
      return {
        ...normalizeAttachmentObject(att, idx),
        id: `att-dup-${nowStamp}-${idx}-${Math.floor(Math.random() * 100000)}`
      };
    };

    const clonedRows = source.rows.map((r) => ({ ...r }));
    const clonedActivities = [];
    const sourceActivities = Array.isArray(source.activities) ? source.activities : [];

    let shiftedDatesCount = 0;
    let conflictCount = 0;

    for (let aIdx = 0; aIdx < sourceActivities.length; aIdx++) {
      const act = sourceActivities[aIdx];
      const clonedAct = normalizeActivityObject(act, act.term || 'ht');
      const reviewed = reviewedMap.get(act.id) || null;

      clonedAct.id = `act-dup-${nowStamp}-${aIdx}-${Math.floor(Math.random() * 1000)}`;
      // Status återställs alltid till 'planned' vid duplicering; 'lessonsLearned' följer alltid med!
      clonedAct.status = 'planned';
      clonedAct.lessonsLearned = String(act.lessonsLearned || '').trim();

      if (reviewed) {
        clonedAct.executionWeek = Number(reviewed.executionWeek) || clonedAct.executionWeek;
        clonedAct.endWeek = clonedAct.isMultiActivity
          ? Math.max(clonedAct.executionWeek, Number(reviewed.endWeek) || clonedAct.executionWeek)
          : clonedAct.executionWeek;
        clonedAct.planningWeek =
          reviewed.planningWeek !== undefined ? reviewed.planningWeek : clonedAct.planningWeek;
        clonedAct.exactDate = clonedAct.isMultiActivity
          ? ''
          : String(reviewed.exactDate || '').trim();
        if (!clonedAct.isMultiActivity && reviewed.dateWasShifted && clonedAct.exactDate) {
          shiftedDatesCount++;
        }
        if (reviewed.conflicts && reviewed.conflicts.length > 0) {
          conflictCount++;
        }
      } else if (!clonedAct.isMultiActivity) {
        if (dateMode === 'clear') {
          clonedAct.exactDate = '';
        } else if (!isSameYear && clonedAct.exactDate && window.DuplicationHelper) {
          const shifted = window.DuplicationHelper.shiftDateToTargetYear(
            clonedAct.exactDate,
            clonedAct.term,
            cleanYear
          );
          clonedAct.exactDate = shifted.date;
          if (shifted.weekNumber) clonedAct.executionWeek = shifted.weekNumber;
          if (shifted.wasShifted && shifted.date) shiftedDatesCount++;
        }
      }

      clonedAct.checklist = clonedAct.checklist.map((c, cIdx) => ({
        ...c,
        id: `chk-dup-${nowStamp}-${aIdx}-${cIdx}`,
        completed: resetChecklists ? false : Boolean(c.completed)
      }));

      const clonedActAttachments = [];
      if (includeAttachments) {
        const srcActAttachments = Array.isArray(clonedAct.attachments)
          ? clonedAct.attachments
          : [];
        for (let attIdx = 0; attIdx < srcActAttachments.length; attIdx++) {
          clonedActAttachments.push(
            await cloneAttachmentSafe(srcActAttachments[attIdx], aIdx * 100 + attIdx)
          );
        }
      }
      clonedAct.attachments = clonedActAttachments;

      const clonedSubActivities = [];
      const srcSubs = Array.isArray(clonedAct.subActivities)
        ? clonedAct.subActivities
        : [];
      const reviewedSubMap = new Map();
      if (reviewed && Array.isArray(reviewed.subItems)) {
        reviewed.subItems.forEach((rs) => {
          reviewedSubMap.set(rs.subIndex, rs);
        });
      }

      let themeSubHadConflict = false;
      for (let sIdx = 0; sIdx < srcSubs.length; sIdx++) {
        const sub = srcSubs[sIdx];
        const revSub = reviewedSubMap.get(sIdx) || null;
        let subWeek = Number(sub.week) || clonedAct.executionWeek;
        let subExactDate = String(sub.exactDate || '').trim();

        if (revSub) {
          subWeek = Number(revSub.week) || subWeek;
          subExactDate = String(revSub.exactDate || '').trim();
          if (revSub.dateWasShifted && subExactDate) shiftedDatesCount++;
          if (revSub.conflicts && revSub.conflicts.length > 0) themeSubHadConflict = true;
        } else if (dateMode === 'clear') {
          subExactDate = '';
        } else if (!isSameYear && subExactDate && window.DuplicationHelper) {
          const sShift = window.DuplicationHelper.shiftDateToTargetYear(
            subExactDate,
            clonedAct.term,
            cleanYear
          );
          subExactDate = sShift.date;
          if (sShift.weekNumber) subWeek = sShift.weekNumber;
          if (sShift.wasShifted && sShift.date) shiftedDatesCount++;
        }

        if (subWeek < clonedAct.executionWeek) subWeek = clonedAct.executionWeek;
        if (subWeek > clonedAct.endWeek) subWeek = clonedAct.endWeek;

        const clonedSubAttachments = [];
        if (includeAttachments) {
          const srcSubAttachments = Array.isArray(sub.attachments) ? sub.attachments : [];
          for (let sAttIdx = 0; sAttIdx < srcSubAttachments.length; sAttIdx++) {
            clonedSubAttachments.push(
              await cloneAttachmentSafe(
                srcSubAttachments[sAttIdx],
                aIdx * 1000 + sIdx * 50 + sAttIdx
              )
            );
          }
        }
        clonedSubActivities.push({
          ...sub,
          id: `sub-dup-${nowStamp}-${aIdx}-${sIdx}`,
          week: subWeek,
          exactDate: subExactDate,
          checklist: (sub.checklist || []).map((sc, scIdx) => ({
            ...sc,
            id: `chk-sub-dup-${nowStamp}-${aIdx}-${sIdx}-${scIdx}`,
            completed: resetChecklists ? false : Boolean(sc.completed)
          })),
          attachments: clonedSubAttachments
        });
      }
      if (
        clonedAct.isMultiActivity &&
        themeSubHadConflict &&
        (!reviewed || !reviewed.conflicts || reviewed.conflicts.length === 0)
      ) {
        conflictCount++;
      }

      clonedAct.subActivities = clonedSubActivities;
      clonedActivities.push(clonedAct);
    }

    const clonedPlanAttachments = [];
    if (includeAttachments) {
      const srcPlanAttachments = Array.isArray(source.attachments) ? source.attachments : [];
      for (let idx = 0; idx < srcPlanAttachments.length; idx++) {
        clonedPlanAttachments.push(
          await cloneAttachmentSafe(srcPlanAttachments[idx], idx)
        );
      }
    }

    const duplicatedPlan = {
      id: `plan-${nowStamp}-${Math.floor(Math.random() * 1000)}`,
      schoolId: source.schoolId,
      name: cleanName,
      academicYear: cleanYear,
      description: source.description || '',
      createdAt: new Date().toISOString(),
      selectedTerm: 'ht',
      selectedYear: htYear,
      rows: clonedRows,
      attachments: clonedPlanAttachments,
      activities: clonedActivities
    };

    db.plans.push(duplicatedPlan);
    this._persist();
    return {
      ok: true,
      plan: this._clonePlan(duplicatedPlan),
      summary: {
        totalActivities: clonedActivities.length,
        shiftedDatesCount,
        conflictCount
      }
    };
  }

  /**
   * Raderar en läsårsplanering och städar även upp alla kopplade filer ur IndexedDB
   * så att inga trasiga referenser eller föräldralösa filer blir kvar.
   */
  deletePlan(planId) {
    const db = this._getDb();
    const targetPlan = db.plans.find((p) => p.id === planId);
    if (!targetPlan) return false;

    const filesAdapter = this._getFilesAdapter();
    if (filesAdapter) {
      const toCleanup = [...(targetPlan.attachments || [])];
      (targetPlan.activities || []).forEach((act) => {
        if (Array.isArray(act.attachments)) toCleanup.push(...act.attachments);
        if (Array.isArray(act.subActivities)) {
          act.subActivities.forEach((sub) => {
            if (Array.isArray(sub.attachments)) toCleanup.push(...sub.attachments);
          });
        }
      });
      filesAdapter.cleanupAttachmentsFromIdb(toCleanup);
    }

    db.plans = db.plans.filter((p) => p.id !== planId);
    this._persist();
    return true;
  }

  /**
   * Lägger till en eller flera allmänna filer direkt i en läsårsplanerings mapp i Filbiblioteket
   * (utan att filerna är bundna till en enskild aktivitet).
   */
  addAttachmentsToPlan(planId, newAttachments = []) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan) return null;
    if (!Array.isArray(plan.attachments)) plan.attachments = [];

    newAttachments.forEach((att, idx) => {
      plan.attachments.push(normalizeAttachmentObject(att, idx));
    });

    this._persist();
    return plan.attachments.map((a, idx) => normalizeAttachmentObject(a, idx));
  }

  // --- Radhantering inuti en specifik planering ---

  getRowsForPlan(planId) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan || !Array.isArray(plan.rows)) return createDefaultSystemRows();
    return sortPlanRowsWithPlanningFirst(plan.rows);
  }

  getSelectableRowsForPlan(planId) {
    return this.getRowsForPlan(planId).filter((r) => r.id !== 'borja_planera');
  }

  addRowToPlan(planId, name, subtitle = 'Egen kategorirad') {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    const cleanName = String(name || '').trim();
    if (!plan || !cleanName) return null;

    const newRow = {
      id: 'row-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      name: cleanName,
      subtitle: String(subtitle || '').trim() || 'Egen kategorirad',
      type: 'custom',
      isSystem: false
    };

    plan.rows.push(newRow);
    this._persist();
    return { ...newRow };
  }

  updateRowInPlan(planId, rowId, { name, subtitle }) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan) return null;
    const idx = plan.rows.findIndex((r) => r.id === rowId);
    if (idx === -1) return null;

    if (name !== undefined && String(name).trim()) {
      plan.rows[idx].name = String(name).trim();
    }
    if (subtitle !== undefined) {
      plan.rows[idx].subtitle = String(subtitle).trim();
    }
    this._persist();
    return { ...plan.rows[idx] };
  }

  deleteRowFromPlan(planId, rowId) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan) return false;
    const row = plan.rows.find((r) => r.id === rowId);
    if (!row || row.isSystem) return false;

    plan.rows = plan.rows.filter((r) => r.id !== rowId);
    plan.activities = (plan.activities || []).map((act) => {
      if (act.rowId === rowId) {
        return { ...act, rowId: 'genomforande' };
      }
      return act;
    });

    this._persist();
    return true;
  }

  _clonePlan(plan) {
    return {
      ...plan,
      rows: Array.isArray(plan.rows)
        ? sortPlanRowsWithPlanningFirst(plan.rows)
        : createDefaultSystemRows(),
      attachments: Array.isArray(plan.attachments)
        ? plan.attachments.map((att, idx) => normalizeAttachmentObject(att, idx))
        : [],
      activities: Array.isArray(plan.activities)
        ? plan.activities.map((a) => normalizeActivityObject(a, a.term || 'ht'))
        : []
    };
  }
}

// ============================================================================
// 5. AKTIVITETS-ADAPTER (ActivityAdapter)
// ============================================================================

class ActivityAdapter {
  constructor(getDbFn, persistFn, getFilesAdapterFn) {
    this._getDb = getDbFn;
    this._persist = persistFn;
    this._getFilesAdapter = getFilesAdapterFn || (() => null);
  }

  getActivitiesByTerm(planId, term) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan || !Array.isArray(plan.activities)) return [];

    if (term === 'full') {
      return [
        ...this.getActivitiesByTerm(planId, 'ht'),
        ...this.getActivitiesByTerm(planId, 'vt')
      ];
    }

    return plan.activities
      .filter((a) => a.term === term)
      .sort((a, b) => {
        if (a.executionWeek !== b.executionWeek) {
          return a.executionWeek - b.executionWeek;
        }
        if (a.exactDate && b.exactDate && a.exactDate !== b.exactDate) {
          return a.exactDate.localeCompare(b.exactDate);
        }
        return a.title.localeCompare(b.title, 'sv');
      })
      .map((a) => normalizeActivityObject(a, term));
  }

  getActivityById(planId, activityId) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan || !Array.isArray(plan.activities)) return null;
    const found = plan.activities.find((a) => a.id === activityId);
    return found ? normalizeActivityObject(found, found.term || 'ht') : null;
  }

  /**
   * Söker live efter aktiviteter och delaktiviteter tvärs över skolans läsårsplaneringar.
   * Respekterar valt läsårsfilter (`academicYear`: t.ex. '2026/2027' eller 'all').
   */
  searchActivitiesForSchool(schoolId, options = {}) {
    const { query = '', academicYear = 'all' } = options;
    const q = String(query || '').trim().toLowerCase();
    if (!q || !schoolId) return [];

    const db = this._getDb();
    let plans = (db.plans || []).filter((p) => p.schoolId === schoolId);
    if (academicYear && academicYear !== 'all') {
      plans = plans.filter((p) => p.academicYear === academicYear);
    }

    const hits = [];

    plans.forEach((plan) => {
      const { htYear, vtYear } = window.DateUtils.parseAcademicYear(
        plan.academicYear,
        2026
      );
      const activities = Array.isArray(plan.activities) ? plan.activities : [];

      activities.forEach((rawAct) => {
        const act = normalizeActivityObject(rawAct, rawAct.term || 'ht');
        const term = act.term === 'vt' ? 'vt' : 'ht';
        const calendarYear = term === 'vt' ? vtYear : htYear;

        const matchMainTitle = String(act.title || '').toLowerCase().includes(q);
        const matchMainDesc = String(act.description || '').toLowerCase().includes(q);
        const matchMainResp = String(act.responsible || '').toLowerCase().includes(q);
        const mainMatched = matchMainTitle || matchMainDesc || matchMainResp;

        const matchingSubs = [];
        if (act.isMultiActivity && Array.isArray(act.subActivities)) {
          act.subActivities.forEach((sub, subIdx) => {
            const mSubTitle = String(sub.title || '').toLowerCase().includes(q);
            const mSubDesc = String(sub.description || '').toLowerCase().includes(q);
            const mSubResp = String(sub.responsible || '').toLowerCase().includes(q);
            if (mSubTitle || mSubDesc || mSubResp) {
              matchingSubs.push({ sub, subIdx });
            }
          });
        }

        if (!mainMatched && matchingSubs.length === 0) {
          return;
        }

        // Om träffen enbart skedde i delaktivitet(er) (eller i exakt en delaktivitet),
        // lyft fram den matchande delaktiviteten och öppna dess flik direkt vid klick.
        if (!mainMatched && matchingSubs.length > 0) {
          matchingSubs.forEach(({ sub, subIdx }) => {
            hits.push({
              schoolId: plan.schoolId,
              planId: plan.id,
              planName: plan.name,
              academicYear: plan.academicYear,
              activityId: act.id,
              activityTitle: act.title,
              labelId: act.labelId,
              term,
              calendarYear,
              executionWeek: act.executionWeek,
              endWeek: act.endWeek || act.executionWeek,
              exactDate: act.exactDate || '',
              planningWeek: act.planningWeek,
              responsible: sub.responsible || act.responsible || 'Ej angiven',
              description: sub.description || act.description || '',
              isMultiActivity: Boolean(act.isMultiActivity),
              subActivityCount: Array.isArray(act.subActivities)
                ? act.subActivities.length
                : 0,
              matchedViaSubActivity: true,
              subActivityIndex: subIdx,
              matchedSubTitle: sub.title,
              matchedSubWeek: sub.week,
              matchedSubExactDate: sub.exactDate || ''
            });
          });
        } else {
          const primarySub = matchingSubs.length === 1 ? matchingSubs[0] : null;
          hits.push({
            schoolId: plan.schoolId,
            planId: plan.id,
            planName: plan.name,
            academicYear: plan.academicYear,
            activityId: act.id,
            activityTitle: act.title,
            labelId: act.labelId,
            term,
            calendarYear,
            executionWeek: act.executionWeek,
            endWeek: act.endWeek || act.executionWeek,
            exactDate: act.exactDate || '',
            planningWeek: act.planningWeek,
            responsible:
              (primarySub && primarySub.sub.responsible) ||
              act.responsible ||
              'Ej angiven',
            description: act.description || '',
            isMultiActivity: Boolean(act.isMultiActivity),
            subActivityCount: Array.isArray(act.subActivities)
              ? act.subActivities.length
              : 0,
            matchedViaSubActivity: Boolean(primarySub),
            subActivityIndex: primarySub ? primarySub.subIdx : 0,
            matchedSubTitle: primarySub ? primarySub.sub.title : null,
            matchedSubWeek: primarySub ? primarySub.sub.week : null,
            matchedSubExactDate: primarySub ? primarySub.sub.exactDate || '' : ''
          });
        }
      });
    });

    // Sortera träffar kronologiskt efter läsår, termin (HT före VT) och vecka
    hits.sort((a, b) => {
      if (a.academicYear !== b.academicYear) {
        return b.academicYear.localeCompare(a.academicYear, 'sv');
      }
      if (a.term !== b.term) {
        return a.term === 'ht' ? -1 : 1;
      }
      const weekA = a.matchedViaSubActivity && a.matchedSubWeek ? a.matchedSubWeek : a.executionWeek;
      const weekB = b.matchedViaSubActivity && b.matchedSubWeek ? b.matchedSubWeek : b.executionWeek;
      if (weekA !== weekB) {
        return weekA - weekB;
      }
      return a.activityTitle.localeCompare(b.activityTitle, 'sv');
    });

    return hits;
  }

  saveActivity(planId, activityData) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan) return null;
    if (!Array.isArray(plan.activities)) plan.activities = [];

    const normalized = normalizeActivityObject(
      activityData,
      plan.selectedTerm || 'ht'
    );

    const existingIdx = plan.activities.findIndex((a) => a.id === normalized.id);
    if (existingIdx >= 0) {
      plan.activities[existingIdx] = normalized;
    } else {
      plan.activities.push(normalized);
    }

    this._persist();
    return normalizeActivityObject(normalized, normalized.term);
  }

  /**
   * Raderar en aktivitet och hanterar kopplade bilagor snyggt:
   * - Om `options.keepAttachmentsInPlan === true` flyttas aktivitetens (och delaktiviteternas)
   *   filer över till `plan.attachments` som allmänna filer i planeringens mapp i Filbiblioteket.
   * - Annars städas filerna bort helt (även ur IndexedDB) så inga trasiga referenser blir kvar.
   */
  deleteActivity(planId, activityId, options = { keepAttachmentsInPlan: false }) {
    const plan = this._getDb().plans.find((p) => p.id === planId);
    if (!plan || !Array.isArray(plan.activities)) return false;

    const targetAct = plan.activities.find((a) => a.id === activityId);
    if (!targetAct) return false;

    const collectedAttachments = [...(targetAct.attachments || [])];
    if (Array.isArray(targetAct.subActivities)) {
      targetAct.subActivities.forEach((sub) => {
        if (Array.isArray(sub.attachments)) {
          collectedAttachments.push(...sub.attachments);
        }
      });
    }

    if (collectedAttachments.length > 0) {
      if (options && options.keepAttachmentsInPlan) {
        if (!Array.isArray(plan.attachments)) plan.attachments = [];
        collectedAttachments.forEach((att, idx) => {
          plan.attachments.push(normalizeAttachmentObject(att, idx));
        });
      } else {
        const filesAdapter = this._getFilesAdapter();
        if (filesAdapter) {
          filesAdapter.cleanupAttachmentsFromIdb(collectedAttachments);
        }
      }
    }

    plan.activities = plan.activities.filter((a) => a.id !== activityId);
    this._persist();
    return true;
  }

  /**
   * Kopierar en enskild aktivitet till en annan läsårsplanering på samma skola.
   * Stöder bekräftad måltermin, vecka/datum, nollställning av checklista och val för bilagor.
   * Status återställs alltid till 'planned' och 'lessonsLearned' följer med.
   */
  async copyActivityToPlan(sourcePlanId, activityDataOrId, targetPlanId, options = {}) {
    const db = this._getDb();
    const targetPlan = db.plans.find((p) => p.id === targetPlanId);
    if (!targetPlan) {
      return { ok: false, error: 'Målplaneringen hittades inte.' };
    }

    const sourceAct =
      typeof activityDataOrId === 'string'
        ? this.getActivityById(sourcePlanId, activityDataOrId)
        : activityDataOrId;
    if (!sourceAct) {
      return { ok: false, error: 'Källaktiviteten kunde inte hittas.' };
    }

    const {
      targetTerm = null,
      executionWeek = null,
      endWeek = null,
      planningWeek = undefined,
      exactDate = undefined,
      resetChecklists = true,
      includeAttachments = true,
      subActivitiesOverride = null
    } = options || {};

    const normalizedSource = normalizeActivityObject(
      sourceAct,
      targetTerm || sourceAct.term || 'ht'
    );

    const resolvedTerm = targetTerm || normalizedSource.term || targetPlan.selectedTerm || 'ht';
    const resolvedExecWeek = executionWeek !== null ? Number(executionWeek) : normalizedSource.executionWeek;
    const resolvedEndWeek = normalizedSource.isMultiActivity
      ? Math.max(
          resolvedExecWeek,
          endWeek !== null ? Number(endWeek) : normalizedSource.endWeek || resolvedExecWeek
        )
      : resolvedExecWeek;
    const resolvedPlanWeek =
      planningWeek !== undefined ? planningWeek : normalizedSource.planningWeek;
    const resolvedExactDate = normalizedSource.isMultiActivity
      ? ''
      : exactDate !== undefined
      ? String(exactDate || '').trim()
      : normalizedSource.exactDate;

    const targetRows = sortPlanRowsWithPlanningFirst(targetPlan.rows);
    const hasMatchingRow = targetRows.some((r) => r.id === normalizedSource.rowId);
    const resolvedRowId = hasMatchingRow ? normalizedSource.rowId : 'genomforande';

    const nowStamp = Date.now();
    const filesAdapter = this._getFilesAdapter();

    const cloneAttachmentSafe = async (att, idx) => {
      if (filesAdapter && filesAdapter.cloneAttachmentReferenceSafe) {
        return filesAdapter.cloneAttachmentReferenceSafe(att, idx);
      }
      return {
        ...normalizeAttachmentObject(att, idx),
        id: `att-copy-${nowStamp}-${idx}-${Math.floor(Math.random() * 100000)}`
      };
    };

    const clonedDirectAttachments = [];
    if (includeAttachments) {
      for (let i = 0; i < (normalizedSource.attachments || []).length; i++) {
        clonedDirectAttachments.push(
          await cloneAttachmentSafe(normalizedSource.attachments[i], i)
        );
      }
    }

    const sourceSubs = Array.isArray(subActivitiesOverride)
      ? subActivitiesOverride
      : normalizedSource.subActivities || [];

    const clonedSubActivities = [];
    for (let sIdx = 0; sIdx < sourceSubs.length; sIdx++) {
      const sub = sourceSubs[sIdx];
      const clonedSubAttachments = [];
      if (includeAttachments) {
        for (let aIdx = 0; aIdx < (sub.attachments || []).length; aIdx++) {
          clonedSubAttachments.push(
            await cloneAttachmentSafe(sub.attachments[aIdx], sIdx * 100 + aIdx)
          );
        }
      }
      const clampedSubWeek = Math.min(
        resolvedEndWeek,
        Math.max(resolvedExecWeek, Number(sub.week) || resolvedExecWeek)
      );
      clonedSubActivities.push({
        ...sub,
        id: `sub-copy-${nowStamp}-${sIdx}-${Math.floor(Math.random() * 1000)}`,
        week: clampedSubWeek,
        checklist: (sub.checklist || []).map((c, cIdx) => ({
          ...c,
          id: `chk-sub-copy-${nowStamp}-${sIdx}-${cIdx}-${Math.floor(Math.random() * 1000)}`,
          completed: resetChecklists ? false : Boolean(c.completed)
        })),
        attachments: clonedSubAttachments
      });
    }

    const clonedActivity = normalizeActivityObject(
      {
        ...normalizedSource,
        id: `act-copy-${nowStamp}-${Math.floor(Math.random() * 10000)}`,
        term: resolvedTerm,
        status: 'planned',
        lessonsLearned: normalizedSource.lessonsLearned || '',
        rowId: resolvedRowId,
        executionWeek: resolvedExecWeek,
        endWeek: resolvedEndWeek,
        planningWeek: resolvedPlanWeek,
        exactDate: resolvedExactDate,
        checklist: (normalizedSource.checklist || []).map((c, cIdx) => ({
          ...c,
          id: `chk-copy-${nowStamp}-${cIdx}-${Math.floor(Math.random() * 1000)}`,
          completed: resetChecklists ? false : Boolean(c.completed)
        })),
        attachments: clonedDirectAttachments,
        subActivities: clonedSubActivities
      },
      resolvedTerm
    );

    if (!Array.isArray(targetPlan.activities)) {
      targetPlan.activities = [];
    }
    targetPlan.activities.push(clonedActivity);
    this._persist();

    return {
      ok: true,
      activity: clonedActivity,
      targetPlanName: targetPlan.name,
      targetAcademicYear: targetPlan.academicYear
    };
  }
}

// ============================================================================
// 6. FIL- OCH BILAGE-ADAPTER (FileStorageAdapter – LocalStorage + IndexedDB + Filbibliotek)
// ============================================================================

class FileStorageAdapter {
  constructor(getDbFn, persistFn) {
    this._getDb = getDbFn;
    this._persist = persistFn;
    this.dbName = 'skolaret_files_idb_v1';
    this.storeName = 'attachments';
    this._idbPromise = null;
  }

  _openIdb() {
    if (this._idbPromise) return this._idbPromise;
    this._idbPromise = new Promise((resolve) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      try {
        const req = window.indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = (e) => {
          const idb = e.target.result;
          if (!idb.objectStoreNames.contains(this.storeName)) {
            idb.createObjectStore(this.storeName, { keyPath: 'id' });
          }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = () => resolve(null);
      } catch (err) {
        resolve(null);
      }
    });
    return this._idbPromise;
  }

  async saveBlobDataToIdb(id, dataUrl) {
    if (!id || !dataUrl || dataUrl === '__IDB__') return;
    const idb = await this._openIdb();
    if (!idb) return;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).put({ id, dataUrl });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  async getBlobDataFromIdb(id) {
    if (!id) return null;
    const idb = await this._openIdb();
    if (!idb) return null;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(this.storeName, 'readonly');
        const req = tx.objectStore(this.storeName).get(id);
        req.onsuccess = () => resolve(req.result ? req.result.dataUrl : null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async deleteBlobDataFromIdb(id) {
    if (!id) return false;
    const idb = await this._openIdb();
    if (!idb) return false;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  async cleanupAttachmentsFromIdb(attachmentList = []) {
    if (!Array.isArray(attachmentList)) return;
    for (const att of attachmentList) {
      if (att && att.id) {
        await this.deleteBlobDataFromIdb(att.id);
      }
    }
  }

  /**
   * Läser en eller flera File-instanser (från <input type="file"> eller drag-and-drop)
   * till normaliserade bilageobjekt och sparar även deras dataUrl i IndexedDB.
   * @param {FileList|File[]} fileList
   * @returns {Promise<Array>}
   */
  async readFilesFromInput(fileList) {
    const files = Array.from(fileList || []);
    const results = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error(`Kunde inte läsa filen ${file.name}`));
        reader.readAsDataURL(file);
      });

      const att = normalizeAttachmentObject(
        {
          id: `att-${Date.now()}-${i}-${Math.floor(Math.random() * 10000)}`,
          name: file.name,
          mimeType: file.type || this.guessMimeTypeFromName(file.name),
          size: file.size || 0,
          createdAt: new Date().toISOString(),
          dataUrl
        },
        i
      );

      await this.saveBlobDataToIdb(att.id, dataUrl);
      results.push(att);
    }

    return results;
  }

  /**
   * Hämtar fullständig dataUrl för en bilaga (antingen direkt från minnet/localStorage
   * eller från IndexedDB om filen var stor).
   */
  async resolveAttachmentDataUrl(attachment) {
    if (!attachment) return '';
    if (attachment.dataUrl && attachment.dataUrl !== '__IDB__') {
      return attachment.dataUrl;
    }
    const fromIdb = await this.getBlobDataFromIdb(attachment.id);
    return fromIdb || '';
  }

  /**
   * Klonar en befintlig bilaga referenssäkert med ett helt nytt unikt attachment-ID
   * och egen kopia av fildatan i IndexedDB så att radering på en aktivitet aldrig
   * påverkar originalfilen eller andra aktiviteter/planeringar.
   */
  async cloneAttachmentReferenceSafe(sourceAtt, idx = 0) {
    if (!sourceAtt) return null;
    const dataUrl = await this.resolveAttachmentDataUrl(sourceAtt);
    const newId = `att-copy-${Date.now()}-${idx}-${Math.floor(Math.random() * 100000)}`;
    const cloned = normalizeAttachmentObject(
      {
        id: newId,
        name: sourceAtt.name,
        mimeType: sourceAtt.mimeType,
        size: sourceAtt.size,
        createdAt: new Date().toISOString(),
        dataUrl: dataUrl || ''
      },
      idx
    );
    if (dataUrl) {
      await this.saveBlobDataToIdb(cloned.id, dataUrl);
    }
    return cloned;
  }

  /**
   * Konverterar en dataUrl till en Blob (används bl.a. för säker PDF-förhandsgranskning och nedladdning).
   */
  dataUrlToBlob(dataUrl, fallbackMime = 'application/octet-stream') {
    if (!dataUrl || !dataUrl.startsWith('data:')) return null;
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const meta = parts[0];
    const content = parts.slice(1).join(',');
    const mimeMatch = meta.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
    const isBase64 = meta.includes(';base64');

    try {
      if (isBase64) {
        const byteString = window.atob(content);
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteString.length; i++) {
          ia[i] = byteString.charCodeAt(i);
        }
        return new Blob([ab], { type: mime });
      } else {
        const decoded = decodeURIComponent(content);
        return new Blob([decoded], { type: mime });
      }
    } catch (e) {
      return null;
    }
  }

  guessMimeTypeFromName(fileName = '') {
    const lower = String(fileName).toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv')) {
      return 'text/plain';
    }
    return 'application/octet-stream';
  }

  /**
   * Returnerar filkategori för ikon och förhandsgranskning:
   * 'image' | 'pdf' | 'text' | 'other'
   */
  getFileCategory(attachment) {
    if (!attachment) return 'other';
    const mime = String(attachment.mimeType || '').toLowerCase();
    const name = String(attachment.name || '').toLowerCase();

    if (
      mime.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(name)
    ) {
      return 'image';
    }
    if (mime === 'application/pdf' || name.endsWith('.pdf')) {
      return 'pdf';
    }
    if (
      mime.startsWith('text/') ||
      /\.(txt|csv|md|log)$/i.test(name)
    ) {
      return 'text';
    }
    return 'other';
  }

  isPreviewable(attachment) {
    const cat = this.getFileCategory(attachment);
    return cat === 'image' || cat === 'pdf' || cat === 'text';
  }

  getFileTypeBadgeLabel(attachment) {
    const cat = this.getFileCategory(attachment);
    if (cat === 'pdf') return 'PDF';
    if (cat === 'image') return 'BILD';
    if (cat === 'text') return 'TEXT';
    const name = String(attachment?.name || '');
    const extMatch = name.match(/\.([a-z0-9]{2,5})$/i);
    return extMatch ? extMatch[1].toUpperCase() : 'FIL';
  }

  formatFileSize(bytes) {
    const b = Number(bytes) || 0;
    if (b <= 0) return '1 KB';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
    return `${(b / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }

  /**
   * Räknar totalt antal bifogade filer på en aktivitet (inklusive dess delaktiviteter om det är ett tema).
   */
  getTotalAttachmentCount(activity) {
    if (!activity) return 0;
    const directCount = Array.isArray(activity.attachments)
      ? activity.attachments.length
      : 0;
    if (!activity.isMultiActivity) return directCount;

    const subCount = (activity.subActivities || []).reduce(
      (sum, sub) =>
        sum + (Array.isArray(sub.attachments) ? sub.attachments.length : 0),
      0
    );
    return directCount + subCount;
  }

  /**
   * Räknar totalt antal filer i en hel läsårsplanering (allmänna planeringsfiler + aktivitetsfiler + delaktivitetsfiler).
   */
  getTotalAttachmentCountForPlan(plan) {
    if (!plan) return 0;
    const planAttCount = Array.isArray(plan.attachments) ? plan.attachments.length : 0;
    const actAttCount = (plan.activities || []).reduce(
      (sum, act) => sum + this.getTotalAttachmentCount(act),
      0
    );
    return planAttCount + actAttCount;
  }

  /**
   * Hämtar alla filer i skolans Filbibliotek (automatiskt samlade från planeringar, aktiviteter och delaktiviteter).
   * Kan filtreras på läsår, planering, fritextsökning (filnamn, aktivitetsnamn, delaktivitetsnamn, planeringsnamn)
   * och sorteras på datum (date_desc / date_asc) eller namn (name_asc / name_desc).
   */
  getAllFilesForSchool(schoolId, options = {}) {
    const {
      academicYear = 'all',
      planId = null,
      searchQuery = '',
      sortBy = 'date_desc'
    } = options;

    if (!this._getDb) return [];
    const db = this._getDb();
    let schoolPlans = (db.plans || []).filter((p) => p.schoolId === schoolId);

    if (academicYear && academicYear !== 'all') {
      schoolPlans = schoolPlans.filter((p) => p.academicYear === academicYear);
    }
    if (planId) {
      schoolPlans = schoolPlans.filter((p) => p.id === planId);
    }

    const entries = [];

    schoolPlans.forEach((plan) => {
      // 1. Allmänna filer uppladdade direkt i läsårsplaneringens mapp
      if (Array.isArray(plan.attachments)) {
        plan.attachments.forEach((att, idx) => {
          const normAtt = normalizeAttachmentObject(att, idx);
          entries.push({
            attachment: normAtt,
            schoolId: plan.schoolId,
            planId: plan.id,
            planName: plan.name,
            academicYear: plan.academicYear,
            sourceType: 'plan',
            activityId: null,
            activityTitle: null,
            activityTerm: null,
            activityWeek: null,
            subActivityId: null,
            subActivityIndex: 0,
            subActivityTitle: null,
            sourceLabel: 'Allmän fil i planeringen'
          });
        });
      }

      // 2. Filer bifogade på aktiviteter och delaktiviteter i teman
      if (Array.isArray(plan.activities)) {
        plan.activities.forEach((act) => {
          const normAct = normalizeActivityObject(act, act.term || 'ht');

          if (Array.isArray(normAct.attachments)) {
            normAct.attachments.forEach((att) => {
              entries.push({
                attachment: att,
                schoolId: plan.schoolId,
                planId: plan.id,
                planName: plan.name,
                academicYear: plan.academicYear,
                sourceType: 'activity',
                activityId: normAct.id,
                activityTitle: normAct.title,
                activityTerm: normAct.term,
                activityWeek: normAct.executionWeek,
                subActivityId: null,
                subActivityIndex: 0,
                subActivityTitle: null,
                sourceLabel: `${normAct.title} (V. ${normAct.executionWeek})`
              });
            });
          }

          if (normAct.isMultiActivity && Array.isArray(normAct.subActivities)) {
            normAct.subActivities.forEach((sub, sIdx) => {
              if (Array.isArray(sub.attachments)) {
                sub.attachments.forEach((att) => {
                  entries.push({
                    attachment: att,
                    schoolId: plan.schoolId,
                    planId: plan.id,
                    planName: plan.name,
                    academicYear: plan.academicYear,
                    sourceType: 'subActivity',
                    activityId: normAct.id,
                    activityTitle: normAct.title,
                    activityTerm: normAct.term,
                    activityWeek: sub.week,
                    subActivityId: sub.id,
                    subActivityIndex: sIdx,
                    subActivityTitle: sub.title,
                    sourceLabel: `${normAct.title} › ${sub.title} (V. ${sub.week})`
                  });
                });
              }
            });
          }
        });
      }
    });

    // Fritextsökning (söker på filnamn, aktivitetsnamn, delaktivitetsnamn och planeringsnamn)
    const cleanQuery = String(searchQuery || '').trim().toLowerCase();
    let filtered = entries;
    if (cleanQuery) {
      filtered = entries.filter((item) => {
        const fileName = String(item.attachment.name || '').toLowerCase();
        const actName = String(item.activityTitle || '').toLowerCase();
        const subName = String(item.subActivityTitle || '').toLowerCase();
        const pName = String(item.planName || '').toLowerCase();
        const sLabel = String(item.sourceLabel || '').toLowerCase();
        return (
          fileName.includes(cleanQuery) ||
          actName.includes(cleanQuery) ||
          subName.includes(cleanQuery) ||
          pName.includes(cleanQuery) ||
          sLabel.includes(cleanQuery)
        );
      });
    }

    // Sortering: Datum (nyast/äldst) eller Namn (A–Ö / Ö–A)
    filtered.sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.attachment.name.localeCompare(b.attachment.name, 'sv');
      }
      if (sortBy === 'name_desc') {
        return b.attachment.name.localeCompare(a.attachment.name, 'sv');
      }
      const timeA = new Date(a.attachment.createdAt || 0).getTime();
      const timeB = new Date(b.attachment.createdAt || 0).getTime();
      if (sortBy === 'date_asc') {
        return timeA - timeB;
      }
      // Standard: 'date_desc' (Nyast först)
      return timeB - timeA;
    });

    return filtered;
  }

  /**
   * Bygger mappstrukturen för Filbibliotekets Mappvy:
   * Nivå 1: Mappar sorterade efter Läsår (t.ex. 2026/2027, 2027/2028)
   * Nivå 2: Inuti varje läsårs mapp har varje läsårsplanering en egen mapp
   * Nivå 3: Filer inuti respektive planerings mapp
   */
  getFolderTreeForSchool(schoolId) {
    if (!this._getDb) return [];
    const db = this._getDb();
    const schoolPlans = (db.plans || []).filter((p) => p.schoolId === schoolId);

    const yearMap = new Map();
    schoolPlans.forEach((plan) => {
      const year = plan.academicYear || '2026/2027';
      if (!yearMap.has(year)) {
        yearMap.set(year, []);
      }
      const planFiles = this.getAllFilesForSchool(schoolId, {
        planId: plan.id,
        sortBy: 'date_desc'
      });
      yearMap.get(year).push({
        planId: plan.id,
        planName: plan.name,
        academicYear: year,
        description: plan.description || '',
        createdAt: plan.createdAt,
        files: planFiles,
        fileCount: planFiles.length
      });
    });

    const yearFolders = Array.from(yearMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'sv'))
      .map(([academicYear, planFolders]) => {
        planFolders.sort((pA, pB) => pA.planName.localeCompare(pB.planName, 'sv'));
        const totalFiles = planFolders.reduce((sum, pf) => sum + pf.fileCount, 0);
        return {
          academicYear,
          planFolders,
          planCount: planFolders.length,
          fileCount: totalFiles
        };
      });

    return yearFolders;
  }

  /**
   * Raderar en enskild fil varifrån som helst (från Filbiblioteket eller inifrån en planering/aktivitet)
   * och städar även bort fildatan ur IndexedDB.
   */
  deleteFileEntry({ planId, attachmentId, sourceType, activityId, subActivityId }) {
    if (!this._getDb || !planId || !attachmentId) return false;
    const db = this._getDb();
    const plan = db.plans.find((p) => p.id === planId);
    if (!plan) return false;

    let removed = false;

    if (sourceType === 'plan') {
      if (Array.isArray(plan.attachments)) {
        const before = plan.attachments.length;
        plan.attachments = plan.attachments.filter((a) => a.id !== attachmentId);
        removed = plan.attachments.length !== before;
      }
    } else if (sourceType === 'activity' && activityId) {
      const act = (plan.activities || []).find((a) => a.id === activityId);
      if (act && Array.isArray(act.attachments)) {
        const before = act.attachments.length;
        act.attachments = act.attachments.filter((a) => a.id !== attachmentId);
        removed = act.attachments.length !== before;
      }
    } else if (sourceType === 'subActivity' && activityId && subActivityId) {
      const act = (plan.activities || []).find((a) => a.id === activityId);
      if (act && Array.isArray(act.subActivities)) {
        const sub = act.subActivities.find((s) => s.id === subActivityId);
        if (sub && Array.isArray(sub.attachments)) {
          const before = sub.attachments.length;
          sub.attachments = sub.attachments.filter((a) => a.id !== attachmentId);
          removed = sub.attachments.length !== before;
        }
      }
    }

    if (removed) {
      this.deleteBlobDataFromIdb(attachmentId);
      if (this._persist) this._persist();
    }
    return removed;
  }
}

// ============================================================================
// 6B. SKOLKALENDER-ADAPTER (SchoolCalendarAdapter – Läsårstider, lov & studiedagar)
// ============================================================================

class SchoolCalendarAdapter {
  constructor(getDbFn, persistFn) {
    this._getDb = getDbFn;
    this._persist = persistFn;
  }

  _makeKey(schoolId, academicYear) {
    return `${String(schoolId || '').trim()}::${String(academicYear || '2026/2027').trim()}`;
  }

  _ensureStore() {
    const db = this._getDb();
    if (!db.schoolCalendars || typeof db.schoolCalendars !== 'object') {
      db.schoolCalendars = createInitialSchoolCalendars();
    }
    return db.schoolCalendars;
  }

  getCalendar(schoolId, academicYear = '2026/2027') {
    const store = this._ensureStore();
    const key = this._makeKey(schoolId, academicYear);
    const existing = store[key];
    if (window.SchoolCalendar && window.SchoolCalendar.normalizeCalendarObject) {
      return window.SchoolCalendar.normalizeCalendarObject(
        existing,
        academicYear,
        schoolId
      );
    }
    if (existing) {
      return JSON.parse(JSON.stringify(existing));
    }
    const defaults = createInitialSchoolCalendars();
    return defaults[key] || {
      schoolId,
      academicYear,
      htStartDate: '',
      htEndDate: '',
      vtStartDate: '',
      vtEndDate: '',
      breaks: [],
      studyDays: []
    };
  }

  getCalendarForSchoolYear(schoolId, academicYear = '2026/2027') {
    return this.getCalendar(schoolId, academicYear);
  }

  saveCalendar(schoolId, academicYear, calendarData) {
    if (!schoolId || !academicYear) {
      return { ok: false, error: 'Skola eller läsår saknas.' };
    }
    const store = this._ensureStore();
    const key = this._makeKey(schoolId, academicYear);
    const normalized =
      window.SchoolCalendar && window.SchoolCalendar.normalizeCalendarObject
        ? window.SchoolCalendar.normalizeCalendarObject(
            { ...calendarData, schoolId, academicYear },
            academicYear,
            schoolId
          )
        : { ...calendarData, schoolId, academicYear };

    store[key] = normalized;
    this._persist();
    return { ok: true, calendar: JSON.parse(JSON.stringify(normalized)) };
  }

  resetCalendarToDefault(schoolId, academicYear) {
    const store = this._ensureStore();
    const key = this._makeKey(schoolId, academicYear);
    const fresh =
      window.SchoolCalendar && window.SchoolCalendar.createDefaultSchoolCalendar
        ? window.SchoolCalendar.createDefaultSchoolCalendar(academicYear, schoolId)
        : this.getCalendar(schoolId, academicYear);
    store[key] = fresh;
    this._persist();
    return { ok: true, calendar: JSON.parse(JSON.stringify(fresh)) };
  }
}

// ============================================================================
// 6C. AKTIVITETSMALLS-ADAPTER (TemplateAdapter – B3, per skola + IndexedDB)
// ============================================================================

class TemplateAdapter {
  constructor(getDbFn, persistFn, getFilesAdapterFn) {
    this._getDb = getDbFn;
    this._persist = persistFn;
    this._getFilesAdapter = getFilesAdapterFn || (() => null);
  }

  _ensureStore() {
    const db = this._getDb();
    if (!Array.isArray(db.templates)) {
      db.templates = [];
    }
    return db.templates;
  }

  getTemplatesForSchool(schoolId) {
    if (!schoolId) return [];
    const list = this._ensureStore().filter((t) => t.schoolId === schoolId);
    return list
      .map((t) => JSON.parse(JSON.stringify(t)))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'sv'));
  }

  getTemplateById(templateId) {
    if (!templateId) return null;
    const found = this._ensureStore().find((t) => t.id === templateId);
    return found ? JSON.parse(JSON.stringify(found)) : null;
  }

  /**
   * Sparar en aktivitet eller ett tema som återanvändbar mall på skolan.
   * Checklistpunkter sparas alltid som oavbockade; valfritt kan filer klonas referenssäkert.
   */
  async createTemplateFromActivity(
    schoolId,
    { name, activityData, includeAttachments = false }
  ) {
    const cleanName = String(name || '').trim();
    if (!schoolId || !cleanName || !activityData) {
      return { ok: false, error: 'Ange ett namn för mallen.' };
    }

    const nowStamp = Date.now();
    const filesAdapter = this._getFilesAdapter();
    const cloneAttSafe = async (att, idx) => {
      if (filesAdapter && filesAdapter.cloneAttachmentReferenceSafe) {
        return filesAdapter.cloneAttachmentReferenceSafe(att, idx);
      }
      return {
        ...normalizeAttachmentObject(att, idx),
        id: `att-tpl-${nowStamp}-${idx}-${Math.floor(Math.random() * 100000)}`
      };
    };

    const execWeek = Number(activityData.executionWeek) || 36;
    const planWeek = activityData.planningWeek ? Number(activityData.planningWeek) : null;
    const offsetWeeks =
      planWeek && execWeek > planWeek
        ? Math.min(12, Math.max(1, execWeek - planWeek))
        : 4;

    const clonedDirectAttachments = [];
    if (includeAttachments && !activityData.isMultiActivity) {
      const srcAtts = Array.isArray(activityData.attachments)
        ? activityData.attachments
        : [];
      for (let i = 0; i < srcAtts.length; i++) {
        clonedDirectAttachments.push(await cloneAttSafe(srcAtts[i], i));
      }
    }

    const clonedSubs = [];
    if (activityData.isMultiActivity && Array.isArray(activityData.subActivities)) {
      for (let sIdx = 0; sIdx < activityData.subActivities.length; sIdx++) {
        const sub = activityData.subActivities[sIdx];
        const subWeek = Number(sub.week) || execWeek;
        const weekOffset = Math.max(0, subWeek - execWeek);
        const subAtts = [];
        if (includeAttachments && Array.isArray(sub.attachments)) {
          for (let aIdx = 0; aIdx < sub.attachments.length; aIdx++) {
            subAtts.push(await cloneAttSafe(sub.attachments[aIdx], sIdx * 100 + aIdx));
          }
        }
        clonedSubs.push({
          id: `tpl-sub-${nowStamp}-${sIdx}`,
          title: String(sub.title || '').trim() || `Delaktivitet ${sIdx + 1}`,
          weekOffset,
          responsible: String(sub.responsible || '').trim(),
          description: String(sub.description || '').trim(),
          checklist: (sub.checklist || [])
            .filter((c) => String(c.text || '').trim().length > 0)
            .map((c, cIdx) => ({
              id: `tpl-sub-chk-${nowStamp}-${sIdx}-${cIdx}`,
              text: String(c.text || '').trim(),
              assignee: String(c.assignee || '').trim(),
              completed: false
            })),
          attachments: subAtts
        });
      }
    }

    const newTemplate = {
      id: `tpl-${nowStamp}-${Math.floor(Math.random() * 10000)}`,
      schoolId,
      name: cleanName,
      title: String(activityData.title || cleanName).trim(),
      labelId: inferActivityLabelId(activityData),
      isMultiActivity: Boolean(activityData.isMultiActivity),
      description: String(activityData.description || '').trim(),
      responsible: String(activityData.responsible || '').trim(),
      recommendedPlanningOffsetWeeks: offsetWeeks,
      lessonsLearned: String(activityData.lessonsLearned || '').trim(),
      checklist: activityData.isMultiActivity
        ? []
        : (activityData.checklist || [])
            .filter((c) => String(c.text || '').trim().length > 0)
            .map((c, cIdx) => ({
              id: `tpl-chk-${nowStamp}-${cIdx}`,
              text: String(c.text || '').trim(),
              assignee: String(c.assignee || '').trim(),
              completed: false
            })),
      subActivities: clonedSubs,
      attachments: clonedDirectAttachments,
      createdAt: new Date().toISOString()
    };

    const store = this._ensureStore();
    store.push(newTemplate);
    this._persist();
    return { ok: true, template: JSON.parse(JSON.stringify(newTemplate)) };
  }

  /**
   * Skapar ett formulärutkast utifrån vald mall (klonar ev. mallfiler referenssäkert i IndexedDB
   * och räknar ut föreslagen planeringsvecka och delaktivitetsveckor utifrån vald startvecka).
   */
  async materializeTemplateToDraft(templateId, { baseExecutionWeek, termWeeks = [] }) {
    const tpl = this.getTemplateById(templateId);
    if (!tpl) return null;

    const nowStamp = Date.now();
    const filesAdapter = this._getFilesAdapter();
    const cloneAttSafe = async (att, idx) => {
      if (filesAdapter && filesAdapter.cloneAttachmentReferenceSafe) {
        return filesAdapter.cloneAttachmentReferenceSafe(att, idx);
      }
      return {
        ...normalizeAttachmentObject(att, idx),
        id: `att-from-tpl-${nowStamp}-${idx}-${Math.floor(Math.random() * 100000)}`
      };
    };

    const firstTermWeek = termWeeks.length > 0 ? termWeeks[0].weekNumber : 1;
    const lastTermWeek =
      termWeeks.length > 0 ? termWeeks[termWeeks.length - 1].weekNumber : 52;
    const startW = Math.min(
      lastTermWeek,
      Math.max(firstTermWeek, Number(baseExecutionWeek) || firstTermWeek)
    );

    const offset = Number(tpl.recommendedPlanningOffsetWeeks) || 0;
    let suggestedPlanWeek = null;
    if (offset > 0) {
      const targetPlanW = startW - offset;
      const foundWeek = termWeeks.find((w) => w.weekNumber === targetPlanW);
      if (foundWeek) {
        suggestedPlanWeek = foundWeek.weekNumber;
      } else if (termWeeks.length > 0 && targetPlanW < firstTermWeek) {
        suggestedPlanWeek = firstTermWeek;
      }
    }

    const directAtts = [];
    for (let i = 0; i < (tpl.attachments || []).length; i++) {
      directAtts.push(await cloneAttSafe(tpl.attachments[i], i));
    }

    let maxSubWeek = startW;
    const draftSubs = [];
    if (tpl.isMultiActivity && Array.isArray(tpl.subActivities)) {
      for (let sIdx = 0; sIdx < tpl.subActivities.length; sIdx++) {
        const sub = tpl.subActivities[sIdx];
        const rawSubW = startW + (Number(sub.weekOffset) || 0);
        const clampedSubW = Math.min(lastTermWeek, Math.max(startW, rawSubW));
        if (clampedSubW > maxSubWeek) maxSubWeek = clampedSubW;

        const subAtts = [];
        for (let aIdx = 0; aIdx < (sub.attachments || []).length; aIdx++) {
          subAtts.push(await cloneAttSafe(sub.attachments[aIdx], sIdx * 100 + aIdx));
        }

        draftSubs.push({
          id: `sub-tpl-${nowStamp}-${sIdx}`,
          title: sub.title || `Delaktivitet ${sIdx + 1}`,
          week: clampedSubW,
          exactDate: '',
          responsible: sub.responsible || tpl.responsible || '',
          description: sub.description || '',
          checklist: (sub.checklist || []).map((c, cIdx) => ({
            id: `chk-sub-tpl-${nowStamp}-${sIdx}-${cIdx}`,
            text: c.text || '',
            assignee: c.assignee || '',
            completed: false
          })),
          attachments: subAtts
        });
      }
    }

    return {
      title: tpl.title || tpl.name,
      labelId: tpl.labelId || 'tradition',
      status: 'planned',
      isMultiActivity: Boolean(tpl.isMultiActivity),
      executionWeek: startW,
      endWeek: tpl.isMultiActivity ? maxSubWeek : startW,
      planningWeek: suggestedPlanWeek,
      responsible: tpl.responsible || '',
      description: tpl.description || '',
      lessonsLearned: tpl.lessonsLearned || '',
      checklist: (tpl.checklist || []).map((c, cIdx) => ({
        id: `chk-tpl-${nowStamp}-${cIdx}`,
        text: c.text || '',
        assignee: c.assignee || '',
        completed: false
      })),
      attachments: directAtts,
      subActivities: draftSubs
    };
  }

  /**
   * Tar bort en aktivitetsmall och städar upp ev. mallkopplade filer ur IndexedDB
   * (utan att påverka befintliga aktiviteter som tidigare skapats utifrån mallen).
   */
  deleteTemplate(templateId) {
    if (!templateId) return false;
    const db = this._getDb();
    if (!Array.isArray(db.templates)) return false;

    const target = db.templates.find((t) => t.id === templateId);
    if (!target) return false;

    const filesAdapter = this._getFilesAdapter();
    if (filesAdapter && filesAdapter.cleanupAttachmentsFromIdb) {
      const toCleanup = [...(target.attachments || [])];
      if (Array.isArray(target.subActivities)) {
        target.subActivities.forEach((sub) => {
          if (Array.isArray(sub.attachments)) toCleanup.push(...sub.attachments);
        });
      }
      if (toCleanup.length > 0) {
        filesAdapter.cleanupAttachmentsFromIdb(toCleanup);
      }
    }

    db.templates = db.templates.filter((t) => t.id !== templateId);
    this._persist();
    return true;
  }
}

// ============================================================================
// 7. HUVUDFASAD (PlanningDataService)
// ============================================================================

class PlanningDataService {
  constructor(driver) {
    this.driver = driver;
    this.db = this.driver.readDatabase();

    const getDb = () => this.db;
    const persist = () => this.driver.writeDatabase(this.db);

    this.files = new FileStorageAdapter(getDb, persist);
    this.auth = new AuthAdapter(getDb);
    this.schools = new SchoolAdapter(getDb, persist, this.auth);
    this.plans = new PlanAdapter(getDb, persist, () => this.files);
    this.activities = new ActivityAdapter(getDb, persist, () => this.files);
    this.calendar = new SchoolCalendarAdapter(getDb, persist);
    this.templates = new TemplateAdapter(getDb, persist, () => this.files);

    this.MAX_PLANS_PER_ACADEMIC_YEAR = MAX_PLANS_PER_ACADEMIC_YEAR;
    this.ADMIN_SECURITY_CONFIG = ADMIN_SECURITY_CONFIG;
    this.ACTIVITY_LABELS = ACTIVITY_LABELS;
    this.getActivityLabelById = getActivityLabelById;
    this.ACTIVITY_STATUSES = ACTIVITY_STATUSES;
    this.getActivityStatusById = getActivityStatusById;
  }

  resetToSeedData() {
    this.db = getInitialSeedDatabase();
    this.db.migratedAttachmentsV2 = true;
    this.db.migratedFileLibraryV3 = true;
    this.db.migratedLabelsV4 = true;
    this.db.migratedBeaverStage1V5 = true;
    this.db.migratedBeaverStage2V6 = true;
    this.driver.writeDatabase(this.db);
    return this.db;
  }
}

window.DataService = new PlanningDataService(new LocalStorageDriver(STORAGE_KEY));
