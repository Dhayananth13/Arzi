import { CaseState, DemoSegment } from '../types';
import { formatIndianDate } from '../utils/applications';

export const DEMO_RAW_SEGMENTS: DemoSegment[] = [
  { text: 'नमस्ते जी, ' },
  { text: '[उम्म]', isFiller: true },
  { text: ' मेरा नाम रामप्रसाद यादव है। मैं गोपालगंज के थावे ब्लॉक के लछवार गाँव से बोल रहा हूँ। मेरी बुढ़ापा पेंशन ' },
  { text: '[तीन महीने से… नहीं नहीं,]', isFiller: true },
  { text: ' चार महीने से नहीं आई है। बैंक जाता हूँ तो ब्लॉक ऑफिस भेजते हैं, और ब्लॉक ऑफिस वाले वापस बैंक भेज देते हैं।' },
];

export const DEMO_CLEAN_TURN_1 =
  'नमस्ते जी, मेरा नाम रामप्रसाद यादव है। मैं गोपालगंज के थावे ब्लॉक के लछवार गाँव से बोल रहा हूँ। मेरी बुढ़ापा पेंशन चार महीने से नहीं आई है। बैंक जाता हूँ तो ब्लॉक ऑफिस भेजते हैं, और ब्लॉक ऑफिस वाले वापस बैंक भेज देते हैं।';

export const DEMO_ARZI_QUESTION =
  'रामप्रसाद जी, चिंता मत कीजिए, हम आपकी अर्ज़ी अभी लिख देंगे। बस दो छोटी बातें बता दीजिए: आपका पेंशन आईडी (या खाता संख्या के आखिरी 4 अंक) क्या है, और पिछली बार पेंशन किस महीने में आई थी?';

export const DEMO_USER_ANSWER =
  'मेरा पेंशन आईडी BH-GPL-48213 है, और पिछली बार पेंशन जुलाई 2026 में मिली थी।';

export const DEMO_ARZI_FINAL_REPLY =
  'धन्यवाद रामप्रसाद जी। मैंने जिला समाज कल्याण अधिकारी, गोपालगंज के नाम आपकी औपचारिक अर्ज़ी तैयार कर दी है। अब आप इसे सुन सकते हैं, डाउनलोड कर सकते हैं या WhatsApp पर भेज सकते हैं।';

export function getDemoCasePartial(
  todayDate: string = formatIndianDate(new Date())
): CaseState {
  return {
    doc_type: 'pension_complaint',
    authority: 'District Social Welfare Officer, Gopalganj',
    fields: [
      { label: 'Name', value: 'Ramprasad Yadav' },
      { label: 'Village', value: 'Lachhwar' },
      { label: 'Block', value: 'Thawe' },
      { label: 'District', value: 'Gopalganj' },
      { label: 'State', value: 'Bihar' },
      { label: 'Issue', value: 'Old-age pension stopped for 4 months; bank & block office deflecting' },
    ],
    missing: ['Pension ID', 'Last payment month'],
    ready: false,
    letter: `To,
The District Social Welfare Officer,
District Social Welfare Office,
Gopalganj, Bihar

Subject: Complaint regarding non-receipt of Old-Age Pension for the past four months

Respected Sir/Madam,

I, Ramprasad Yadav, resident of Village Lachhwar, Block Thawe, District Gopalganj, Bihar, respectfully submit the following grievance for your urgent kind consideration:

1. I am a senior citizen and regular beneficiary of the Old-Age Pension scheme under Pension ID [Pension ID].
2. My monthly pension has not been credited to my bank account for the past four months since [Last payment month].
3. I have repeatedly visited both the local bank branch and the Thawe Block Office to inquire about the stoppage, but each office has been sending me back to the other without resolving the issue or giving a written reason.
4. Being an elderly citizen dependent on this pension for daily necessities and medicines, this prolonged delay is causing severe hardship.

I therefore humbly request your good office to kindly look into my pension record, resolve any pending verification or disbursement issue, and release my withheld pension arrears at the earliest.

Enclosures:
1. Copy of Pension Passbook / Sanction Letter
2. Copy of Bank Passbook (relevant pages)

Place: Lachhwar, Thawe, Gopalganj
Date: ${todayDate}

Yours faithfully,

Ramprasad Yadav
Village Lachhwar, Block Thawe,
District Gopalganj, Bihar
Mobile: [Mobile number]
[Signature / Thumb impression]`,
    summary_spoken:
      'यह अर्ज़ी जिला समाज कल्याण अधिकारी, गोपालगंज को लिखी जा रही है। इसमें चार महीने से रुकी बुढ़ापा पेंशन शुरू करने का अनुरोध है।',
    reply_language: 'hi-IN',
    letterSource: 'template',
    officeReason:
      'Old-age, widow, and disability social security pensions are verified and released by the District Social Welfare Officer.',
  };
}

