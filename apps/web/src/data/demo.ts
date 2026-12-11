import type { Mcq, McqCountPref, NotesData, NotesLang, NotesStyle, Section } from '@/lib/types'

export const DEMO_VIDEO = {
  videoId: 'sQK3Yr4Sc_k',
  title: {
    en: 'Photosynthesis — Crash Course Biology #8',
    hi: 'प्रकाश संश्लेषण — Crash Course Biology #8',
    hinglish: 'Photosynthesis — Crash Course Biology #8'
  } as Record<NotesLang, string>,
  channel: 'CrashCourse',
  durationSec: 795,
  thumbnail: '/demo/thumb.svg',
  url: 'https://www.youtube.com/watch?v=sQK3Yr4Sc_k'
}

interface DemoContent {
  overview: string
  sections: Section[]
  summary: string[]
  mcqs: Mcq[]
}

const en: DemoContent = {
  overview:
    'Photosynthesis is the process green plants use to convert light energy into chemical energy. This chapter covers the site of the reaction, the light-dependent and light-independent stages, and the factors that control the rate. Every board question on this topic starts from the balanced equation and the chloroplast diagram.',
  sections: [
    {
      heading: 'Photosynthesis: the big picture',
      startTime: 0,
      points: [
        'Green plants prepare their own food using sunlight, carbon dioxide and water — this is photosynthesis.',
        'Light energy is trapped by chlorophyll and stored as chemical energy in glucose.',
        'The reaction happens mainly in the leaves, inside organelles called chloroplasts.',
        'It is an anabolic (building) and endothermic (energy-storing) process.'
      ],
      formulas: [
        {
          name: 'Overall equation',
          formula: '6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O',
          note: 'In the presence of chlorophyll and sunlight.'
        }
      ],
      definitions: [
        {
          term: 'Photosynthesis',
          meaning:
            'The process by which green plants synthesise carbohydrates from CO₂ and water using light energy absorbed by chlorophyll, releasing oxygen.'
        }
      ],
      yaadRakho: [
        'Oxygen released during photosynthesis comes from water, not from CO₂.',
        'Photosynthesis converts light energy → chemical energy.',
        'It happens in two stages: light reaction and dark reaction.'
      ],
      examTip:
        'Write the equation with chlorophyll written above the arrow. A definition + balanced equation is usually a 2-mark question.'
    },
    {
      heading: 'Where it happens: the chloroplast',
      startTime: 120,
      points: [
        'Chloroplast has a fluid-filled stroma and stacks of thylakoid membranes called grana.',
        'Chlorophyll absorbs mostly blue-violet and red light; green light is reflected, so leaves look green.',
        'Stomata on the lower surface let CO₂ in and O₂ out; guard cells open and close them.',
        'Xylem carries water up to the leaf, phloem carries the glucose away.'
      ],
      definitions: [
        {
          term: 'Grana',
          meaning: 'Stacks of thylakoid membranes inside the chloroplast that hold chlorophyll and the light-harvesting proteins.'
        },
        {
          term: 'Stroma',
          meaning: 'The fluid matrix of the chloroplast where the dark reaction (Calvin cycle) takes place.'
        }
      ],
      yaadRakho: [
        'Light reaction → thylakoid membrane.',
        'Dark reaction → stroma.',
        'Guard cells swell with water to open the stomata.'
      ],
      examTip: 'A labelled chloroplast diagram (grana, stroma, thylakoid) is worth easy marks. Practise it twice.'
    },
    {
      heading: 'Light reaction (photochemical phase)',
      startTime: 255,
      points: [
        'Takes place in the thylakoid membranes and needs light directly.',
        'Photosystem II (P680) splits water into electrons, protons and oxygen — photolysis of water.',
        'Electrons pass through an electron transport chain to Photosystem I (P700).',
        'The final products are ATP, NADPH and oxygen; ATP and NADPH together are the assimilatory power.'
      ],
      formulas: [
        {
          name: 'Photolysis of water',
          formula: '2H₂O → 4H⁺ + 4e⁻ + O₂',
          note: 'Driven by light energy at PS II.'
        }
      ],
      definitions: [
        {
          term: 'Photophosphorylation',
          meaning: 'The synthesis of ATP from ADP and inorganic phosphate using light energy during the light reaction.'
        }
      ],
      yaadRakho: [
        'PS II comes first in the electron path, PS I second — but they are named in reverse order of discovery.',
        'Electron flow: PS II → plastoquinone → cytochrome → PS I → NADP⁺.',
        'No light means no ATP, no NADPH, so the Calvin cycle stops too.'
      ],
      examTip:
        'The Z-scheme diagram plus the difference between light and dark reactions are repeated 3-mark questions. Keep the arrows one-directional.'
    },
    {
      heading: 'Dark reaction: the Calvin cycle',
      startTime: 456,
      points: [
        'Happens in the stroma and does not need light directly, but uses the ATP and NADPH from the light reaction.',
        'Three steps: carbon fixation, reduction and regeneration of RuBP.',
        'RuBisCO fixes CO₂ onto RuBP, producing two molecules of 3-phosphoglyceric acid (3-PGA).',
        'Six turns of the cycle produce one molecule of glucose.'
      ],
      questions: [
        {
          question: 'What does RuBisCO fix, and what is the first stable product?',
          answer: 'RuBisCO fixes CO₂ onto RuBP and produces two molecules of 3-PGA — the first stable 3-carbon product.'
        },
        {
          question: 'How many turns of the Calvin cycle make one glucose?',
          answer: 'Six turns: three CO₂ are needed for one G3P, and two G3P molecules make one glucose.'
        }
      ],
      formulas: [
        {
          name: 'Carbon fixation',
          formula: 'CO₂ + RuBP → 2 × 3-PGA',
          note: 'Catalysed by the enzyme RuBisCO.'
        }
      ],
      definitions: [
        {
          term: 'RuBisCO',
          meaning:
            'Ribulose bisphosphate carboxylase/oxygenase — the enzyme that fixes CO₂ in the Calvin cycle; the most abundant enzyme on Earth.'
        }
      ],
      yaadRakho: [
        'First stable product of the Calvin cycle is 3-carbon PGA, so it is called the C3 pathway.',
        'Dark reaction is light-independent, not light-requiring.',
        '3 CO₂ are needed for one G3P; 6 turns give one glucose.'
      ],
      examTip: 'Label the three phases of the Calvin cycle in a circle. Examiners look for "fixation → reduction → regeneration".'
    },
    {
      heading: 'Factors and C3 vs C4 plants',
      startTime: 618,
      points: [
        'Light intensity, CO₂ concentration, temperature and water availability limit the rate — Blackman’s law of limiting factors.',
        'C3 plants (rice, wheat) fix CO₂ directly with RuBisCO; photorespiration increases in hot, dry weather.',
        'C4 plants (maize, sugarcane) first fix CO₂ into a 4-carbon compound using PEP carboxylase, then pass it to RuBisCO.',
        'C4 plants concentrate CO₂ around RuBisCO, so they lose less carbon and grow faster in heat.'
      ],
      tables: [
        {
          title: 'C3 vs C4 plants',
          headers: ['Feature', 'C3 plants', 'C4 plants'],
          rows: [
            ['First stable product', '3-PGA (3 carbon)', 'Oxaloacetate (4 carbon)'],
            ['CO₂ fixing enzyme', 'RuBisCO', 'PEP carboxylase, then RuBisCO'],
            ['Photorespiration', 'High', 'Almost negligible'],
            ['Examples', 'Rice, wheat, pea', 'Maize, sugarcane, sorghum']
          ]
        }
      ],
      definitions: [
        {
          term: 'Law of limiting factors',
          meaning: 'The rate of a process is limited by the factor that is in shortest supply relative to need.'
        }
      ],
      yaadRakho: [
        'In C4 plants the Calvin cycle happens in bundle-sheath cells.',
        'Stomata close in the dark to save water, which also stops CO₂ entry.',
        'Photosynthesis is highest around 25–35 °C for most crop plants.'
      ],
      examTip: 'Memorise the C3/C4 table — one line from it is almost always worth 1 mark.'
    }
  ],
  summary: [
    'Photosynthesis converts light energy into chemical energy stored in glucose.',
    'Equation: 6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O (chlorophyll + sunlight).',
    'Chloroplast is the site: thylakoids for light reaction, stroma for dark reaction.',
    'Light reaction produces ATP, NADPH and O₂; water is the source of the released oxygen.',
    'PS II (P680) splits water; electrons flow to PS I (P700) through the Z-scheme.',
    'Calvin cycle fixes CO₂ with RuBisCO; the first stable product is 3-PGA.',
    'Six turns of the Calvin cycle yield one glucose molecule.',
    'C4 plants use PEP carboxylase first and avoid photorespiration.',
    'Maize and sugarcane are C4; rice and wheat are C3.',
    'Light, CO₂, temperature and water all limit the rate of photosynthesis.',
    'Guard cells control stomatal opening and therefore CO₂ entry.',
    'Exam focus: equation, chloroplast diagram, Z-scheme, Calvin cycle, C3 vs C4 table.'
  ],
  mcqs: [
    {
      question: 'Which gas is released during photosynthesis and from which molecule does it come?',
      options: ['CO₂, from glucose', 'O₂, from water', 'O₂, from CO₂', 'CO₂, from RuBP'],
      correctIndex: 1,
      explanation:
        'Photolysis of water at photosystem II releases oxygen. The isotope experiment with H₂¹⁸O proved the oxygen comes from water.',
      timestamp: 267,
      difficulty: 'easy'
    },
    {
      question: 'The light reaction takes place in which part of the chloroplast?',
      options: ['Stroma', 'Thylakoid membrane', 'Outer membrane', 'Intermembrane space'],
      correctIndex: 1,
      explanation:
        'Thylakoid membranes hold photosystems I and II, so light absorption and electron transport happen there. The stroma is for the Calvin cycle.',
      timestamp: 258,
      difficulty: 'easy'
    },
    {
      question: 'What is the first stable product of the Calvin cycle?',
      options: ['Oxaloacetic acid', '3-phosphoglyceric acid', 'RuBP', 'Glucose'],
      correctIndex: 1,
      explanation:
        'RuBisCO fixes CO₂ onto RuBP and immediately forms two 3-PGA molecules. Because the first stable product has 3 carbons, the pathway is C3.',
      timestamp: 474,
      difficulty: 'easy'
    },
    {
      question: 'Which enzyme fixes CO₂ in C4 plants?',
      options: ['RuBisCO', 'PEP carboxylase', 'ATP synthase', 'Catalase'],
      correctIndex: 1,
      explanation:
        'C4 plants use PEP carboxylase in mesophyll cells to make oxaloacetate. RuBisCO then works in bundle-sheath cells where CO₂ is concentrated.',
      timestamp: 636,
      difficulty: 'medium'
    },
    {
      question: 'How many turns of the Calvin cycle are needed to make one glucose molecule?',
      options: ['1', '3', '6', '12'],
      correctIndex: 2,
      explanation:
        'Each turn fixes one CO₂, and glucose has six carbons, so six turns are needed. Three turns give one G3P.',
      timestamp: 516,
      difficulty: 'medium'
    },
    {
      question: 'Which pigment mainly absorbs blue-violet and red light?',
      options: ['Carotene', 'Chlorophyll', 'Anthocyanin', 'Xanthophyll'],
      correctIndex: 1,
      explanation:
        'Chlorophyll a and b absorb blue-violet and red wavelengths. Green light is mostly reflected, which is why leaves look green.',
      timestamp: 129,
      difficulty: 'easy'
    },
    {
      question: 'The Z-scheme describes which process?',
      options: [
        'Electron flow from PS II to PS I',
        'Regeneration of RuBP',
        'Opening of stomata',
        'Breakdown of glucose'
      ],
      correctIndex: 0,
      explanation:
        'The Z-scheme traces electrons from water at PS II through the carriers to PS I and finally NADP⁺. The energy profile resembles the letter Z.',
      timestamp: 312,
      difficulty: 'medium'
    },
    {
      question: 'What are ATP and NADPH together called in photosynthesis?',
      options: ['Assimilatory power', 'Limiting factor', 'Photolysis products', 'Reducing sugars'],
      correctIndex: 0,
      explanation:
        'ATP and NADPH produced in the light reaction power CO₂ fixation in the Calvin cycle. Together they are called assimilatory power.',
      timestamp: 366,
      difficulty: 'medium'
    },
    {
      question: 'At high temperature, which process reduces the yield of C3 plants?',
      options: ['Photorespiration', 'Photolysis', 'Photophosphorylation', 'Transpiration only'],
      correctIndex: 0,
      explanation:
        'At high temperature RuBisCO binds O₂ instead of CO₂, wasting carbon in photorespiration. C4 plants avoid this by concentrating CO₂.',
      timestamp: 672,
      difficulty: 'hard'
    },
    {
      question: 'Which pair correctly lists a C3 and a C4 plant?',
      options: ['Rice and maize', 'Maize and sugarcane', 'Wheat and rice', 'Sugarcane and sorghum'],
      correctIndex: 0,
      explanation:
        'Rice is C3 (first product 3-PGA) while maize is C4 (first product oxaloacetate). Both are crop plants commonly used in board questions.',
      timestamp: 684,
      difficulty: 'easy'
    }
  ]
}

