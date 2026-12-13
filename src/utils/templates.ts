import {
  CaseField,
  CaseState,
  DOC_TYPE_LABELS,
  DocType,
  LANGUAGE_OPTIONS_BY_CODE,
  LanguageCode,
} from '../types';
import {
  OFFICE_ROUTING_TABLE,
  detectDocTypeFromRoutingTable,
} from '../data/officeRouting';

const RETRY_SPOKEN_BY_LANG: Record<LanguageCode, string> = {
  hi: 'माफ़ कीजिए, मैं ठीक से सुन नहीं पाई, कृपया फिर से बोलिए।',
  en: "Sorry, I couldn't hear that clearly, please say it again.",
  ta: 'மன்னிக்கவும், என்னால் தெளிவாகக் கேட்க முடியவில்லை, தயவுசெய்து மீண்டும் சொல்லுங்கள்.',
  bn: 'দুঃখিত, আমি স্পষ্টভাবে শুনতে পাইনি, অনুগ্রহ করে আবার বলুন।',
  te: 'క్షమించండి, నాకు స్పష్టంగా వినిపించలేదు, దయచేసి మళ్ళీ చెప్పండి.',
  mr: 'माफ करा, मला नीट ऐकू आले नाही, कृपया पुन्हा सांगा.',
};

export function getRetrySpokenMessage(selectedLanguages: LanguageCode[]): {
  text: string;
  lang: string;
} {
  const primary: LanguageCode = selectedLanguages[0] || 'hi';
  const bcp47 = LANGUAGE_OPTIONS_BY_CODE.get(primary)?.bcp47 || 'hi-IN';
  return {
    text: RETRY_SPOKEN_BY_LANG[primary] || RETRY_SPOKEN_BY_LANG.en,
    lang: bcp47,
  };
}

export interface TemplateOption {
  docType: DocType;
  label: string;
}

export const TEMPLATE_FALLBACK_OPTIONS: TemplateOption[] = [
  { docType: 'pension_complaint', label: 'Pension Complaint' },
  { docType: 'rti_application', label: 'RTI Application' },
  { docType: 'ration_card_request', label: 'Ration Card' },
  { docType: 'public_grievance', label: 'Public Grievance' },
];

export function detectDocTypeFromText(text: string): DocType {
  return detectDocTypeFromRoutingTable(text);
}

function findField(
  fields: CaseField[],
  pattern: RegExp,
  placeholder: string
): string {
  const match = fields.find(
    (f) =>
      pattern.test(f.label.trim()) &&
      f.value.trim().length > 0 &&
      !/^\[.*\]$/.test(f.value.trim())
  );
  return match ? match.value.trim() : placeholder;
}

function buildAddressParts(fields: CaseField[]): {
  fullAddress: string;
  placeLine: string;
} {
  const village = findField(fields, /^(village|ward|गाँव)/i, '');
  const block = findField(fields, /^(block|tehsil|ब्लॉक|तहसील)/i, '');
  const district = findField(fields, /^(district|जिला)/i, '');
  const state = findField(fields, /^(state|राज्य)/i, '');
  const location = findField(fields, /^(location|address|place|पता)/i, '');

  const structured = [
    village ? `Village ${village}` : '',
    block ? `Block ${block}` : '',
    district ? `District ${district}` : '',
    state,
  ].filter(Boolean);

  if (structured.length > 0) {
    return {
      fullAddress: structured.join(', '),
      placeLine: [village, block, district].filter(Boolean).join(', ') || '[Place]',
    };
  }

  if (location) {
    return {
      fullAddress: location,
      placeLine: location,
    };
  }

  return {
    fullAddress: '[Village/Ward, Block/Tehsil, District, State]',
    placeLine: '[Village/Town, District]',
  };
}

