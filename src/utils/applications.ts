import {
  CaseField,
  CaseState,
  DOC_TYPE_LABELS,
  DocType,
  SavedApplication,
} from '../types';

export const APPLICATIONS_STORAGE_KEY = 'arzi_applications_v1';
export const FOLLOW_UP_THRESHOLD_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatIndianDate(date: Date): string {
  const day = date.getDate();
  const month = MONTH_NAMES[date.getMonth()];
  const year = date.getFullYear();
  if (Number.isFinite(day) && month && Number.isFinite(year)) {
    return `${day} ${month} ${year}`;
  }
  return date.toISOString().slice(0, 10);
}

function isValidDocType(value: unknown): value is DocType {
  return typeof value === 'string' && value in DOC_TYPE_LABELS;
}

export function loadApplications(): SavedApplication[] {
  try {
    const raw = window.localStorage.getItem(APPLICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedApplication =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.authority === 'string' &&
          typeof item.letter === 'string' &&
          typeof item.submittedAt === 'string' &&
          isValidDocType(item.doc_type)
      )
      .map((item) => ({
        ...item,
        dateLabel:
          typeof item.dateLabel === 'string' && item.dateLabel
            ? item.dateLabel
            : formatIndianDate(new Date(item.submittedAt)),
        status:
          item.status === 'Follow-up drafted' ? 'Follow-up drafted' : 'Submitted',
        summary_spoken:
          typeof item.summary_spoken === 'string' ? item.summary_spoken : '',
        reply_language:
          typeof item.reply_language === 'string' && item.reply_language
            ? item.reply_language
            : 'hi-IN',
        fields: Array.isArray(item.fields)
          ? item.fields.filter(
              (f): f is CaseField =>
                Boolean(f) &&
                typeof f.label === 'string' &&
                typeof f.value === 'string'
            )
          : [],
        isDemo: Boolean(item.isDemo),
        followUpStage:
          typeof item.followUpStage === 'number' ? item.followUpStage : 0,
      }));
  } catch {
    return [];
  }
}