const hi: DemoContent = {
  overview:
    'प्रकाश संश्लेषण वह प्रक्रिया है जिसमें हरे पौधे प्रकाश ऊर्जा को रासायनिक ऊर्जा में बदलते हैं। इस चैप्टर में क्रिया का स्थान, प्रकाश अभिक्रिया, अंधकार अभिक्रिया और दर को प्रभावित करने वाले कारक पढ़ेंगे। बोर्ड में हर प्रश्न संतुलित समीकरण और क्लोरोप्लास्ट के चित्र से शुरू होता है।',
  sections: [
    {
      heading: 'प्रकाश संश्लेषण: पूरी तस्वीर',
      startTime: 0,
      points: [
        'हरे पौधे सूर्य की रोशनी, कार्बन डाइऑक्साइड और पानी से अपना भोजन बनाते हैं — यही प्रकाश संश्लेषण है।',
        'क्लोरोफ़िल प्रकाश ऊर्जा पकड़ता है और उसे ग्लूकोज़ में रासायनिक ऊर्जा के रूप में जमा करता है।',
        'यह क्रिया मुख्य रूप से पत्तियों में, क्लोरोप्लास्ट नामक अंगक में होती है।',
        'यह एक एनाबॉलिक (निर्माण) और ऊष्माशोषी (ऊर्जा लेने वाली) प्रक्रिया है।'
      ],
      formulas: [
        {
          name: 'कुल समीकरण',
          formula: '6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O',
          note: 'क्लोरोफ़िल और सूर्य के प्रकाश की उपस्थिति में।'
        }
      ],
      definitions: [
        {
          term: 'प्रकाश संश्लेषण',
          meaning:
            'वह प्रक्रिया जिसमें हरे पौधे क्लोरोफ़िल द्वारा अवशोषित प्रकाश ऊर्जा से CO₂ और जल की सहायता से कार्बोहाइड्रेट बनाते हैं और ऑक्सीजन छोड़ते हैं।'
        }
      ],
      yaadRakho: [
        'प्रकाश संश्लेषण में निकली ऑक्सीजन पानी से आती है, CO₂ से नहीं।',
        'प्रकाश ऊर्जा → रासायनिक ऊर्जा में बदलती है।',
        'यह दो चरणों में होता है: प्रकाश अभिक्रिया और अंधकार अभिक्रिया।'
      ],
      examTip: 'समीकरण लिखते समय तीर के ऊपर क्लोरोफ़िल लिखें। परिभाषा + संतुलित समीकरण आमतौर पर 2 अंक का प्रश्न होता है।'
    },
    {
      heading: 'कहाँ होती है: क्लोरोप्लास्ट',
      startTime: 120,
      points: [
        'क्लोरोप्लास्ट में द्रव से भरा स्ट्रोमा और थाइलेकॉइड झिल्लियों के ढेर (ग्रेना) होते हैं।',
        'क्लोरोफ़िल मुख्य रूप से नीली-बैंगनी और लाल रोशनी सोखता है; हरी रोशनी परावर्तित होती है, इसलिए पत्तियाँ हरी दिखती हैं।',
        'पत्ती की निचली सतह पर स्टोमेटा CO₂ अंदर और O₂ बाहर जाने देते हैं; गार्ड कोशिकाएँ इन्हें खोलती-बंद करती हैं।',
        'जाइलम पानी ऊपर पहुँचाता है और फ्लोएम ग्लूकोज़ को दूसरे भागों तक ले जाता है।'
      ],
      definitions: [
        {
          term: 'ग्रेना',
          meaning: 'क्लोरोप्लास्ट के अंदर थाइलेकॉइड झिल्लियों के ढेर, जिनमें क्लोरोफ़िल और प्रकाश-संग्राहक प्रोटीन होते हैं।'
        },
        {
          term: 'स्ट्रोमा',
          meaning: 'क्लोरोप्लास्ट का तरल भाग जहाँ अंधकार अभिक्रिया (कैल्विन चक्र) होती है।'
        }
      ],
      yaadRakho: [
        'प्रकाश अभिक्रिया → थाइलेकॉइड झिल्ली।',
        'अंधकार अभिक्रिया → स्ट्रोमा।',
        'गार्ड कोशिकाएँ पानी से फूलकर स्टोमेटा खोलती हैं।'
      ],
      examTip: 'लेबल वाला क्लोरोप्लास्ट चित्र (ग्रेना, स्ट्रोमा, थाइलेकॉइड) आसान अंक देता है। दो बार अभ्यास करें।'
    },
    {
      heading: 'प्रकाश अभिक्रिया',
      startTime: 255,
      points: [
        'यह थाइलेकॉइड झिल्ली में होती है और सीधे प्रकाश की ज़रूरत होती है।',
        'फोटोसिस्टम II (P680) पानी को तोड़कर इलेक्ट्रॉन, प्रोटॉन और ऑक्सीजन बनाता है — जल का प्रकाश अपघटन।',
        'इलेक्ट्रॉन इलेक्ट्रॉन ट्रांसपोर्ट चेन से होकर फोटोसिस्टम I (P700) तक पहुँचते हैं।',
        'अंतिम उत्पाद ATP, NADPH और ऑक्सीजन हैं; ATP और NADPH को साथ में आत्मसाती शक्ति कहते हैं।'
      ],
      formulas: [
        {
          name: 'जल का प्रकाश अपघटन',
          formula: '2H₂O → 4H⁺ + 4e⁻ + O₂',
          note: 'PS II पर प्रकाश ऊर्जा से होता है।'
        }
      ],
      definitions: [
        {
          term: 'प्रकाश फॉस्फोरिलीकरण',
          meaning: 'प्रकाश अभिक्रिया में प्रकाश ऊर्जा की सहायता से ADP और अकार्बनिक फॉस्फेट से ATP बनने की क्रिया।'
        }
      ],
      yaadRakho: [
        'इलेक्ट्रॉन पथ में PS II पहले आता है, PS I बाद में — नाम खोज के क्रम से उल्टे हैं।',
        'इलेक्ट्रॉन प्रवाह: PS II → प्लास्टोक्विनोन → साइटोक्रोम → PS I → NADP⁺।',
        'प्रकाश न हो तो ATP और NADPH नहीं बनेंगे, कैल्विन चक्र भी रुक जाएगा।'
      ],
      examTip: 'Z-स्कीम चित्र और प्रकाश–अंधकार अभिक्रिया का अंतर बार-बार 3 अंक में पूछा जाता है। तीर एक ही दिशा में रखें।'
    },
    {
      heading: 'अंधकार अभिक्रिया: कैल्विन चक्र',
      startTime: 456,
      points: [
        'यह स्ट्रोमा में होती है और सीधे प्रकाश पर निर्भर नहीं, पर प्रकाश अभिक्रिया के ATP और NADPH से चलती है।',
        'तीन चरण: कार्बन स्थिरीकरण, अपचयन और RuBP का पुनर्जनन।',
        'RuBisCO, RuBP पर CO₂ जोड़ता है और 3-फॉस्फोग्लिसरिक अम्ल (3-PGA) के दो अणु बनते हैं।',
        'चक्र के छह चक्कर से ग्लूकोज़ का एक अणु बनता है।'
      ],
      questions: [
        {
          question: 'RuBisCO क्या स्थिर करता है और पहला स्थिर उत्पाद क्या बनता है?',
          answer: 'RuBisCO, RuBP पर CO₂ जोड़ता है और 3-PGA के दो अणु बनते हैं — यही पहला स्थिर 3-कार्बन उत्पाद है।'
        },
        {
          question: 'एक ग्लूकोज़ बनाने के लिए कैल्विन चक्र के कितने चक्कर चाहिए?',
          answer: 'छह चक्कर — एक G3P के लिए 3 CO₂ चाहिए, और दो G3P से एक ग्लूकोज़ बनता है।'
        }
      ],
      formulas: [
        {
          name: 'कार्बन स्थिरीकरण',
          formula: 'CO₂ + RuBP → 2 × 3-PGA',
          note: 'एंज़ाइम RuBisCO द्वारा।'
        }
      ],
      definitions: [
        {
          term: 'RuBisCO',
          meaning:
            'राइबुलोज़ बिसफॉस्फेट कार्बोक्सिलेज़/ऑक्सीजिनेज़ — कैल्विन चक्र में CO₂ स्थिर करने वाला एंज़ाइम; पृथ्वी पर सबसे प्रचुर एंज़ाइम।'
        }
      ],
      yaadRakho: [
        'कैल्विन चक्र का पहला स्थिर उत्पाद 3-कार्बन 3-PGA है, इसलिए इसे C3 पथ कहते हैं।',
        'अंधकार अभिक्रिया प्रकाश-स्वतंत्र है, प्रकाश-रहित नहीं।',
        'एक G3P के लिए 3 CO₂; एक ग्लूकोज़ के लिए 6 चक्कर।'
      ],
      examTip: 'कैल्विन चक्र को गोल चक्र में तीन चरणों के साथ लिखें। परीक्षक "स्थिरीकरण → अपचयन → पुनर्जनन" ढूँढ़ते हैं।'
    },
    {
      heading: 'कारक और C3 बनाम C4 पौधे',
      startTime: 618,
      points: [
        'प्रकाश की तीव्रता, CO₂ की मात्रा, तापमान और पानी की उपलब्धता दर को सीमित करते हैं — ब्लैकमैन का सीमित कारक नियम।',
        'C3 पौधे (धान, गेहूँ) सीधे RuBisCO से CO₂ स्थिर करते हैं; गर्म मौसम में प्रकाश श्वसन बढ़ता है।',
        'C4 पौधे (मक्का, गन्ना) पहले PEP कार्बोक्सिलेज़ से 4-कार्बन यौगिक बनाते हैं, फिर RuBisCO तक CO₂ पहुँचाते हैं।',
        'C4 पौधे RuBisCO के आसपास CO₂ केंद्रित रखते हैं, इसलिए गर्मी में भी तेज़ बढ़ते हैं।'
      ],
      tables: [
        {
          title: 'C3 बनाम C4 पौधे',
          headers: ['लक्षण', 'C3 पौधे', 'C4 पौधे'],
          rows: [
            ['पहला स्थिर उत्पाद', '3-PGA (3 कार्बन)', 'ऑक्सैलोएसीटेट (4 कार्बन)'],
            ['CO₂ स्थिर करने वाला एंज़ाइम', 'RuBisCO', 'PEP कार्बोक्सिलेज़, फिर RuBisCO'],
            ['प्रकाश श्वसन', 'अधिक', 'लगभग नगण्य'],
            ['उदाहरण', 'धान, गेहूँ, मटर', 'मक्का, गन्ना, ज्वार']
          ]
        }
      ],
      definitions: [
        {
          term: 'सीमित कारक नियम',
          meaning: 'किसी प्रक्रिया की दर उस कारक से तय होती है जो आवश्यकता की तुलना में सबसे कम उपलब्ध हो।'
        }
      ],
      yaadRakho: [
        'C4 पौधों में कैल्विन चक्र बंडल शीथ कोशिकाओं में होता है।',
        'अंधेरे में स्टोमेटा बंद होते हैं, जिससे CO₂ भी रुक जाती है।',
        'अधिकतर फ़सलों में प्रकाश संश्लेषण 25–35 °C पर सर्वाधिक होता है।'
      ],
      examTip: 'C3/C4 तालिका याद रखें — इसकी एक लाइन लगभग हमेशा 1 अंक की होती है।'
    }
  ],
  summary: [
    'प्रकाश संश्लेषण प्रकाश ऊर्जा को ग्लूकोज़ में रासायनिक ऊर्जा में बदलता है।',
    'समीकरण: 6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O (क्लोरोफ़िल + सूर्य प्रकाश)।',
    'क्लोरोप्लास्ट स्थल है: प्रकाश अभिक्रिया थाइलेकॉइड में, अंधकार अभिक्रिया स्ट्रोमा में।',
    'प्रकाश अभिक्रिया ATP, NADPH और O₂ देती है; ऑक्सीजन पानी से आती है।',
    'PS II (P680) पानी तोड़ता है; इलेक्ट्रॉन Z-स्कीम से PS I (P700) तक जाते हैं।',
    'कैल्विन चक्र में RuBisCO CO₂ स्थिर करता है; पहला उत्पाद 3-PGA है।',
    'कैल्विन चक्र के छह चक्कर से एक ग्लूकोज़ बनता है।',
    'C4 पौधे पहले PEP कार्बोक्सिलेज़ इस्तेमाल करते हैं और प्रकाश श्वसन से बचते हैं।',
    'मक्का और गन्ना C4 हैं; धान और गेहूँ C3 हैं।',
    'प्रकाश, CO₂, तापमान और पानी मिलकर दर तय करते हैं।',
    'गार्ड कोशिकाएँ स्टोमेटा खोलकर CO₂ का प्रवेश नियंत्रित करती हैं।',
    'परीक्षा फोकस: समीकरण, क्लोरोप्लास्ट चित्र, Z-स्कीम, कैल्विन चक्र, C3/C4 तालिका।'
  ],
  mcqs: [
    {
      question: 'प्रकाश संश्लेषण में कौन सी गैस निकलती है और वह किस अणु से आती है?',
      options: ['CO₂, ग्लूकोज़ से', 'O₂, पानी से', 'O₂, CO₂ से', 'CO₂, RuBP से'],
      correctIndex: 1,
      explanation: 'फोटोसिस्टम II पर जल के प्रकाश अपघटन से ऑक्सीजन निकलती है। H₂¹⁸O वाले प्रयोग से सिद्ध हुआ कि ऑक्सीजन पानी से आती है।',
      timestamp: 267,
      difficulty: 'easy'
    },
    {
      question: 'प्रकाश अभिक्रिया क्लोरोप्लास्ट के किस भाग में होती है?',
      options: ['स्ट्रोमा', 'थाइलेकॉइड झिल्ली', 'बाहरी झिल्ली', 'अंतरझिल्ली स्थान'],
      correctIndex: 1,
      explanation: 'थाइलेकॉइड झिल्ली में फोटोसिस्टम I और II होते हैं, इसलिए प्रकाश अवशोषण और इलेक्ट्रॉन परिवहन वहीं होता है।',
      timestamp: 258,
      difficulty: 'easy'
    },
    {
      question: 'कैल्विन चक्र का पहला स्थिर उत्पाद क्या है?',
      options: ['ऑक्सैलोएसीटिक अम्ल', '3-फॉस्फोग्लिसरिक अम्ल', 'RuBP', 'ग्लूकोज़'],
      correctIndex: 1,
      explanation: 'RuBisCO, RuBP पर CO₂ जोड़कर तुरंत दो 3-PGA अणु बनाता है। पहला स्थिर उत्पाद 3 कार्बन का है, इसलिए इसे C3 पथ कहते हैं।',
      timestamp: 474,
      difficulty: 'easy'
    },
    {
      question: 'C4 पौधों में CO₂ कौन सा एंज़ाइम स्थिर करता है?',
      options: ['RuBisCO', 'PEP कार्बोक्सिलेज़', 'ATP सिंथेज़', 'कैटेलेज़'],
      correctIndex: 1,
      explanation: 'C4 पौधे मेसोफ़िल कोशिकाओं में PEP कार्बोक्सिलेज़ से ऑक्सैलोएसीटेट बनाते हैं। RuBisCO बाद में बंडल शीथ में काम करता है।',
      timestamp: 636,
      difficulty: 'medium'
    },
    {
      question: 'एक ग्लूकोज़ बनाने के लिए कैल्विन चक्र के कितने चक्कर चाहिए?',
      options: ['1', '3', '6', '12'],
      correctIndex: 2,
      explanation: 'हर चक्कर में एक CO₂ स्थिर होती है और ग्लूकोज़ में छह कार्बन होते हैं, इसलिए छह चक्कर चाहिए। तीन चक्कर से एक G3P बनता है।',
      timestamp: 516,
      difficulty: 'medium'
    },
    {
      question: 'कौन सा वर्णक मुख्य रूप से नीली-बैंगनी और लाल रोशनी सोखता है?',
      options: ['कैरोटीन', 'क्लोरोफ़िल', 'एंथोसायनिन', 'ज़ैंथोफ़िल'],
      correctIndex: 1,
      explanation: 'क्लोरोफ़िल a और b नीली-बैंगनी तथा लाल तरंगदैर्ध्य सोखते हैं। हरी रोशनी परावर्तित होती है, इसलिए पत्तियाँ हरी दिखती हैं।',
      timestamp: 129,
      difficulty: 'easy'
    },
    {
      question: 'Z-स्कीम किस प्रक्रिया को दर्शाती है?',
      options: ['PS II से PS I तक इलेक्ट्रॉन प्रवाह', 'RuBP का पुनर्जनन', 'स्टोमेटा खुलना', 'ग्लूकोज़ का टूटना'],
      correctIndex: 0,
      explanation: 'Z-स्कीम में इलेक्ट्रॉन PS II पर पानी से निकलकर वाहकों से PS I और अंत में NADP⁺ तक जाते हैं। ऊर्जा प्रोफ़ाइल Z जैसी दिखती है।',
      timestamp: 312,
      difficulty: 'medium'
    },
    {
      question: 'प्रकाश संश्लेषण में ATP और NADPH को साथ में क्या कहते हैं?',
      options: ['आत्मसाती शक्ति', 'सीमित कारक', 'प्रकाश अपघटन उत्पाद', 'अपचयी शर्करा'],
      correctIndex: 0,
      explanation: 'प्रकाश अभिक्रिया में बने ATP और NADPH कैल्विन चक्र में CO₂ स्थिरीकरण चलाते हैं। इन्हें साथ में आत्मसाती शक्ति कहते हैं।',
      timestamp: 366,
      difficulty: 'medium'
    },
    {
      question: 'अधिक तापमान पर C3 पौधों की उपज किस प्रक्रिया से घटती है?',
      options: ['प्रकाश श्वसन', 'प्रकाश अपघटन', 'प्रकाश फॉस्फोरिलीकरण', 'केवल वाष्पोत्सर्जन'],
      correctIndex: 0,
      explanation: 'अधिक तापमान पर RuBisCO CO₂ की जगह O₂ बाँध लेता है और कार्बन प्रकाश श्वसन में बर्बाद होता है। C4 पौधे CO₂ केंद्रित करके इससे बचते हैं।',
      timestamp: 672,
      difficulty: 'hard'
    },
    {
      question: 'कौन सा जोड़ा C3 और C4 पौधे का सही उदाहरण है?',
      options: ['धान और मक्का', 'मक्का और गन्ना', 'गेहूँ और धान', 'गन्ना और ज्वार'],
      correctIndex: 0,
      explanation: 'धान C3 है (पहला उत्पाद 3-PGA) और मक्का C4 है (पहला उत्पाद ऑक्सैलोएसीटेट)। दोनों बोर्ड प्रश्नों में आम हैं।',
      timestamp: 684,
      difficulty: 'easy'
    }
  ]
}

