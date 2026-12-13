import { DocType, LanguageCode } from '../types';

export interface RequiredFieldSpec {
  key: string;
  label: string;
  labelPattern: RegExp;
  questions: Record<LanguageCode, string>;
}

export interface OfficeRoutingRule {
  docType: DocType;
  label: string;
  officeTitle: string;
  officeReason: string;
  keywords: RegExp;
  requiredFields: RequiredFieldSpec[];
}

const COMMON_NAME_FIELD: RequiredFieldSpec = {
  key: 'name',
  label: 'Name',
  labelPattern: /^(applicant\s*)?(full\s*)?(name|citizen|petitioner|नाम)$/i,
  questions: {
    hi: 'कृपया अपना पूरा नाम बताइए।',
    en: 'Could you please tell me your full name?',
    ta: 'உங்கள் முழுப் பெயரைச் சொல்ல முடியுமா?',
    bn: 'দয়া করে আপনার পুরো নাম বলুন।',
    te: 'దయచేసి మీ పూర్తి పేరు చెప్పండి.',
    mr: 'कृपया तुमचे पूर्ण नाव सांगा.',
  },
};

const COMMON_LOCATION_FIELD: RequiredFieldSpec = {
  key: 'location',
  label: 'Location (Village/District)',
  labelPattern: /^(location|village|ward|block|tehsil|district|address|city|town|place|गाँव|जिला|पता)/i,
  questions: {
    hi: 'आप किस गाँव या वार्ड, ब्लॉक और ज़िले से बोल रहे हैं?',
    en: 'Which village or ward, block, and district are you from?',
    ta: 'நீங்கள் எந்த கிராமம் அல்லது வார்டு, வட்டம் மற்றும் மாவட்டத்தைச் சேர்ந்தவர்?',
    bn: 'আপনি কোন গ্রাম বা ওয়ার্ড, ব্লক ও জেলা থেকে বলছেন?',
    te: 'మీరు ఏ గ్రామం లేదా వార్డు, మండలం మరియు జిల్లా నుండి మాట్లాడుతున్నారు?',
    mr: 'तुम्ही कोणत्या गाव किंवा वॉर्ड, तालुका आणि जिल्ह्यातून बोलत आहात?',
  },
};

const COMMON_ISSUE_FIELD: RequiredFieldSpec = {
  key: 'issue',
  label: 'Problem Details',
  labelPattern: /^(issue|problem|grievance|complaint|subject|matter|details|समस्या)/i,
  questions: {
    hi: 'कृपया संक्षेप में बताइए कि क्या समस्या हुई है और आप क्या सहायता चाहते हैं?',
    en: 'Could you briefly describe what happened and what help you need?',
    ta: 'என்ன பிரச்சனை நடந்தது மற்றும் என்ன உதவி தேவை என்பதைச் சுருக்கமாகச் சொல்லுங்கள்.',
    bn: 'কী সমস্যা হয়েছে এবং আপনি কী সাহায্য চান তা সংক্ষেপে বলুন।',
    te: 'ఏమి సమస్య జరిగిందో మరియు మీకు ఏ సహాయం కావాలో సంక్షిప్తంగా చెప్పండి.',
    mr: 'नेमकी काय समस्या झाली आहे आणि तुम्हाला काय मदत हवी आहे ते थोडक्यात सांगा.',
  },
};