export function saveApplications(list: SavedApplication[]): void {
  try {
    window.localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function daysSinceSubmitted(
  app: SavedApplication,
  nowMs = Date.now()
): number {
  const submittedMs = new Date(app.submittedAt).getTime();
  if (!Number.isFinite(submittedMs)) return 0;
  return Math.max(0, Math.floor((nowMs - submittedMs) / MS_PER_DAY));
}

export function upsertSubmittedApplication(
  existing: SavedApplication[],
  caseState: CaseState,
  isDemo: boolean
): { list: SavedApplication[]; saved: SavedApplication } {
  const now = new Date();
  const normalizedLetter = caseState.letter.trim();
  const duplicateIndex = existing.findIndex(
    (item) =>
      item.letter.trim() === normalizedLetter &&
      item.authority === caseState.authority
  );

  if (duplicateIndex !== -1) {
    const prev = existing[duplicateIndex];
    const updated: SavedApplication = {
      ...prev,
      doc_type: caseState.doc_type,
      authority: caseState.authority,
      fields: caseState.fields,
      summary_spoken: caseState.summary_spoken,
      reply_language: caseState.reply_language || 'hi-IN',
      isDemo: prev.isDemo || isDemo,
    };
    const nextList = [
      updated,
      ...existing.filter((_, idx) => idx !== duplicateIndex),
    ];
    return { list: nextList, saved: updated };
  }

  const saved: SavedApplication = {
    id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    doc_type: caseState.doc_type,
    authority: caseState.authority || 'Concerned Government Authority',
    submittedAt: now.toISOString(),
    dateLabel: formatIndianDate(now),
    status: 'Submitted',
    letter: caseState.letter,
    summary_spoken: caseState.summary_spoken,
    reply_language: caseState.reply_language || 'hi-IN',
    fields: caseState.fields,
    isDemo,
    followUpStage: 0,
  };

  return {
    list: [saved, ...existing].slice(0, 50),
    saved,
  };
}

export function simulateThirtyDaysElapsed(
  existing: SavedApplication[],
  nowMs = Date.now()
): SavedApplication[] {
  const thirtyOneDaysAgo = new Date(nowMs - 31 * MS_PER_DAY);
  const backdatedIso = thirtyOneDaysAgo.toISOString();
  const backdatedLabel = formatIndianDate(thirtyOneDaysAgo);

  return existing.map((item) => {
    if (daysSinceSubmitted(item, nowMs) >= FOLLOW_UP_THRESHOLD_DAYS) {
      return item;
    }
    return {
      ...item,
      submittedAt: backdatedIso,
      dateLabel: backdatedLabel,
    };
  });
}

function extractLocationSuffix(authority: string, fields: CaseField[]): string {
  const parts = authority
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1) {
    return parts.slice(1).join(', ');
  }
  const district = fields.find((f) => /district|जिला/i.test(f.label))?.value;
  const state = fields.find((f) => /state|राज्य/i.test(f.label))?.value;
  return [district, state].filter(Boolean).join(', ');
}

export function getNextHigherOfficer(
  authority: string,
  docType: DocType,
  fields: CaseField[] = []
): string {
  const loc = extractLocationSuffix(authority, fields);
  const withLoc = (title: string) => (loc ? `${title}, ${loc}` : title);

  if (docType === 'rti_application') {
    if (/first appellate authority/i.test(authority)) {
      return withLoc('State Information Commission');
    }
    const baseOffice = authority
      .replace(/^the\s+/i, '')
      .replace(/public information officer\s*(\(pio\))?/i, '')
      .replace(/^[\s,-]+/, '')
      .trim();
    return baseOffice
      ? `First Appellate Authority, Office of ${baseOffice}`
      : withLoc('First Appellate Authority');
  }

  const lower = authority.toLowerCase();
  if (lower.includes('collector') || lower.includes('district magistrate')) {
    return withLoc('Divisional Commissioner');
  }
  if (
    lower.includes('social welfare') ||
    lower.includes('sdm') ||
    lower.includes('sub-divisional') ||
    lower.includes('tehsildar') ||
    lower.includes('food') ||
    lower.includes('supply') ||
    lower.includes('health') ||
    lower.includes('medical') ||
    lower.includes('labour') ||
    lower.includes('education')
  ) {
    return withLoc('District Magistrate / Collector');
  }
  if (lower.includes('block') || lower.includes('bdo') || lower.includes('panchayat')) {
    return withLoc('Sub-Divisional Magistrate (SDM)');
  }
  if (lower.includes('police') || lower.includes('sho') || lower.includes('station house')) {
    return withLoc('Superintendent of Police');
  }
  if (lower.includes('bank') || lower.includes('branch manager')) {
    return withLoc('Regional Manager / RBI Banking Ombudsman');
  }
  return withLoc('District Magistrate / Next Higher Supervising Officer');
}

export function buildFollowUpUserPrompt(
  app: SavedApplication,
  todayDate: string
): string {
  const nextOfficer = getNextHigherOfficer(
    app.authority,
    app.doc_type,
    app.fields
  );
  const docLabel = DOC_TYPE_LABELS[app.doc_type] || 'application';

  if (app.doc_type === 'rti_application') {
    return `I submitted my RTI application to ${app.authority} on ${app.dateLabel}, and more than 30 days have passed with no reply. Please write my First Appeal under Section 19(1) of the RTI Act, 2005 addressed to ${nextOfficer} (dated ${todayDate}), referencing my original RTI application below:\n\n${app.letter}`;
  }

  return `I submitted my ${docLabel} to ${app.authority} on ${app.dateLabel}, and more than 30 days have passed with no reply or action. Please write a formal reminder and escalation letter addressed to the next higher officer (${nextOfficer}, dated ${todayDate}), citing my earlier application below:\n\n${app.letter}`;
}

function getFieldValue(fields: CaseField[], pattern: RegExp, fallback: string): string {
  const found = fields.find((f) => pattern.test(f.label));
  return found && found.value.trim() ? found.value.trim() : fallback;
}

export function buildOfflineFollowUp(
  app: SavedApplication,
  todayDate: string
): { caseState: CaseState; userText: string; assistantReply: string } {
  const nextOfficer = getNextHigherOfficer(
    app.authority,
    app.doc_type,
    app.fields
  );
  const name = getFieldValue(app.fields, /\b(name|applicant|petitioner)\b/i, '[Applicant Name]');
  const village = getFieldValue(app.fields, /village|ward|address/i, '');
  const block = getFieldValue(app.fields, /block|tehsil/i, '');
  const district = getFieldValue(app.fields, /district/i, '');
  const state = getFieldValue(app.fields, /state/i, '');
  const idField = app.fields.find((f) =>
    /id|number|card|account|reference/i.test(f.label)
  );
  const issue = getFieldValue(
    app.fields,
    /issue|problem|subject|matter/i,
    `${DOC_TYPE_LABELS[app.doc_type]} pending without reply`
  );

  const addressParts = [
    village ? `Village ${village}` : '',
    block ? `Block ${block}` : '',
    district ? `District ${district}` : '',
    state,
  ].filter(Boolean);
  const fullAddress =
    addressParts.length > 0 ? addressParts.join(', ') : '[Complete Address]';
  const placeLine = [village, block, district].filter(Boolean).join(', ') || '[Place]';
  const refLine = idField ? `${idField.label}: ${idField.value}` : '';

  const isRti = app.doc_type === 'rti_application';
  const replyLang = app.reply_language || 'hi-IN';

  if (isRti) {
    const letter = `To,
The ${nextOfficer}

Subject: First Appeal under Section 19(1) of the Right to Information Act, 2005 — No reply received within 30 days to RTI application dated ${app.dateLabel}

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, hereby prefer this First Appeal under Section 19(1) of the Right to Information Act, 2005 against the deemed refusal / failure of the Public Information Officer (${app.authority}) to furnish information within the statutory period of 30 days.

1. Original RTI Application: Submitted on ${app.dateLabel} to ${app.authority}${refLine ? ` (${refLine})` : ''}.
2. Subject Matter: ${issue}.
3. Lapse of Statutory Time Limit: More than 30 days have elapsed since the submission of my RTI application, yet no reply or information has been provided to me as mandated under Section 7(1) of the RTI Act, 2005.
4. Relief Sought:
   a) Kindly direct the concerned Public Information Officer (${app.authority}) to furnish the complete point-wise information sought in my original RTI application dated ${app.dateLabel} immediately.
   b) Under Section 7(6) of the RTI Act, 2005, since the information was not provided within 30 days, kindly direct that the information be supplied free of charge.
   c) Kindly inform me of the date and time if a personal hearing is scheduled.

Enclosures:
1. Copy of original RTI application dated ${app.dateLabel}
2. Copy of submission receipt / postal tracking proof [Receipt number]

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;

    const summarySpoken = replyLang.startsWith('hi')
      ? `30 दिन बीत जाने के बाद भी आरटीआई का जवाब न मिलने पर मैंने ${nextOfficer} के नाम धारा 19(1) के तहत आपकी प्रथम अपील तैयार कर दी है। इसमें बिना शुल्क पूरी जानकारी तुरंत देने का अनुरोध है।`
      : `I have prepared your First Appeal under Section 19(1) of the RTI Act addressed to ${nextOfficer}, requesting immediate free-of-cost information since 30 days have passed without a reply.`;

    const assistantReply = replyLang.startsWith('hi')
      ? `30 दिन बीत जाने पर मैंने आरटीआई अधिनियम की धारा 19(1) के तहत ${nextOfficer} के नाम आपकी प्रथम अपील तैयार कर दी है। आप इसे सुन सकते हैं, कोई बदलाव बोलकर ठीक कर सकते हैं, या डाउनलोड करके भेज सकते हैं।`
      : `Since 30 days have passed with no reply, I have drafted your First Appeal under Section 19(1) of the RTI Act to ${nextOfficer}. You can listen to it, edit any detail by voice, or download and share it.`;

    return {
      userText: `No reply after 30 days to my RTI dated ${app.dateLabel}. Please write a First Appeal under Section 19(1).`,
      assistantReply,
      caseState: {
        doc_type: 'rti_application',
        authority: nextOfficer,
        fields: [
          ...app.fields.filter((f) => !/stage|follow-up|original date/i.test(f.label)),
          { label: 'Follow-up Stage', value: 'RTI First Appeal — Section 19(1)' },
          { label: 'Original RTI Date', value: app.dateLabel },
          { label: 'Original Authority', value: app.authority },
        ],
        missing: [],
        ready: true,
        letter,
        summary_spoken: summarySpoken,
        reply_language: replyLang,
        letterSource: 'template',
        officeReason:
          '30-day RTI First Appeal under Section 19(1) is escalated to the First Appellate Authority.',
      },
    };
  }

  const docLabel = DOC_TYPE_LABELS[app.doc_type] || 'Application';
  const letter = `To,
The ${nextOfficer}

Subject: Urgent Reminder & Escalation — No action / reply after 30 days on ${docLabel} dated ${app.dateLabel}${refLine ? ` (${refLine})` : ''}

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit this reminder and escalation letter seeking your urgent intervention regarding my pending grievance:

1. Earlier Application: On ${app.dateLabel}, I submitted a formal ${docLabel} to ${app.authority}${refLine ? ` regarding ${refLine}` : ''}.
2. Grievance Summary: ${issue}.
3. No Action After 30 Days: More than 30 days have passed since I submitted my application, yet I have received neither a resolution nor any written status update from ${app.authority}.
4. Continuing Hardship: This prolonged administrative delay is causing severe and avoidable hardship to me and my family.

I therefore humbly request your good office to kindly intervene, call for an immediate action-taken report from ${app.authority}, and ensure urgent resolution of my pending ${docLabel.toLowerCase()} at the earliest.

Enclosures:
1. Copy of earlier ${docLabel} submitted on ${app.dateLabel}
2. Copy of receipt / acknowledgement [Receipt or Diary number]

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;

  const summarySpoken = replyLang.startsWith('hi')
    ? `30 दिन बीत जाने के बाद भी जवाब न मिलने पर मैंने उच्च अधिकारी ${nextOfficer} के नाम आपका स्मरण पत्र तैयार कर दिया है। इसमें ${app.dateLabel} की पिछली अर्ज़ी पर तुरंत कार्रवाई की मांग की गई है।`
    : `I have prepared a reminder and escalation letter to the next higher officer, ${nextOfficer}, citing your ${docLabel} submitted on ${app.dateLabel} and requesting urgent action.`;

  const assistantReply = replyLang.startsWith('hi')
    ? `30 दिन बाद भी कार्रवाई न होने पर मैंने उच्च अधिकारी ${nextOfficer} के नाम आपका रिमाइंडर पत्र तैयार कर दिया है। आप इसे सुन सकते हैं, बोलकर बदल सकते हैं, या PDF डाउनलोड कर सकते हैं।`
    : `Since 30 days have passed without a reply, I have drafted a reminder letter to the next higher officer, ${nextOfficer}. You can listen to it, edit any detail by voice, or download it.`;

  return {
    userText: `No reply after 30 days to my ${docLabel} dated ${app.dateLabel} to ${app.authority}. Please write a reminder to the next higher officer.`,
    assistantReply,
    caseState: {
      doc_type: app.doc_type,
      authority: nextOfficer,
      fields: [
        ...app.fields.filter((f) => !/stage|follow-up|original date|previous office/i.test(f.label)),
        { label: 'Follow-up Stage', value: '30-Day Reminder / Escalation' },
        { label: 'Original Date', value: app.dateLabel },
        { label: 'Previous Office', value: app.authority },
      ],
      missing: [],
      ready: true,
      letter,
      summary_spoken: summarySpoken,
      reply_language: replyLang,
      letterSource: 'template',
      officeReason:
        '30-day unanswered grievance is escalated to the next higher supervising officer.',
    },
  };
}