const hinglish: DemoContent = {
  overview:
    'Photosynthesis wo process hai jisme green plants light energy ko chemical energy mein badalte hain. Is chapter mein reaction ki jagah, light reaction, dark reaction aur rate ko control karne wale factors cover honge. Board ka har question balanced equation aur chloroplast diagram se shuru hota hai.',
  sections: [
    {
      heading: 'Photosynthesis: poori picture',
      startTime: 0,
      points: [
        'Green plants sunlight, carbon dioxide aur paani se apna khana banate hain — yahi photosynthesis hai.',
        'Chlorophyll light energy pakadta hai aur use glucose mein chemical energy ke roop mein store karta hai.',
        'Ye reaction mainly pattiyon ke andar chloroplast naam ke organelle mein hoti hai.',
        'Ye anabolic (banne wala) aur endothermic (energy lene wala) process hai.'
      ],
      formulas: [
        {
          name: 'Overall equation',
          formula: '6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O',
          note: 'Chlorophyll aur sunlight ki presence mein.'
        }
      ],
      definitions: [
        {
          term: 'Photosynthesis',
          meaning:
            'Wo process jisme green plants chlorophyll se absorbed light energy ki madad se CO₂ aur paani se carbohydrates banate hain aur oxygen release karte hain.'
        }
      ],
      yaadRakho: [
        'Photosynthesis mein nikli oxygen paani se aati hai, CO₂ se nahi.',
        'Light energy → chemical energy mein convert hoti hai.',
        'Do stages hoti hain: light reaction aur dark reaction.'
      ],
      examTip: 'Equation likhte waqt arrow ke upar chlorophyll likho. Definition + balanced equation usually 2 marks ka question hota hai.'
    },
    {
      heading: 'Kahan hoti hai: chloroplast',
      startTime: 120,
      points: [
        'Chloroplast mein fluid wala stroma aur thylakoid membranes ke stacks (grana) hote hain.',
        'Chlorophyll mainly blue-violet aur red light absorb karta hai; green light reflect hoti hai, isliye pattiyan green dikhti hain.',
        'Patti ki lower surface par stomata CO₂ andar aur O₂ bahar jaane dete hain; guard cells inko open-close karte hain.',
        'Xylem paani upar pahunchata hai aur phloem glucose ko baaki parts tak le jaata hai.'
      ],
      definitions: [
        {
          term: 'Grana',
          meaning: 'Chloroplast ke andar thylakoid membranes ke stacks, jinme chlorophyll aur light-harvesting proteins hote hain.'
        },
        {
          term: 'Stroma',
          meaning: 'Chloroplast ka fluid part jahan dark reaction (Calvin cycle) hoti hai.'
        }
      ],
      yaadRakho: [
        'Light reaction → thylakoid membrane.',
        'Dark reaction → stroma.',
        'Guard cells paani se phool kar stomata kholte hain.'
      ],
      examTip: 'Labelled chloroplast diagram (grana, stroma, thylakoid) easy marks deta hai. Do baar practice karo.'
    },
    {
      heading: 'Light reaction',
      startTime: 255,
      points: [
        'Ye thylakoid membrane mein hoti hai aur directly light chahiye.',
        'Photosystem II (P680) paani todta hai — electrons, protons aur oxygen bante hain (photolysis of water).',
        'Electrons electron transport chain se hote hue Photosystem I (P700) tak jaate hain.',
        'Final products ATP, NADPH aur oxygen hain; ATP + NADPH ko assimilatory power kehte hain.'
      ],
      formulas: [
        {
          name: 'Photolysis of water',
          formula: '2H₂O → 4H⁺ + 4e⁻ + O₂',
          note: 'PS II par light energy se hota hai.'
        }
      ],
      definitions: [
        {
          term: 'Photophosphorylation',
          meaning: 'Light reaction mein light energy ki madad se ADP aur inorganic phosphate se ATP banne ki kriya.'
        }
      ],
      yaadRakho: [
        'Electron path mein PS II pehle aata hai, PS I baad mein — naam discovery ke order se ulta hai.',
        'Electron flow: PS II → plastoquinone → cytochrome → PS I → NADP⁺.',
        'Light nahi hogi to ATP/NADPH nahi banenge aur Calvin cycle bhi ruk jayega.'
      ],
      examTip: 'Z-scheme diagram aur light vs dark reaction ka difference 3-mark question mein repeat hota hai. Arrows ek hi direction mein rakho.'
    },
    {
      heading: 'Dark reaction: Calvin cycle',
      startTime: 456,
      points: [
        'Ye stroma mein hoti hai aur directly light par depend nahi karti, par light reaction ke ATP aur NADPH use karti hai.',
        'Teen steps: carbon fixation, reduction aur RuBP ka regeneration.',
        'RuBisCO RuBP par CO₂ fix karta hai aur 3-phosphoglyceric acid (3-PGA) ke do molecules bante hain.',
        'Cycle ke chhe turns se glucose ka ek molecule banta hai.'
      ],
      questions: [
        {
          question: 'RuBisCO kya fix karta hai aur pehla stable product kya banta hai?',
          answer: 'RuBisCO RuBP par CO₂ fix karta hai aur 3-PGA ke do molecules banate hain — yahi pehla stable 3-carbon product hai.'
        },
        {
          question: 'Ek glucose banane ke liye Calvin cycle ke kitne turns chahiye?',
          answer: 'Chhe turns — ek G3P ke liye 3 CO₂ chahiye, aur do G3P se ek glucose banta hai.'
        }
      ],
      formulas: [
        {
          name: 'Carbon fixation',
          formula: 'CO₂ + RuBP → 2 × 3-PGA',
          note: 'Enzyme RuBisCO dwara.'
        }
      ],
      definitions: [
        {
          term: 'RuBisCO',
          meaning:
            'Ribulose bisphosphate carboxylase/oxygenase — Calvin cycle mein CO₂ fix karne wala enzyme; Earth par sabse zyada milne wala enzyme.'
        }
      ],
      yaadRakho: [
        'Calvin cycle ka pehla stable product 3-carbon 3-PGA hai, isliye ise C3 pathway kehte hain.',
        'Dark reaction light-independent hai, light-less nahi.',
        'Ek G3P ke liye 3 CO₂; ek glucose ke liye 6 turns.'
      ],
      examTip: 'Calvin cycle ko circle mein teen phases ke saath likho. Examiner "fixation → reduction → regeneration" dhoondte hain.'
    },
    {
      heading: 'Factors aur C3 vs C4 plants',
      startTime: 618,
      points: [
        'Light intensity, CO₂ concentration, temperature aur paani ka availability rate limit karte hain — Blackman ka law of limiting factors.',
        'C3 plants (rice, wheat) RuBisCO se seedha CO₂ fix karte hain; garmi mein photorespiration badh jaata hai.',
        'C4 plants (maize, sugarcane) pehle PEP carboxylase se 4-carbon compound banate hain, phir RuBisCO tak CO₂ pahunchate hain.',
        'C4 plants RuBisCO ke aas-paas CO₂ concentrate karte hain, isliye garmi mein bhi fast grow karte hain.'
      ],
      tables: [
        {
          title: 'C3 vs C4 plants',
          headers: ['Feature', 'C3 plants', 'C4 plants'],
          rows: [
            ['Pehla stable product', '3-PGA (3 carbon)', 'Oxaloacetate (4 carbon)'],
            ['CO₂ fix karne wala enzyme', 'RuBisCO', 'PEP carboxylase, phir RuBisCO'],
            ['Photorespiration', 'Zyada', 'Lagbhag negligible'],
            ['Examples', 'Rice, wheat, pea', 'Maize, sugarcane, sorghum']
          ]
        }
      ],
      definitions: [
        {
          term: 'Law of limiting factors',
          meaning: 'Kisi process ki rate us factor se decide hoti hai jo zaroorat ke hisaab se sabse kam available ho.'
        }
      ],
      yaadRakho: [
        'C4 plants mein Calvin cycle bundle-sheath cells mein hota hai.',
        'Andhere mein stomata band hote hain, isliye CO₂ bhi ruk jaati hai.',
        'Zyada crops mein photosynthesis 25–35 °C par maximum hota hai.'
      ],
      examTip: 'C3/C4 table yaad karo — iski ek line lagbhag hamesha 1 mark ki hoti hai.'
    }
  ],
  summary: [
    'Photosynthesis light energy ko glucose mein chemical energy mein badalta hai.',
    'Equation: 6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O (chlorophyll + sunlight).',
    'Chloroplast site hai: thylakoid mein light reaction, stroma mein dark reaction.',
    'Light reaction ATP, NADPH aur O₂ deti hai; oxygen paani se aati hai.',
    'PS II (P680) paani todta hai; electrons Z-scheme se PS I (P700) tak jaate hain.',
    'Calvin cycle mein RuBisCO CO₂ fix karta hai; pehla product 3-PGA hai.',
    'Calvin cycle ke 6 turns se ek glucose banta hai.',
    'C4 plants pehle PEP carboxylase use karte hain aur photorespiration se bachte hain.',
    'Maize aur sugarcane C4 hain; rice aur wheat C3 hain.',
    'Light, CO₂, temperature aur paani milkar rate decide karte hain.',
    'Guard cells stomata khol kar CO₂ entry control karte hain.',
    'Exam focus: equation, chloroplast diagram, Z-scheme, Calvin cycle, C3/C4 table.'
  ],
  mcqs: [
    {
      question: 'Photosynthesis mein kaunsi gas nikalti hai aur wo kis molecule se aati hai?',
      options: ['CO₂, glucose se', 'O₂, paani se', 'O₂, CO₂ se', 'CO₂, RuBP se'],
      correctIndex: 1,
      explanation: 'Photosystem II par water ke photolysis se oxygen nikalti hai. H₂¹⁸O wale experiment ne prove kiya ki oxygen paani se aati hai.',
      timestamp: 267,
      difficulty: 'easy'
    },
    {
      question: 'Light reaction chloroplast ke kis part mein hoti hai?',
      options: ['Stroma', 'Thylakoid membrane', 'Outer membrane', 'Intermembrane space'],
      correctIndex: 1,
      explanation: 'Thylakoid membrane mein photosystem I aur II hote hain, isliye light absorption aur electron transport wahin hota hai.',
      timestamp: 258,
      difficulty: 'easy'
    },
    {
      question: 'Calvin cycle ka pehla stable product kya hai?',
      options: ['Oxaloacetic acid', '3-phosphoglyceric acid', 'RuBP', 'Glucose'],
      correctIndex: 1,
      explanation: 'RuBisCO RuBP par CO₂ fix karke turant do 3-PGA molecules banata hai. Pehla stable product 3 carbon ka hai, isliye C3 pathway.',
      timestamp: 474,
      difficulty: 'easy'
    },
    {
      question: 'C4 plants mein CO₂ kaunsa enzyme fix karta hai?',
      options: ['RuBisCO', 'PEP carboxylase', 'ATP synthase', 'Catalase'],
      correctIndex: 1,
      explanation: 'C4 plants mesophyll cells mein PEP carboxylase se oxaloacetate banate hain. RuBisCO baad mein bundle-sheath mein kaam karta hai.',
      timestamp: 636,
      difficulty: 'medium'
    },
    {
      question: 'Ek glucose molecule banane ke liye Calvin cycle ke kitne turns chahiye?',
      options: ['1', '3', '6', '12'],
      correctIndex: 2,
      explanation: 'Har turn mein ek CO₂ fix hoti hai aur glucose mein chhe carbon hote hain, isliye 6 turns chahiye. 3 turns se ek G3P banta hai.',
      timestamp: 516,
      difficulty: 'medium'
    },
    {
      question: 'Kaunsa pigment mainly blue-violet aur red light absorb karta hai?',
      options: ['Carotene', 'Chlorophyll', 'Anthocyanin', 'Xanthophyll'],
      correctIndex: 1,
      explanation: 'Chlorophyll a aur b blue-violet aur red wavelengths absorb karte hain. Green light reflect hoti hai, isliye pattiyan green dikhti hain.',
      timestamp: 129,
      difficulty: 'easy'
    },
    {
      question: 'Z-scheme kis process ko dikhata hai?',
      options: ['PS II se PS I tak electron flow', 'RuBP ka regeneration', 'Stomata khulna', 'Glucose ka tootna'],
      correctIndex: 0,
      explanation: 'Z-scheme mein electrons PS II par paani se nikal kar carriers se PS I aur phir NADP⁺ tak jaate hain. Energy profile Z jaisi dikhti hai.',
      timestamp: 312,
      difficulty: 'medium'
    },
    {
      question: 'Photosynthesis mein ATP aur NADPH ko milakar kya kehte hain?',
      options: ['Assimilatory power', 'Limiting factor', 'Photolysis products', 'Reducing sugars'],
      correctIndex: 0,
      explanation: 'Light reaction ke ATP aur NADPH Calvin cycle mein CO₂ fixation chalate hain. Inhe milakar assimilatory power kehte hain.',
      timestamp: 366,
      difficulty: 'medium'
    },
    {
      question: 'High temperature par C3 plants ki yield kaunsi process kam karti hai?',
      options: ['Photorespiration', 'Photolysis', 'Photophosphorylation', 'Sirf transpiration'],
      correctIndex: 0,
      explanation: 'High temperature par RuBisCO CO₂ ki jagah O₂ bind kar leta hai aur carbon photorespiration mein waste hota hai. C4 plants CO₂ concentrate karke bachte hain.',
      timestamp: 672,
      difficulty: 'hard'
    },
    {
      question: 'Kaunsa pair C3 aur C4 plant ka sahi example hai?',
      options: ['Rice aur maize', 'Maize aur sugarcane', 'Wheat aur rice', 'Sugarcane aur sorghum'],
      correctIndex: 0,
      explanation: 'Rice C3 hai (pehla product 3-PGA) aur maize C4 hai (pehla product oxaloacetate). Dono board questions mein common hain.',
      timestamp: 684,
      difficulty: 'easy'
    }
  ]
}

const byLang: Record<NotesLang, DemoContent> = { en, hi, hinglish }

export function demoNotes(lang: NotesLang, style: NotesStyle, mcqCount: McqCountPref): NotesData {
  const content = byLang[lang] ?? en
  const sections =
    style === 'short'
      ? content.sections.slice(0, 4).map((s) => ({
          ...s,
          points: s.points.slice(0, 3),
          tables: undefined,
          subsections: undefined
        }))
      : content.sections
  return {
    schemaVersion: 1,
    videoId: DEMO_VIDEO.videoId,
    title: DEMO_VIDEO.title[lang] ?? DEMO_VIDEO.title.en,
    channel: DEMO_VIDEO.channel,
    thumbnail: DEMO_VIDEO.thumbnail,
    durationSec: DEMO_VIDEO.durationSec,
    language: lang,
    style,
    overview: content.overview,
    sections,
    summary: content.summary,
    mcqs: mcqCount === 'auto' ? content.mcqs : content.mcqs.slice(0, Math.min(mcqCount, content.mcqs.length)),
    transcriptSource: 'mock',
    createdAt: new Date().toISOString()
  }
}

export function demoLangsAvailable(): NotesLang[] {
  return ['hi', 'en', 'hinglish']
}
