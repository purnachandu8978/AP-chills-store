import type { Language } from '../types';

export const TRANSLATIONS = {
  en: {
    brand: 'AP Chilli Storage Network',
    tagline: 'Find Storage. Check Availability. Compare Prices. Store Chilli Safely.',
    nav: {
      home: 'Overview',
      search: 'Find Storage',
      map: 'AP Coverage',
      farmerPortal: 'Farmer Portal',
      ownerPortal: 'Owner Portal',
      adminPortal: 'Admin Portal',
      signIn: 'Sign In',
      signOut: 'Sign Out',
    },
    hero: {
      kicker: 'Statewide Andhra Pradesh Cold Chain Network · 26 Official Districts',
      headline: 'Safe Cold Storage for Every Chilli Harvest Across Andhra Pradesh',
      subhead:
        'Connect directly with admin-verified cold storages, warehouses, and godowns. Compare daily bag rent, inspect live empty bag capacity, calculate total storage cost, and book with transparent confirmation.',
      primaryCta: 'Search Chilli Storage',
      secondaryCta: 'Register Storage Facility',
    },
    availability: {
      available: 'Available',
      limited: 'Limited Space',
      full: 'Full',
      unverified: 'Unverified / Pending',
      formulaNote: 'Available Bags = Total Capacity - Occupied Bags - Reserved Bags',
    },
    calculator: {
      title: 'Chilli Storage Price Calculator',
      subtitle: 'Estimate total rent using verified facility daily rates and handling charges.',
      bagsLabel: 'Number of Chilli Bags',
      daysLabel: 'Storage Duration (Days)',
      dailyRateLabel: 'Daily Rent per Bag (₹)',
      loadingLabel: 'Loading Charge per Bag (₹)',
      unloadingLabel: 'Unloading Charge per Bag (₹)',
      additionalLabel: 'Additional / Misc. Charges (₹)',
      dailyTotal: 'Daily Rent Total',
      monthlyEst: 'Monthly Estimate (30 Days)',
      rentSubtotal: 'Storage Rent Subtotal',
      loadingTotal: 'Total Loading Charges',
      unloadingTotal: 'Total Unloading Charges',
      finalTotal: 'Final Estimated Amount',
      sampleNotice: 'Sample Calculation Example: 55 bags × ₹5/day × 30 days = ₹8,250 (Illustrative Sample Only)',
    },
    assistant: {
      title: 'Chilli Storage Assistant',
      subtitle: 'Ask in English or Telugu about verified storage availability, pricing, or booking steps.',
      placeholder: 'Ask about available bags in Guntur, Palnadu, Kurnool, or rent calculation...',
      send: 'Send',
      quickPrompts: [
        'Which verified storages have empty bags right now?',
        'How is chilli storage rent calculated for 100 bags for 30 days?',
        'How does booking reservation and bag arrival work?',
        'గుంటూరు లేదా పల్నాడు జిల్లాలో ఖాళీ బస్తాల నిల్వ ఉందా?',
      ],
    },
    emptyStates: {
      noStorages: 'No verified storage facilities match your current filter.',
      noStoragesSub:
        'Only real, admin-approved facilities appear here. Storage owners can register facilities in the Owner Portal, and admins can approve listings or load clearly labelled sample records for testing.',
      noBookings: 'No booking requests recorded yet.',
    },
  },
  te: {
    brand: 'ఏపీ మిర్చి స్టోరేజ్ నెట్‌వర్క్',
    tagline: 'స్టోరేజ్ వెతకండి. ఖాళీ సామర్థ్యం చూడండి. ధరలు పోల్చండి. మిర్చిని సురక్షితంగా నిల్వ చేయండి.',
    nav: {
      home: 'హోమ్',
      search: 'స్టోరేజ్ వెతకండి',
      map: 'ఆంధ్రప్రదేశ్ మ్యాప్',
      farmerPortal: 'రైతు పోర్టల్',
      ownerPortal: 'యజమాని పోర్టల్',
      adminPortal: 'అడ్మిన్ పోర్టల్',
      signIn: 'సైన్ ఇన్',
      signOut: 'సైన్ అవుట్',
    },
    hero: {
      kicker: 'ఆంధ్రప్రదేశ్ రాష్ట్రవ్యాప్త మిర్చి శీతల గిడ్డంగుల నెట్‌వర్క్ · 26 అధికారిక జిల్లాలు',
      headline: 'ఆంధ్రప్రదేశ్ రైతుల ప్రతి మిర్చి పంటకు సురక్షిత శీతల నిల్వ',
      subhead:
        'అడ్మిన్ ధృవీకరించిన శీతల గిడ్డంగులు, వేర్‌హౌస్‌లు మరియు గోడౌన్‌లతో నేరుగా అనుసంధానం అవ్వండి. రోజువారీ బస్తా అద్దెను పోల్చండి, ఖాళీ బస్తాల సామర్థ్యాన్ని ప్రత్యక్షంగా చూడండి మరియు సులభంగా బుక్ చేయండి.',
      primaryCta: 'మిర్చి స్టోరేజ్ వెతకండి',
      secondaryCta: 'మీ స్టోరేజ్ నమోదు చేయండి',
    },
    availability: {
      available: 'అందుబాటులో ఉంది',
      limited: 'పరిమిత ఖాళీ',
      full: 'నిండింది',
      unverified: 'ధృవీకరణ పెండింగ్',
      formulaNote: 'ఖాళీ బస్తాలు = మొత్తం సామర్థ్యం - నిల్వ ఉన్న బస్తాలు - రిజర్వ్ బస్తాలు',
    },
    calculator: {
      title: 'మిర్చి నిల్వ అద్దె కాలిక్యులేటర్',
      subtitle: 'రోజువారీ బస్తా అద్దె మరియు హమాలీ ఛార్జీలతో మొత్తం ఖర్చును అంచనా వేయండి.',
      bagsLabel: 'మిర్చి బస్తాల సంఖ్య',
      daysLabel: 'నిల్వ రోజులు',
      dailyRateLabel: 'ఒక బస్తా రోజువారీ అద్దె (₹)',
      loadingLabel: 'లోడింగ్ ఛార్జ్ / బస్తా (₹)',
      unloadingLabel: 'అన్‌లోడింగ్ ఛార్జ్ / బస్తా (₹)',
      additionalLabel: 'అదనపు ఛార్జీలు (₹)',
      dailyTotal: 'రోజువారీ మొత్తం అద్దె',
      monthlyEst: 'నెలవారీ అంచనా (30 రోజులు)',
      rentSubtotal: 'నిల్వ అద్దె మొత్తం',
      loadingTotal: 'మొత్తం లోడింగ్ ఛార్జీలు',
      unloadingTotal: 'మొత్తం అన్‌లోడింగ్ ఛార్జీలు',
      finalTotal: 'తుది అంచనా మొత్తం',
      sampleNotice: 'నమూనా లెక్క ఉదాహరణ: 55 బస్తాలు × ₹5/రోజు × 30 రోజులు = ₹8,250 (నమూనా మాత్రమే)',
    },
    assistant: {
      title: 'మిర్చి స్టోరేజ్ సహాయకుడు',
      subtitle: 'ధృవీకరించిన గిడ్డంగులు, అద్దె వివరాలు లేదా బుకింగ్ గురించి తెలుగు లేదా ఇంగ్లీష్‌లో అడగండి.',
      placeholder: 'గుంటూరు, పల్నాడు, కర్నూలు జిల్లాలలో ఖాళీ నిల్వ లేదా అద్దె గురించి అడగండి...',
      send: 'పంపండి',
      quickPrompts: [
        'ప్రస్తుతం ఏ ధృవీకరించిన కోల్డ్ స్టోరేజ్‌లలో ఖాళీ బస్తాలు ఉన్నాయి?',
        '100 బస్తాలకు 30 రోజులకు అద్దె ఎలా లెక్కిస్తారు?',
        'బుకింగ్ అభ్యర్థన మరియు బస్తాల రాక ప్రక్రియ ఎలా జరుగుతుంది?',
        'Which verified storages are available across Andhra Pradesh?',
      ],
    },
    emptyStates: {
      noStorages: 'మీ ఫిల్టర్‌కు సరిపోయే ధృవీకరించిన స్టోరేజ్‌లు ప్రస్తుతం లేవు.',
      noStoragesSub:
        'అడ్మిన్ ఆమోదించిన నిజమైన స్టోరేజ్‌లు మాత్రమే ఇక్కడ కనిపిస్తాయి. యజమానులు ఓనర్ పోర్టల్‌లో కొత్త స్టోరేజ్‌ను నమోదు చేయవచ్చు.',
      noBookings: 'ఇంకా బుకింగ్ అభ్యర్థనలు లేవు.',
    },
  },
} as const;

export function getTranslator(lang: Language) {
  return TRANSLATIONS[lang];
}
