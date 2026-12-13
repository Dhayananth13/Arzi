import {
  CaseField,
  CaseState,
  DOC_TYPE_LABELS,
  DocType,
  LANGUAGE_OPTIONS_BY_CODE,
  LanguageCode,
  LetterSource,
} from '../types';
import {
  OFFICE_ROUTING_TABLE,
  RequiredFieldSpec,
  detectDocTypeFromRoutingTable,
} from '../data/officeRouting';
import { buildTemplateLetter } from './templates';

const PLACEHOLDER_OR_EMPTY_REGEX =
  /^(\[.*\]|unknown|n\/a|na|none|not\s+(provided|given|mentioned|available|known)|—|-)$/i;

export function isFilledFieldValue(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && !PLACEHOLDER_OR_EMPTY_REGEX.test(trimmed);
}

const MONTH_NAME_REGEX =
  /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)\b/i;

export interface SelfCorrectionPair {
  oldValue: string;
  newValue: string;
}

/**
 * Detects explicit user self-corrections such as:
 * - "no, not July, it was June"
 * - "not July, June"
 * - "change July to June"
 * - "instead of July it is June"
 * - "नहीं जुलाई नहीं, जून था"
 */
export function extractSelfCorrections(utterance: string): SelfCorrectionPair[] {
  const text = utterance.trim();
  if (!text) return [];

  const patterns: RegExp[] = [
    /(?:no,?\s*)?not\s+([^,.;!?]+?)[,\s]+(?:it\s+(?:was|is)|actually(?:\s+it\s+(?:was|is))?|make\s+it|use|write)\s+([^,.;!?]+)/i,
    /(?:change|correct|update|replace)\s+(?:the\s+)?([^,.;!?]+?)\s+(?:to|with)\s+([^,.;!?]+)/i,
    /instead\s+of\s+([^,.;!?]+?)[,\s]+(?:it\s+(?:was|is)|use|write|put)?\s*([^,.;!?]+)/i,
    /(?:no,?\s+)not\s+([^,.;!?]+?),\s*([^,.;!?]+)/i,
    /(?:नहीं,?\s*)?([^,।!?]+?)\s+नहीं[,\s]+([^,।!?]+?)(?:\s+(?:था|थी|है|होगा|करो|कर\s+दीजिए))?$/i,
    /([^,।!?]+?)\s+की\s+जगह\s+([^,।!?]+?)(?:\s+(?:था|थी|है|करो|लिखिए))?$/i,
  ];

  const pairs: SelfCorrectionPair[] = [];
  for (const re of patterns) {
    const match = text.match(re);
    if (match && match[1] && match[2]) {
      const oldValue = match[1].trim().replace(/^["']|["']$/g, '');
      const newValue = match[2].trim().replace(/^["']|["']$/g, '').replace(/[.।!?]+$/, '');
      if (
        oldValue.length > 0 &&
        newValue.length > 0 &&
        oldValue.toLowerCase() !== newValue.toLowerCase()
      ) {
        pairs.push({ oldValue, newValue });
        break;
      }
    }
  }
  return pairs;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function canonicalFieldKey(label: string, docType: DocType): string {
  const trimmed = label.trim();
  const rule = OFFICE_ROUTING_TABLE[docType];
  if (rule) {
    for (const req of rule.requiredFields) {
      if (req.labelPattern.test(trimmed)) {
        // Preserve distinct Village/Block/District/State sub-labels under location
        if (
          req.key === 'location' &&
          /^(village|ward|block|tehsil|district|state|गाँव|ब्लॉक|जिला|राज्य)$/i.test(trimmed)
        ) {
          return `loc:${trimmed.toLowerCase()}`;
        }
        return req.key;
      }
    }
  }
  return trimmed.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '_');
}

export function applySelfCorrectionsToFields(
  fields: CaseField[],
  corrections: SelfCorrectionPair[]
): CaseField[] {
  if (corrections.length === 0) return fields;
  const next = fields.map((f) => ({ ...f }));

  for (const { oldValue, newValue } of corrections) {
    const oldRe = new RegExp(escapeRegExp(oldValue), 'i');
    let updated = false;

    for (let i = 0; i < next.length; i += 1) {
      if (oldRe.test(next[i].value)) {
        next[i] = {
          ...next[i],
          value: next[i].value.replace(oldRe, newValue).trim(),
        };
        updated = true;
      }
    }

    // If oldValue didn't literally appear yet, match month corrections to Last Paid / Date field
    if (!updated && MONTH_NAME_REGEX.test(newValue)) {
      const newRe = new RegExp(escapeRegExp(newValue), 'i');
      const dateIdx = next.findIndex((f) =>
        /last\s*paid|last\s*payment|since|month|date/i.test(f.label)
      );
      if (dateIdx !== -1 && !newRe.test(next[dateIdx].value)) {
        next[dateIdx] = { ...next[dateIdx], value: newValue };
      }
    }
  }

  return next;
}

export function applySelfCorrectionsToLetter(
  letter: string,
  corrections: SelfCorrectionPair[]
): string {
  if (!letter || corrections.length === 0) return letter;
  let updated = letter;
  for (const { oldValue, newValue } of corrections) {
    if (oldValue.length < 2) continue;
    const re = new RegExp(escapeRegExp(oldValue), 'gi');
    updated = updated.replace(re, newValue);
  }
  return updated;
}

/**
 * Merges incoming fields into existing fields, replacing matching canonical keys
 * in-place so self-corrections update the field instead of adding duplicates.
 */
export function mergeCaseFields(
  existingFields: CaseField[],
  incomingFields: CaseField[],
  docType: DocType,
  latestUserUtterance = ''
): CaseField[] {
  const corrections = extractSelfCorrections(latestUserUtterance);
  const correctedExisting = applySelfCorrectionsToFields(
    existingFields,
    corrections
  );
  const correctedIncoming = applySelfCorrectionsToFields(
    incomingFields,
    corrections
  );

  const byKey = new Map<string, CaseField>();
  const keyOrder: string[] = [];

  const upsert = (field: CaseField) => {
    const label = field.label?.trim();
    const value = field.value?.trim();
    if (!label || !value) return;
    const key = canonicalFieldKey(label, docType);
    if (!byKey.has(key)) {
      keyOrder.push(key);
    }
    byKey.set(key, { label, value });
  };

  for (const f of correctedExisting) upsert(f);
  for (const f of correctedIncoming) upsert(f);

  return keyOrder.map((k) => byKey.get(k)!).filter(Boolean);
}

/**
 * Extracts structured details directly from a citizen's utterance when Gemini is unavailable
 * (or when the user answers a single voice follow-up question).
 */
export function extractOfflineFieldsFromUtterance(
  utterance: string,
  docType: DocType,
  existingFields: CaseField[],
  currentlyAskedField?: RequiredFieldSpec
): CaseField[] {
  const text = utterance.trim();
  if (!text) return [];

  const corrections = extractSelfCorrections(text);
  if (corrections.length > 0) {
    // Self-correction updates existing fields in place via applySelfCorrectionsToFields;
    // only create a new field if no existing field matched and a specific field was just asked.
    const { oldValue, newValue } = corrections[0];
    const oldRe = new RegExp(escapeRegExp(oldValue), 'i');
    const matchedExisting = existingFields.some((f) => oldRe.test(f.value));
    if (!matchedExisting && currentlyAskedField) {
      return [{ label: currentlyAskedField.label, value: newValue }];
    }
    return [];
  }

  const extracted: CaseField[] = [];

  // 1. Name extraction
  const nameMatch = text.match(
    /(?:my\s+name\s+is|i\s+am|this\s+is|मेरा\s+नाम)\s+([A-Za-z\u0900-\u097f]+(?:\s+[A-Za-z\u0900-\u097f]+){0,2})/i
  );
  if (nameMatch?.[1]) {
    const cleaned = nameMatch[1].replace(/\s+(है|हूँ|from|of|in)$/i, '').trim();
    if (cleaned.length >= 2) {
      extracted.push({ label: 'Name', value: cleaned });
    }
  }

  // 2. Village / Block / District extraction
  const villageMatch = text.match(/(?:village|गाँव|गांँव)\s+([A-Za-z\u0900-\u097f]+)/i);
  if (villageMatch?.[1]) {
    extracted.push({ label: 'Village', value: villageMatch[1].trim() });
  }
  const blockMatch = text.match(/(?:block|tehsil|ब्लॉक|तहसील)\s+([A-Za-z\u0900-\u097f]+)/i);
  if (blockMatch?.[1]) {
    extracted.push({ label: 'Block', value: blockMatch[1].trim() });
  }
  const districtMatch = text.match(/(?:district|जिला|ज़िला)\s+([A-Za-z\u0900-\u097f]+)/i);
  if (districtMatch?.[1]) {
    extracted.push({ label: 'District', value: districtMatch[1].trim() });
  } else {
    const fromMatch = text.match(/\bfrom\s+([A-Z][a-z]+(?:,\s*[A-Z][a-z]+)?)/);
    if (fromMatch?.[1] && !villageMatch && !blockMatch) {
      extracted.push({ label: 'Location', value: fromMatch[1].trim() });
    }
  }

  // 3. Pension / Scheme / Ration / Job Card IDs (e.g. BH-GPL-48213 or alphanumeric IDs)
  const idMatch = text.match(/\b([A-Z]{2,5}[-/][A-Z0-9]{2,6}[-/][A-Z0-9]{2,8}|[A-Z]{2,4}\d{4,10}|\d{5,12})\b/);
  if (idMatch?.[1]) {
    if (docType === 'pension_complaint') {
      extracted.push({ label: 'Pension ID', value: idMatch[1] });
    } else if (docType === 'ration_card_request') {
      extracted.push({ label: 'Ration Card / Application Ref', value: idMatch[1] });
    } else if (docType === 'wage_complaint') {
      extracted.push({ label: 'Job Card / Work Reference', value: idMatch[1] });
    } else if (docType === 'scholarship_appeal') {
      extracted.push({ label: 'Scholarship Application ID', value: idMatch[1] });
    }
  }

  // 4. Month / Year extraction (for Last Paid / Incident Date)
  const monthMatch = text.match(
    /\b((?:january|february|march|april|may|june|july|august|september|october|november|december|जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)(?:\s+\d{4})?)\b/i
  );
  if (monthMatch?.[1]) {
    if (docType === 'pension_complaint') {
      extracted.push({ label: 'Last Paid Month', value: monthMatch[1].trim() });
    } else if (docType === 'police_complaint') {
      extracted.push({ label: 'Incident Date', value: monthMatch[1].trim() });
    }
  }

  // 5. Direct answer to the currently asked missing field (voice Q&A one at a time!)
  if (currentlyAskedField) {
    const alreadyExtractedThis = extracted.some((f) =>
      currentlyAskedField.labelPattern.test(f.label)
    );
    if (!alreadyExtractedThis && text.length <= 160) {
      extracted.push({
        label: currentlyAskedField.label,
        value: text,
      });
    }
  }

  // 6. Store original problem description if this is the first turn and no issue field exists yet
  const hasExistingIssue = existingFields.some((f) =>
    /issue|problem|information|details/i.test(f.label)
  );
  const extractedIssue = extracted.some((f) =>
    /issue|problem|information|details/i.test(f.label)
  );
  if (!hasExistingIssue && !extractedIssue && text.split(/\s+/).length >= 4 && !currentlyAskedField) {
    extracted.push({
      label: docType === 'rti_application' ? 'Information Requested' : 'Problem Details',
      value: text.slice(0, 180),
    });
  }

  return extracted;
}

export function resolveRoutedAuthority(
  docType: DocType,
  fields: CaseField[],
  aiAuthority?: string
): { authority: string; officeReason: string } {
  const rule = OFFICE_ROUTING_TABLE[docType] || OFFICE_ROUTING_TABLE.public_grievance;

  // Preserve department qualifier for RTI if available
  const department = fields.find((f) =>
    /^(department|office|ministry|विभाग)/i.test(f.label.trim())
  )?.value;
  const district = fields.find((f) =>
    /^(district|जिला|ज़िला)$/i.test(f.label.trim())
  )?.value;
  const block = fields.find((f) =>
    /^(block|tehsil|ब्लॉक|तहसील)$/i.test(f.label.trim())
  )?.value;
  const location = fields.find((f) =>
    /^(location|city|town|place)$/i.test(f.label.trim())
  )?.value;

  const suffixParts: string[] = [];
  if (docType === 'rti_application' && department && isFilledFieldValue(department)) {
    suffixParts.push(department.trim());
  }
  if (
    (docType === 'land_record_correction' || docType === 'wage_complaint') &&
    block &&
    isFilledFieldValue(block)
  ) {
    suffixParts.push(block.trim());
  }
  if (district && isFilledFieldValue(district)) {
    suffixParts.push(district.trim());
  } else if (location && isFilledFieldValue(location) && suffixParts.length === 0) {
    suffixParts.push(location.trim());
  }

  // If no structured location field yet, extract trailing location suffix from AI authority (e.g. ", Gopalganj")
  if (suffixParts.length === 0 && aiAuthority && aiAuthority.includes(',')) {
    const aiParts = aiAuthority
      .split(',')
      .slice(1)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !/^\[.*\]$/.test(s));
    if (aiParts.length > 0) {
      suffixParts.push(aiParts.join(', '));
    }
  }

  const authority =
    suffixParts.length > 0
      ? `${rule.officeTitle}, ${suffixParts.join(', ')}`
      : rule.officeTitle;

  return {
    authority,
    officeReason: rule.officeReason,
  };
}

export function getMissingRequiredFields(
  docType: DocType,
  fields: CaseField[]
): RequiredFieldSpec[] {
  const rule = OFFICE_ROUTING_TABLE[docType] || OFFICE_ROUTING_TABLE.public_grievance;
  return rule.requiredFields.filter(
    (req) =>
      !fields.some(
        (f) => req.labelPattern.test(f.label.trim()) && isFilledFieldValue(f.value)
      )
  );
}

export function getValidationBreakdown(caseState: CaseState | null): {
  requiredTotal: number;
  requiredFilled: string[];
  requiredMissing: string[];
  officeReason: string;
} {
  if (!caseState) {
    return {
      requiredTotal: 0,
      requiredFilled: [],
      requiredMissing: [],
      officeReason: 'Waiting to detect petition type from your voice or message.',
    };
  }
  const rule =
    OFFICE_ROUTING_TABLE[caseState.doc_type] ||
    OFFICE_ROUTING_TABLE.public_grievance;
  const requiredFilled: string[] = [];
  const requiredMissing: string[] = [];

  for (const req of rule.requiredFields) {
    const matched = caseState.fields.some(
      (f) => req.labelPattern.test(f.label.trim()) && isFilledFieldValue(f.value)
    );
    if (matched) {
      requiredFilled.push(req.label);
    } else {
      requiredMissing.push(req.label);
    }
  }

  return {
    requiredTotal: rule.requiredFields.length,
    requiredFilled,
    requiredMissing,
    officeReason: caseState.officeReason || rule.officeReason,
  };
}

export interface NormalizedTurnResult {
  caseState: CaseState;
  replyText: string;
  replyLanguage: string;
}

/**
 * Applies the deterministic Office Routing Table, self-correction field merging,
 * strict required-field validation, and 12-type template fallback to any turn
 * (both AI-assisted turns and fully offline turns).
 */
export function buildValidatedCaseTurn(params: {
  latestUserUtterance: string;
  priorCase: CaseState | null;
  selectedLanguages: LanguageCode[];
  todayDate: string;
  aiResult?: {
    doc_type?: DocType;
    authority?: string;
    fields?: CaseField[];
    letter?: string;
    reply_to_user?: string;
    reply_language?: string;
    summary_spoken?: string;
  } | null;
  forceTemplate?: boolean;
  preserveAuthority?: boolean;
}): NormalizedTurnResult {
  const {
    latestUserUtterance,
    priorCase,
    selectedLanguages,
    todayDate,
    aiResult,
    forceTemplate = false,
    preserveAuthority = false,
  } = params;

  const primaryLang: LanguageCode = selectedLanguages[0] || 'hi';
  const defaultBcp47 = LANGUAGE_OPTIONS_BY_CODE.get(primaryLang)?.bcp47 || 'hi-IN';

  // 1. Determine petition type: use AI understanding if available, otherwise routing table keywords
  const docType: DocType =
    (aiResult?.doc_type && aiResult.doc_type in OFFICE_ROUTING_TABLE
      ? aiResult.doc_type
      : undefined) ||
    priorCase?.doc_type ||
    detectDocTypeFromRoutingTable(latestUserUtterance);

  // 2. Identify if the citizen was answering the single missing field we just asked for
  const priorMissingSpecs = priorCase
    ? getMissingRequiredFields(docType, priorCase.fields)
    : [];
  const currentlyAskedField = priorMissingSpecs[0];

  // 3. Merge existing fields + offline extraction / AI fields + self-corrections
  const incomingFields: CaseField[] =
    aiResult && Array.isArray(aiResult.fields) && aiResult.fields.length > 0
      ? aiResult.fields
      : extractOfflineFieldsFromUtterance(
          latestUserUtterance,
          docType,
          priorCase?.fields || [],
          currentlyAskedField
        );

  const mergedFields = mergeCaseFields(
    priorCase?.fields || [],
    incomingFields,
    docType,
    latestUserUtterance
  );

  // 4. Route "To:" office strictly via OFFICE_ROUTING_TABLE (unless preserving an escalated 30-day follow-up officer)
  const routed = resolveRoutedAuthority(
    docType,
    mergedFields,
    aiResult?.authority
  );
  const authority =
    preserveAuthority && aiResult?.authority?.trim()
      ? aiResult.authority.trim()
      : routed.authority;
  const officeReason =
    preserveAuthority && aiResult?.authority?.trim()
      ? '30-day follow-up escalated to the appellate / supervising authority.'
      : routed.officeReason;

  // 5. Validate every required field before allowing Ready to sign
  const missingSpecs = getMissingRequiredFields(docType, mergedFields);
  const missing = missingSpecs.map((m) => m.label);
  const ready = missing.length === 0;

  // 6. Decide letter source: AI letter if available & not forced to template, else 12-type template
  const corrections = extractSelfCorrections(latestUserUtterance);
  const hasAiLetter =
    !forceTemplate &&
    typeof aiResult?.letter === 'string' &&
    aiResult.letter.trim().length > 20;

  const letterSource: LetterSource = hasAiLetter ? 'ai' : 'template';
  const letter = hasAiLetter
    ? applySelfCorrectionsToLetter(aiResult!.letter!.trim(), corrections)
    : buildTemplateLetter(docType, authority, mergedFields, todayDate);

  // 7. Craft warm spoken reply — routing table decides which single missing field to ask next
  const replyLanguage =
    (aiResult?.reply_language && aiResult.reply_language.trim()) ||
    priorCase?.reply_language ||
    defaultBcp47;

  const nextMissing = missingSpecs[0];
  const nextQuestion =
    nextMissing?.questions[primaryLang] || nextMissing?.questions.en || '';
  const isEmergencyReply = Boolean(
    aiResult?.reply_to_user && /\b112\b/.test(aiResult.reply_to_user)
  );

  let replyText: string;
  if (isEmergencyReply && aiResult?.reply_to_user) {
    replyText = aiResult.reply_to_user;
  } else if (!ready && nextMissing) {
    if (corrections.length > 0) {
      const { oldValue, newValue } = corrections[0];
      replyText =
        primaryLang === 'hi'
          ? `ठीक है, मैंने "${oldValue}" को बदलकर "${newValue}" कर दिया है। ${nextQuestion}`
          : `Got it, I updated "${oldValue}" to "${newValue}". ${nextQuestion}`;
    } else {
      replyText = nextQuestion;
    }
  } else {
    if (aiResult?.reply_to_user && !forceTemplate && corrections.length === 0) {
      replyText = aiResult.reply_to_user;
    } else if (corrections.length > 0) {
      const { oldValue, newValue } = corrections[0];
      replyText =
        primaryLang === 'hi'
          ? `ठीक है, मैंने "${oldValue}" को बदलकर "${newValue}" कर दिया है। ${authority} के नाम आपकी अर्ज़ी तैयार है — अब आप इसे सुन सकते हैं या डाउनलोड कर सकते हैं।`
          : `Updated "${oldValue}" to "${newValue}". Your application to ${authority} is now ready to sign — you can listen to it, edit it, or download PDF.`;
    } else {
      const docLabel = DOC_TYPE_LABELS[docType];
      replyText =
        primaryLang === 'hi'
          ? `${authority} के नाम आपकी ${docLabel} अर्ज़ी तैयार है। अब आप इसे सुन सकते हैं, डाउनलोड कर सकते हैं या WhatsApp पर भेज सकते हैं।`
          : `Your ${docLabel} to ${authority} is ready to sign. You can listen to it, edit any detail by voice, or download PDF.`;
    }
  }

  const summarySpoken =
    (!forceTemplate && aiResult?.summary_spoken?.trim()) ||
    (primaryLang === 'hi'
      ? `यह अर्ज़ी ${authority} के नाम लिखी गई है।`
      : `This application is addressed to ${authority}.`);

  return {
    replyText,
    replyLanguage,
    caseState: {
      doc_type: docType,
      authority,
      fields: mergedFields,
      missing,
      ready,
      letter,
      summary_spoken: summarySpoken,
      reply_language: replyLanguage,
      letterSource,
      officeReason,
    },
  };
}