export function getDemoCaseReady(
  todayDate: string = formatIndianDate(new Date())
): CaseState {
  return {
    doc_type: 'pension_complaint',
    authority: 'District Social Welfare Officer, Gopalganj',
    fields: [
      { label: 'Name', value: 'Ramprasad Yadav' },
      { label: 'Village', value: 'Lachhwar' },
      { label: 'Block', value: 'Thawe' },
      { label: 'District', value: 'Gopalganj' },
      { label: 'State', value: 'Bihar' },
      { label: 'Pension ID', value: 'BH-GPL-48213' },
      { label: 'Last Paid', value: 'July 2026' },
      { label: 'Issue', value: 'Old-age pension withheld for 4 months' },
    ],
    missing: [],
    ready: true,
    letter: `To,
The District Social Welfare Officer,
District Social Welfare Office,
Gopalganj, Bihar

Subject: Complaint regarding non-receipt of Old-Age Pension (ID: BH-GPL-48213) for the past four months

Respected Sir/Madam,

I, Ramprasad Yadav, resident of Village Lachhwar, Block Thawe, District Gopalganj, Bihar, respectfully submit the following grievance for your urgent kind consideration:

1. I am a senior citizen and regular beneficiary of the Old-Age Pension scheme under Pension ID BH-GPL-48213.
2. My last pension payment was received in July 2026. Since then, my monthly pension has not been credited to my bank account for the past four consecutive months.
3. I have visited both my bank branch and the Thawe Block Office several times to find out the reason for the stoppage, but both offices keep sending me back and forth without checking my status or providing any written explanation.
4. As an elderly citizen relying on this pension for basic food and medical expenses, this four-month stoppage has put me in severe distress.

I therefore earnestly request you to kindly verify my pension account (ID: BH-GPL-48213), clear any technical or administrative hold, and release all pending pension arrears along with regular monthly disbursement immediately.

Enclosures:
1. Copy of Pension Sanction / ID Document (BH-GPL-48213)
2. Copy of Bank Passbook showing last credit in July 2026

Place: Lachhwar, Thawe, Gopalganj
Date: ${todayDate}

Yours faithfully,

Ramprasad Yadav
Village Lachhwar, Block Thawe,
District Gopalganj, Bihar
Mobile: [Mobile number]
[Signature / Thumb impression]`,
    summary_spoken:
      'रामप्रसाद यादव जी, आपकी अर्ज़ी जिला समाज कल्याण अधिकारी, गोपालगंज के नाम तैयार है। इसमें पेंशन आईडी बीएच-जीपीएल-48213 की जुलाई 2026 के बाद से रुकी हुई चार महीने की बुढ़ापा पेंशन तुरंत जारी करने की मांग की गई है।',
    reply_language: 'hi-IN',
    letterSource: 'template',
    officeReason:
      'Old-age, widow, and disability social security pensions are verified and released by the District Social Welfare Officer.',
  };
}

export const DEMO_CASE_PARTIAL: CaseState = getDemoCasePartial();
export const DEMO_CASE_READY: CaseState = getDemoCaseReady();