export function buildTemplateLetter(
  docType: DocType,
  authority: string,
  fields: CaseField[],
  todayDate: string
): string {
  const name = findField(
    fields,
    /^(applicant\s*)?(full\s*)?(name|citizen|petitioner|नाम)$/i,
    '[Applicant Name]'
  );
  const { fullAddress, placeLine } = buildAddressParts(fields);
  const issue = findField(
    fields,
    /^(issue|problem|grievance|complaint|subject|matter|details|information)/i,
    '[Briefly describe the problem and relief needed]'
  );

  switch (docType) {
    case 'rti_application': {
      const dept = findField(fields, /department|office|ministry/i, '[Department / Office]');
      const info = findField(
        fields,
        /information|question|record|issue|problem|subject/i,
        '[Specify exact records, dates, or action-taken status requested]'
      );
      return `To,
The ${authority}

Subject: Application seeking information under Section 6(1) of the Right to Information Act, 2005

Respected Sir/Madam,

I, ${name}, citizen of India residing at ${fullAddress}, respectfully submit this application under Section 6(1) of the Right to Information Act, 2005 regarding ${dept}:

1. Information Requested: ${info}
2. Please provide certified copies of all relevant orders, sanction records, and current status notes on file.
3. Please provide the name and designation of the officer responsible for taking action on this matter.

Kindly furnish the above point-wise information within 30 days as mandated under Section 7(1) of the RTI Act, 2005. I am enclosing the prescribed fee of [Rs. 10 IPO / Court Fee Stamp]. (If applicable: I belong to the Below Poverty Line (BPL) category and am exempted from fee payment under Section 7(5) of the RTI Act, 2005.)

Enclosures:
1. [Rs. 10 IPO / Court Fee Stamp] or [Copy of BPL Card for Section 7(5) fee exemption]

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'pension_complaint': {
      const pensionId = findField(
        fields,
        /pension\s*id|ppo|scheme\s*id|beneficiary/i,
        '[Pension ID]'
      );
      const lastPaid = findField(
        fields,
        /last\s*paid|last\s*payment|since|stopped|month/i,
        '[Last payment month]'
      );
      return `To,
The ${authority}

Subject: Complaint regarding non-receipt / stoppage of Social Security Pension (ID: ${pensionId})

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit the following grievance for your urgent kind consideration:

1. I am a beneficiary under the Social Security Pension scheme bearing Pension ID ${pensionId}.
2. My monthly pension has not been credited since ${lastPaid}.
3. Details of hardship and prior attempts: ${issue}.

I therefore earnestly request your good office to kindly verify my pension account (${pensionId}), clear any administrative or bank verification hold, and release all pending pension arrears along with regular monthly disbursement at the earliest.

Enclosures:
1. Copy of Pension Sanction / Passbook (${pensionId})
2. Copy of Bank Passbook showing last payment (${lastPaid})

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'ration_card_request': {
      const cardRef = findField(
        fields,
        /ration\s*card|card\s*number|application/i,
        '[Ration Card / Application Number]'
      );
      return `To,
The ${authority}

Subject: Application regarding Ration Card (${cardRef}) — issuance / correction / grain entitlement

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit the following request:

1. Ration Card / Application Reference: ${cardRef}.
2. Details of issue: ${issue}.
3. Prior attempts: [Mention visits to ration shop / block supply office, if any].

I kindly request your good office to inspect my Ration Card record (${cardRef}), complete any pending verification or update, and ensure regular monthly food grain supply to my household.

Enclosures:
1. Copy of Ration Card / Application Receipt (${cardRef})
2. Copy of Residence Proof

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'land_record_correction': {
      const landRef = findField(
        fields,
        /khata|khasra|survey|plot|patta|land/i,
        '[Khata / Khasra / Survey Number]'
      );
      return `To,
The ${authority}

Subject: Application for correction / mutation in Land Record (${landRef})

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit this application regarding my land parcel (${landRef}):

1. Land Reference: ${landRef}.
2. Correction / Issue details: ${issue}.
3. Prior attempts: [Mention earlier applications or visits to Tehsil / Patwari office, if any].

I humbly request your good office to verify the revenue records for ${landRef} and carry out the necessary correction / mutation at the earliest.

Enclosures:
1. Copy of existing Jamabandi / Khatauni / Patta (${landRef})
2. Copy of supporting Deed / Revenue Receipt

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'wage_complaint': {
      const jobCard = findField(
        fields,
        /job\s*card|work|employer|muster/i,
        '[MGNREGA Job Card / Work Reference]'
      );
      return `To,
The ${authority}

Subject: Complaint regarding non-payment of pending wages (${jobCard})

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit the following complaint regarding unpaid wages:

1. Job Card / Work Reference: ${jobCard}.
2. Details of unpaid work: ${issue}.
3. Prior attempts: [Mention follow-ups with Panchayat / Rozgar Sevak / employer, if any].

I earnestly request your office to verify the muster roll / work attendance record for ${jobCard} and release my pending wages along with applicable delay compensation immediately.

Enclosures:
1. Copy of Job Card / Work Acknowledgement (${jobCard})
2. Copy of Bank Passbook (relevant pages)

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'police_complaint': {
      const incidentDate = findField(
        fields,
        /incident\s*date|date|when|since/i,
        '[Date of Incident]'
      );
      return `To,
The ${authority}

Subject: Formal complaint regarding incident dated ${incidentDate}

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit this complaint for necessary inquiry and lawful action:

1. Date of Incident: ${incidentDate}.
2. Facts of the Incident: ${issue}.
3. Location / Witnesses (if any): [Location of incident / Witness names, if any].

I kindly request you to register my complaint, provide an acknowledgement receipt, conduct a fair inquiry, and take appropriate action as per law.

Enclosures:
1. Copy of supporting documents / photographs (if any)

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'consumer_complaint': {
      const billRef = findField(
        fields,
        /company|seller|shop|bill|invoice|order|receipt/i,
        '[Company / Bill Reference]'
      );
      return `To,
The ${authority}

Subject: Consumer Complaint regarding deficiency in service / product (${billRef})

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit this consumer complaint:

1. Company / Bill Reference: ${billRef}.
2. Grievance Details: ${issue}.
3. Prior attempts: [Mention customer care calls / emails / shop visits, if any].

I request prompt redressal, full refund or replacement as applicable, and a written confirmation of resolution.

Enclosures:
1. Copy of Invoice / Receipt (${billRef})

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'bank_complaint': {
      const bankRef = findField(
        fields,
        /bank|branch|account\s*last|ifsc/i,
        '[Bank & Branch Name]'
      );
      return `To,
The ${authority}

Subject: Complaint regarding banking / account service issue (${bankRef})

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, am a customer of ${bankRef} (Account ending with [Last 4 digits]) and respectfully submit the following complaint:

1. Bank & Branch: ${bankRef}.
2. Issue Details: ${issue}.
3. Prior visits: [Mention earlier branch visits or complaint reference, if any].

I kindly request you to examine my account record urgently, resolve the issue, and provide a written update on the action taken.

Enclosures:
1. Copy of Bank Passbook / Transaction Slip (without sensitive credentials)

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'scholarship_appeal': {
      const schId = findField(
        fields,
        /scholarship|application\s*id|registration|school|college/i,
        '[Scholarship Application ID / Institution]'
      );
      return `To,
The ${authority}

Subject: Appeal regarding pending Scholarship disbursement (${schId})

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit this appeal regarding my pending student scholarship:

1. Scholarship ID / Institution: ${schId}.
2. Details of Delay / Issue: ${issue}.
3. Prior verification steps completed: [Mention school/college verification date, if any].

I humbly request your good office to verify my scholarship application (${schId}) and disburse the pending scholarship amount at the earliest so my studies are not disrupted.

Enclosures:
1. Copy of Scholarship Application Form (${schId})
2. Copy of Student ID / Bonafide Certificate

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'health_service_complaint': {
      const hospital = findField(
        fields,
        /hospital|clinic|phc|chc|centre|center/i,
        '[Hospital / Health Centre Name]'
      );
      return `To,
The ${authority}

Subject: Complaint regarding public health / medical service at ${hospital}

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully bring the following public health grievance to your urgent notice:

1. Hospital / Health Centre: ${hospital}.
2. Details of Issue: ${issue}.
3. Date of visit / OPD Reference: [Date of visit / OPD slip number, if any].

I kindly request your good office to inquire into the matter at ${hospital}, ensure proper medical treatment and availability of essential medicines, and inform me of the action taken.

Enclosures:
1. Copy of OPD Slip / Medical Record (if any)

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }

    case 'public_grievance':
    case 'other_application':
    default: {
      const docLabel = DOC_TYPE_LABELS[docType] || 'Public Grievance';
      return `To,
The ${authority}

Subject: ${docLabel} regarding ${issue.slice(0, 90)}

Respected Sir/Madam,

I, ${name}, resident of ${fullAddress}, respectfully submit the following representation for your urgent kind consideration:

1. Details of Problem: ${issue}.
2. Prior Attempts: [Mention earlier applications or office visits made, if any].
3. Impact: This unresolved issue is causing ongoing hardship to me and local residents.

I therefore humbly request your good office to direct the concerned department to inspect the matter and resolve this grievance at the earliest.

Enclosures:
1. Copy of relevant supporting documents (if any)

Place: ${placeLine}
Date: ${todayDate}

Yours faithfully,

${name}
${fullAddress}
Mobile: [Mobile number]
[Signature / Thumb impression]`;
    }
  }
}

export function buildTemplateFallbackCase(
  docType: DocType,
  userStatement: string,
  selectedLanguages: LanguageCode[],
  todayDate: string,
  existingFields: CaseField[] = []
): { caseState: CaseState; assistantReply: string } {
  const rule = OFFICE_ROUTING_TABLE[docType] || OFFICE_ROUTING_TABLE.public_grievance;
  const primaryLang: LanguageCode = selectedLanguages[0] || 'hi';
  const replyLang = LANGUAGE_OPTIONS_BY_CODE.get(primaryLang)?.bcp47 || 'hi-IN';
  const cleanStatement = userStatement.trim();

  const fields: CaseField[] = [...existingFields];
  if (
    cleanStatement &&
    !fields.some((f) => /issue|problem|information|details/i.test(f.label))
  ) {
    fields.push({
      label: docType === 'rti_application' ? 'Information Requested' : 'Problem Details',
      value: cleanStatement.slice(0, 180),
    });
  }

  const missingSpecs = rule.requiredFields.filter(
    (req) =>
      !fields.some(
        (f) =>
          req.labelPattern.test(f.label.trim()) &&
          f.value.trim().length > 0 &&
          !/^\[.*\]$/.test(f.value.trim())
      )
  );
  const missing = missingSpecs.map((m) => m.label);
  const ready = missing.length === 0;

  const district = fields.find((f) => /^(district|जिला)$/i.test(f.label.trim()))?.value;
  const authority = district ? `${rule.officeTitle}, ${district}` : rule.officeTitle;
  const letter = buildTemplateLetter(docType, authority, fields, todayDate);

  const nextQuestion = missingSpecs[0]?.questions[primaryLang] || missingSpecs[0]?.questions.en;
  const docLabel = DOC_TYPE_LABELS[docType];

  const summarySpoken = ready
    ? primaryLang === 'hi'
      ? `मैंने ${authority} के नाम आपकी ${docLabel} अर्ज़ी तैयार कर दी है। अब आप इसे सुन सकते हैं, डाउनलोड कर सकते हैं या WhatsApp पर भेज सकते हैं।`
      : `Your ${docLabel} addressed to ${authority} is ready. You can listen to it, download PDF, or share on WhatsApp.`
    : primaryLang === 'hi'
      ? `मैंने ${authority} के नाम आपकी ${docLabel} अर्ज़ी शुरू कर दी है। ${nextQuestion}`
      : `I have started your ${docLabel} to ${authority}. ${nextQuestion}`;

  const assistantReply = ready
    ? summarySpoken
    : nextQuestion ||
      (primaryLang === 'hi'
        ? `मैंने ${docLabel} का प्रारूप बना दिया है। कृपया छूटी हुई जानकारी बताइए।`
        : `I have drafted your ${docLabel} from the offline template. Please share the remaining detail.`);

  return {
    assistantReply,
    caseState: {
      doc_type: docType,
      authority,
      fields,
      missing,
      ready,
      letter,
      summary_spoken: summarySpoken,
      reply_language: replyLang,
      letterSource: 'template',
      officeReason: rule.officeReason,
    },
  };
}