export const OFFICE_ROUTING_TABLE: Record<DocType, OfficeRoutingRule> = {
  pension_complaint: {
    docType: 'pension_complaint',
    label: 'Pension Complaint',
    officeTitle: 'District Social Welfare Officer',
    officeReason:
      'Old-age, widow, and disability social security pensions are verified and released by the District Social Welfare Officer.',
    keywords: /pension|पेंशन|वृद्धावस्था|विधवा|widow\s+pension|old[\s-]*age|divyang|दिव्यांग/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'pension_id',
        label: 'Pension ID',
        labelPattern: /pension\s*id|ppo|scheme\s*id|beneficiary\s*id|पेंशन\s*आईडी/i,
        questions: {
          hi: 'आपका पेंशन आईडी नंबर क्या है?',
          en: 'What is your Pension ID number?',
          ta: 'உங்கள் ஓய்வூதிய அடையாள எண் (Pension ID) என்ன?',
          bn: 'আপনার পেনশন আইডি নম্বর কী?',
          te: 'మీ పెన్షన్ ఐడి నంబర్ ఏమిటి?',
          mr: 'तुमचा पेन्शन आयडी क्रमांक काय आहे?',
        },
      },
      {
        key: 'last_paid',
        label: 'Last Paid Month',
        labelPattern: /last\s*paid|last\s*payment|since|stopped|month|duration|पिछली\s*बार|कब\s*से/i,
        questions: {
          hi: 'पिछली बार आपकी पेंशन किस महीने में आई थी?',
          en: 'Which month did you last receive your pension?',
          ta: 'கடைசியாக எந்த மாதத்தில் உங்கள் ஓய்வூதியம் வந்தது?',
          bn: 'শেষ কোন মাসে আপনি পেনশন পেয়েছিলেন?',
          te: 'చివరిసారిగా మీ పెన్షన్ ఏ నెలలో వచ్చింది?',
          mr: 'शेवटच्या वेळी तुमचे पेन्शन कोणत्या महिन्यात आले होते?',
        },
      },
    ],
  },

  rti_application: {
    docType: 'rti_application',
    label: 'RTI Application',
    officeTitle: 'Public Information Officer (PIO)',
    officeReason:
      'Applications under Section 6(1) of the RTI Act, 2005 must be addressed to the department Public Information Officer (PIO).',
    keywords: /\brti\b|right to information|सूचना का अधिकार|आरटीआई|\bpio\b|information\s+under\s+section/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'department',
        label: 'Department / Office',
        labelPattern: /department|office|ministry|panchayat|municipality|विभाग|कार्यालय/i,
        questions: {
          hi: 'आप किस सरकारी विभाग या कार्यालय से जानकारी माँग रहे हैं?',
          en: 'Which government department or office are you seeking information from?',
          ta: 'எந்த அரசுத் துறை அல்லது அலுவலகத்திடமிருந்து தகவல் கேட்கிறீர்கள்?',
          bn: 'আপনি কোন সরকারি বিভাগ বা অফিস থেকে তথ্য চাইছেন?',
          te: 'మీరు ఏ ప్రభుత్వ విభాగం లేదా కార్యాలయం నుండి సమాచారం కోరుతున్నారు?',
          mr: 'तुम्ही कोणत्या सरकारी विभागाकडून किंवा कार्यालयाकडून माहिती मागत आहात?',
        },
      },
      {
        key: 'information_sought',
        label: 'Information Requested',
        labelPattern: /information|question|record|issue|problem|subject|जानकारी/i,
        questions: {
          hi: 'आप ठीक-ठीक कौन सी जानकारी या दस्तावेज़ की कॉपी चाहते हैं?',
          en: 'What specific information or copies of records would you like to request?',
          ta: 'எந்தக் குறிப்பிட்ட தகவல் அல்லது ஆவண நகல்களைக் கேட்க விரும்புகிறீர்கள்?',
          bn: 'আপনি ঠিক কোন তথ্য বা নথির কপি চাইছেন?',
          te: 'మీరు ఖచ్చితంగా ఏ సమాచారం లేదా రికార్డుల కాపీలు కోరుతున్నారు?',
          mr: 'तुम्हाला नेमकी कोणती माहिती किंवा कागदपत्रांची प्रत हवी आहे?',
        },
      },
    ],
  },

  ration_card_request: {
    docType: 'ration_card_request',
    label: 'Ration Card Request',
    officeTitle: 'District Food & Civil Supplies Officer',
    officeReason:
      'Ration card issuance, member updates, and PDS grain complaints are handled by the District Food & Civil Supplies Officer.',
    keywords: /ration|राशन|\bpds\b|\bbpl\b|aay|nfsa|food\s*grain|अनाज|कोटेदार|dealer/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'ration_card_id',
        label: 'Ration Card / Application Ref',
        labelPattern: /ration\s*card|card\s*number|application\s*(id|number)|राशन\s*कार्ड/i,
        questions: {
          hi: 'आपका राशन कार्ड नंबर या आवेदन संख्या क्या है?',
          en: 'What is your Ration Card number or application reference?',
          ta: 'உங்கள் ரேஷன் கார்டு எண் அல்லது விண்ணப்ப எண் என்ன?',
          bn: 'আপনার রেশন কার্ড নম্বর বা আবেদন নম্বর কী?',
          te: 'మీ రేషన్ కార్డు నంబర్ లేదా దరఖాస్తు సంఖ్య ఏమిటి?',
          mr: 'तुमचा रेशन कार्ड क्रमांक किंवा अर्ज क्रमांक काय आहे?',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  land_record_correction: {
    docType: 'land_record_correction',
    label: 'Land Record Correction',
    officeTitle: 'Tehsildar',
    officeReason:
      'Land record corrections, Khata/Khasra entries, and mutation orders fall under the local Tehsildar / Revenue Circle Officer.',
    keywords: /land|जमीन|ज़मीन|khasra|khatauni|khata|patta|jamabandi|mutation|दाखिल\s*खारिज|भूमि|खसरा|खतौनी|tehsil/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'land_ref',
        label: 'Khata / Khasra / Plot No.',
        labelPattern: /khata|khasra|survey|plot|patta|land\s*(id|no|ref)|खसरा|खतौनी/i,
        questions: {
          hi: 'आपकी ज़मीन का खाता, खसरा या सर्वे नंबर क्या है?',
          en: 'What is your land Khata, Khasra, or Survey number?',
          ta: 'உங்கள் நிலத்தின் பட்டா அல்லது சர்வே எண் என்ன?',
          bn: 'আপনার জমির খতিয়ান বা দাগ নম্বর কী?',
          te: 'మీ భూమి యొక్క ఖాతా లేదా సర్వే నంబర్ ఏమిటి?',
          mr: 'तुमच्या जमिनीचा सातबारा, गट किंवा सर्व्हे क्रमांक काय आहे?',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  wage_complaint: {
    docType: 'wage_complaint',
    label: 'Wage / MGNREGA Complaint',
    officeTitle: 'Block Development Officer (BDO)',
    officeReason:
      'MGNREGA job card payments and rural wage disputes are overseen by the Block Development Officer (BDO) / Programme Officer.',
    keywords: /mgnrega|nrega|मनरेगा|नरेगा|job\s*card|wage|मजदूरी|मज़दूरी|unpaid\s*work|muster\s*roll|दिहाड़ी/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'job_card_id',
        label: 'Job Card / Work Reference',
        labelPattern: /job\s*card|work\s*(id|ref)|employer|muster|जॉब\s*कार्ड/i,
        questions: {
          hi: 'आपका मनरेगा जॉब कार्ड नंबर या काम की जगह का नाम क्या है?',
          en: 'What is your MGNREGA Job Card number or workplace reference?',
          ta: 'உங்கள் மகாத்மா காந்தி ஊரக வேலை அட்டை எண் அல்லது பணியிடம் என்ன?',
          bn: 'আপনার মনরেগা জব কার্ড নম্বর বা কাজের জায়গার নাম কী?',
          te: 'మీ ఉపాధి హామీ జాబ్ కార్డు నంబర్ లేదా పని ప్రదేశం ఏమిటి?',
          mr: 'तुमचा मनरेगा जॉब कार्ड क्रमांक किंवा कामाचे ठिकाण कोणते आहे?',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  public_grievance: {
    docType: 'public_grievance',
    label: 'Public Grievance',
    officeTitle: 'District Magistrate / Collector',
    officeReason:
      'General civic infrastructure, PM-KISAN, water, electricity, road, and cross-departmental public grievances are escalated to the District Collector.',
    keywords: /pm[\s-]*kisan|पीएम\s*किसान|cpgrams|water|पानी|handpump|road|सड़क|electricity|बिजली|drain|नाली|street\s*light|grievance|शिकायत/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      COMMON_ISSUE_FIELD,
    ],
  },

  police_complaint: {
    docType: 'police_complaint',
    label: 'Police Complaint',
    officeTitle: 'Station House Officer (SHO)',
    officeReason:
      'Local law-and-order incidents, missing property, and non-emergency complaints are lodged first with the jurisdictional Station House Officer (SHO).',
    keywords: /police|पुलिस|\bfir\b|थाना|thana|theft|चोरी|stolen|harass|fraud|धोखाधड़ी|cheating/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'incident_date',
        label: 'Incident Date',
        labelPattern: /incident\s*date|date|when|since|तारीख|कब/i,
        questions: {
          hi: 'यह घटना किस तारीख को हुई थी?',
          en: 'On what date did this incident happen?',
          ta: 'இந்த சம்பவம் எந்தத் தேதியில் நடந்தது?',
          bn: 'এই ঘটনাটি কোন তারিখে ঘটেছিল?',
          te: 'ఈ సంఘటన ఏ తేదీన జరిగింది?',
          mr: 'ही घटना कोणत्या तारखेला घडली?',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  consumer_complaint: {
    docType: 'consumer_complaint',
    label: 'Consumer Complaint',
    officeTitle: 'District Consumer Commission / Grievance Officer',
    officeReason:
      'Defective goods, overcharging, and denied refunds are addressed to the Seller Grievance Officer or District Consumer Commission.',
    keywords: /consumer|refund|defective|warranty|overcharg|billing|telecom|gas\s*cylinder|ग्राहक|रिफंड/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'bill_ref',
        label: 'Company / Bill Reference',
        labelPattern: /company|seller|shop|bill|invoice|order|receipt|कंपनी|बिल/i,
        questions: {
          hi: 'कंपनी या दुकान का नाम और बिल नंबर क्या है?',
          en: 'What is the company or shop name and bill/order number?',
          ta: 'நிறுவனம் அல்லது கடையின் பெயர் மற்றும் ரசீது எண் என்ன?',
          bn: 'কোম্পানি বা দোকানের নাম ও বিলের নম্বর কী?',
          te: 'కంపెనీ లేదా దుకాణం పేరు మరియు బిల్లు నంబర్ ఏమిటి?',
          mr: 'कंपनी किंवा दुकानाचे नाव आणि बिल क्रमांक काय आहे?',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  bank_complaint: {
    docType: 'bank_complaint',
    label: 'Bank Complaint',
    officeTitle: 'Branch Manager',
    officeReason:
      'Account holds, failed transfers, KYC updates, and passbook issues are resolved first by the bank Branch Manager.',
    keywords: /bank|बैंक|branch|passbook|atm|upi|kyc|deducted|खाता|loan|क्रेडिट/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'bank_ref',
        label: 'Bank & Branch Name',
        labelPattern: /bank|branch|account\s*last|ifsc|बैंक|शाखा/i,
        questions: {
          hi: 'आपके बैंक और शाखा (ब्रांच) का नाम क्या है? (पूरा खाता नंबर न बताएं)',
          en: 'What is your bank and branch name? (Please do not share your full account number.)',
          ta: 'உங்கள் வங்கி மற்றும் கிளையின் பெயர் என்ன? (முழு கணக்கு எண்ணைச் சொல்ல வேண்டாம்)',
          bn: 'আপনার ব্যাংক ও শাখার নাম কী? (সম্পূর্ণ অ্যাকাউন্ট নম্বর বলবেন না)',
          te: 'మీ బ్యాంకు మరియు బ్రాంచ్ పేరు ఏమిటి? (పూర్తి ఖాతా నంబర్ చెప్పకండి)',
          mr: 'तुमच्या बँकेचे आणि शाखेचे नाव काय आहे? (पूर्ण खाते क्रमांक सांगू नका)',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  scholarship_appeal: {
    docType: 'scholarship_appeal',
    label: 'Scholarship Appeal',
    officeTitle: 'District Welfare / Education Officer',
    officeReason:
      'Pending pre-matric and post-matric student scholarships are processed by the District Welfare / Education Officer.',
    keywords: /scholarship|छात्रवृत्ति|stipend|school|college|student|matric|फीस/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'scholarship_id',
        label: 'Scholarship Application ID',
        labelPattern: /scholarship|application\s*id|registration|school|college|छात्रवृत्ति/i,
        questions: {
          hi: 'आपकी छात्रवृत्ति आवेदन संख्या या स्कूल/कॉलेज का नाम क्या है?',
          en: 'What is your scholarship application ID or school/college name?',
          ta: 'உங்கள் கல்வி உதவித்தொகை விண்ணப்ப எண் அல்லது பள்ளி/கல்லூரி பெயர் என்ன?',
          bn: 'আপনার বৃত্তির আবেদন নম্বর বা স্কুল/কলেজের নাম কী?',
          te: 'మీ స్కాలర్‌షిప్ దరఖాస్తు ఐడి లేదా పాఠశాల/కళాశాల పేరు ఏమిటి?',
          mr: 'तुमचा शिष्यवृत्ती अर्ज क्रमांक किंवा शाळा/महाविद्यालयाचे नाव काय आहे?',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  health_service_complaint: {
    docType: 'health_service_complaint',
    label: 'Health Service Complaint',
    officeTitle: 'Chief Medical Officer (CMO)',
    officeReason:
      'Government hospital care, medicine shortages, and Ayushman Bharat service issues are overseen by the Chief Medical Officer (CMO).',
    keywords: /hospital|अस्पताल|doctor|डॉक्टर|medicine|दवा|health|स्वास्थ्य|ayushman|आयुष्मान|phc|chc|clinic/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      {
        key: 'hospital_name',
        label: 'Hospital / Health Centre',
        labelPattern: /hospital|clinic|phc|chc|centre|center|अस्पताल/i,
        questions: {
          hi: 'यह किस सरकारी अस्पताल या स्वास्थ्य केंद्र से जुड़ी समस्या है?',
          en: 'Which government hospital or health centre is this regarding?',
          ta: 'இது எந்த அரசு மருத்துவமனை அல்லது சுகாதார நிலையம் தொடர்பானது?',
          bn: 'এটি কোন সরকারি হাসপাতাল বা স্বাস্থ্য কেন্দ্র সংক্রান্ত সমস্যা?',
          te: 'ఇది ఏ ప్రభుత్వ ఆసుపత్రి లేదా ఆరోగ్య కేంద్రానికి సంబంధించినది?',
          mr: 'ही समस्या कोणत्या सरकारी रुग्णालयाशी किंवा आरोग्य केंद्राशी संबंधित आहे?',
        },
      },
      COMMON_ISSUE_FIELD,
    ],
  },

  other_application: {
    docType: 'other_application',
    label: 'Civic Application',
    officeTitle: 'Sub-Divisional Magistrate (SDM)',
    officeReason:
      'General citizen petitions and certificates without a single line department are directed to the Sub-Divisional Magistrate (SDM).',
    keywords: /certificate|प्रमाण\s*पत्र|income|caste|domicile|birth|death|application|अर्ज़ी/i,
    requiredFields: [
      COMMON_NAME_FIELD,
      COMMON_LOCATION_FIELD,
      COMMON_ISSUE_FIELD,
    ],
  },
};

export const ROUTING_DETECTION_ORDER: DocType[] = [
  'rti_application',
  'pension_complaint',
  'ration_card_request',
  'land_record_correction',
  'wage_complaint',
  'police_complaint',
  'bank_complaint',
  'health_service_complaint',
  'scholarship_appeal',
  'consumer_complaint',
  'public_grievance',
  'other_application',
];

export function detectDocTypeFromRoutingTable(text: string): DocType {
  for (const docType of ROUTING_DETECTION_ORDER) {
    if (OFFICE_ROUTING_TABLE[docType].keywords.test(text)) {
      return docType;
    }
  }
  return 'public_grievance';
}
