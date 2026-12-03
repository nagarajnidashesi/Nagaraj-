import {
  CurriculumBoard,
  LearningChapter,
  OnlineQuiz,
  StudyMaterial,
  TimetableSlot,
} from '../types';

export interface SchoolPeriodTiming {
  num: number;
  label: string;
  start: string;
  end: string;
  display: string;
}

export interface SchoolScheduleRow {
  type: 'period' | 'break';
  periodNumber?: number;
  label: string;
  start: string;
  end: string;
  display: string;
}

// Exact Mon–Sat schedule specification (7 Periods + Short Breaks + Lunch Break)
export const SCHOOL_TIMETABLE_PERIODS: SchoolPeriodTiming[] = [
  { num: 1, label: 'Period 1', start: '09:00', end: '09:50', display: '9:00 – 9:50 AM' },
  { num: 2, label: 'Period 2', start: '09:50', end: '10:40', display: '9:50 – 10:40 AM' },
  { num: 3, label: 'Period 3', start: '11:00', end: '11:50', display: '11:00 – 11:50 AM' },
  { num: 4, label: 'Period 4', start: '11:50', end: '12:40', display: '11:50 AM – 12:40 PM' },
  { num: 5, label: 'Period 5', start: '13:30', end: '14:20', display: '1:30 – 2:20 PM' },
  { num: 6, label: 'Period 6', start: '14:20', end: '15:10', display: '2:20 – 3:10 PM' },
  { num: 7, label: 'Period 7', start: '15:20', end: '16:00', display: '3:20 – 4:00 PM' },
];

export const SCHOOL_FULL_DAY_ROWS: SchoolScheduleRow[] = [
  { type: 'period', periodNumber: 1, label: 'Period 1', start: '09:00', end: '09:50', display: '9:00 – 9:50 AM' },
  { type: 'period', periodNumber: 2, label: 'Period 2', start: '09:50', end: '10:40', display: '9:50 – 10:40 AM' },
  { type: 'break', label: 'Short Break', start: '10:40', end: '11:00', display: '10:40 – 11:00 AM' },
  { type: 'period', periodNumber: 3, label: 'Period 3', start: '11:00', end: '11:50', display: '11:00 – 11:50 AM' },
  { type: 'period', periodNumber: 4, label: 'Period 4', start: '11:50', end: '12:40', display: '11:50 AM – 12:40 PM' },
  { type: 'break', label: 'Lunch Break', start: '12:40', end: '13:30', display: '12:40 – 1:30 PM' },
  { type: 'period', periodNumber: 5, label: 'Period 5', start: '13:30', end: '14:20', display: '1:30 – 2:20 PM' },
  { type: 'period', periodNumber: 6, label: 'Period 6', start: '14:20', end: '15:10', display: '2:20 – 3:10 PM' },
  { type: 'break', label: 'Short Break', start: '15:10', end: '15:20', display: '3:10 – 3:20 PM' },
  { type: 'period', periodNumber: 7, label: 'Period 7', start: '15:20', end: '16:00', display: '3:20 – 4:00 PM' },
];

export const NEXA_SUPPORTED_LANGUAGES = [
  { code: 'auto', name: 'Auto-Detect', nativeName: 'Auto', speechLocale: 'en-IN' },
  { code: 'en', name: 'English', nativeName: 'English', speechLocale: 'en-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', speechLocale: 'kn-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', speechLocale: 'te-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', speechLocale: 'ta-IN' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', speechLocale: 'ml-IN' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', speechLocale: 'mr-IN' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', speechLocale: 'bn-IN' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', speechLocale: 'gu-IN' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', speechLocale: 'pa-IN' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', speechLocale: 'ur-PK' },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', speechLocale: 'sa-IN' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', speechLocale: 'es-ES' },
  { code: 'fr', name: 'French', nativeName: 'Français', speechLocale: 'fr-FR' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', speechLocale: 'de-DE' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', speechLocale: 'ar-SA' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', speechLocale: 'zh-CN' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', speechLocale: 'ja-JP' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', speechLocale: 'ko-KR' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', speechLocale: 'pt-BR' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', speechLocale: 'ru-RU' },
] as const;

export const CLASS_STANDARD_SUBJECTS: Record<number, string[]> = {
  6: [
    'Kannada – First Language',
    'English',
    'Hindi – Third Language',
    'Mathematics',
    'Science',
    'Social Science',
    'Computer Education',
    'Physical Education',
  ],
  7: [
    'Kannada – First Language',
    'English',
    'Hindi – Third Language',
    'Mathematics',
    'Science',
    'Social Science',
    'Computer Education',
    'Physical Education',
  ],
  8: [
    'Kannada – First Language',
    'English',
    'Hindi – Third Language',
    'Mathematics',
    'Science',
    'Social Science',
    'Computer Education',
    'Physical Education',
  ],
  9: [
    'Kannada – First Language',
    'English – Second Language',
    'Hindi – Third Language',
    'Mathematics',
    'Science',
    'Social Science',
    'Physical Education',
    'Computer Education',
  ],
  10: [
    'Kannada – First Language',
    'English – Second Language',
    'Hindi – Third Language',
    'Mathematics',
    'Science',
    'Social Science',
    'Physical Education',
    'Computer Education',
  ],
};

// Exact Mon–Sat Class 6–10 Timetable Matrix from specification
type DayKey = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

const CLASS_TIMETABLE_MATRIX: Record<
  number,
  Record<DayKey, [string, string, string, string, string, string, string]>
> = {
  6: {
    Mon: ['Kannada', 'English', 'Mathematics', 'Science', 'Social Science', 'Hindi', 'Physical Education'],
    Tue: ['Mathematics', 'Kannada', 'Science', 'English', 'Computer', 'Social Science', 'Art & Craft'],
    Wed: ['Science', 'Mathematics', 'English', 'Kannada', 'Social Science', 'Hindi', 'Activity'],
    Thu: ['English', 'Social Science', 'Kannada', 'Mathematics', 'Science', 'Computer', 'Reading'],
    Fri: ['Mathematics', 'Science', 'Hindi', 'English', 'Kannada', 'Social Science', 'Sports'],
    Sat: ['Kannada', 'Mathematics', 'Science Lab', 'General Knowledge', 'Quiz / Revision', 'Physical Education', 'Club Activity'],
  },
  7: {
    Mon: ['English', 'Mathematics', 'Kannada', 'Social Science', 'Science', 'Computer', 'Sports'],
    Tue: ['Kannada', 'Science', 'Mathematics', 'Hindi', 'English', 'Social Science', 'Reading'],
    Wed: ['Mathematics', 'English', 'Science', 'Social Science', 'Kannada', 'Computer', 'Activity'],
    Thu: ['Science', 'Kannada', 'English', 'Mathematics', 'Hindi', 'Social Science', 'Art'],
    Fri: ['Social Science', 'Mathematics', 'Kannada', 'Science', 'English', 'Physical Education', 'Library'],
    Sat: ['English', 'Science', 'Mathematics Practice', 'GK / Quiz', 'Computer Practice', 'Cultural Activity', 'Sports'],
  },
  8: {
    Mon: ['Mathematics', 'Science', 'Kannada', 'English', 'Social Science', 'Computer', 'Physical Education'],
    Tue: ['Science', 'Mathematics', 'English', 'Social Science', 'Kannada', 'Hindi', 'Sports'],
    Wed: ['Kannada', 'Social Science', 'Mathematics', 'Science', 'English', 'Computer', 'Activity'],
    Thu: ['English', 'Mathematics', 'Science', 'Kannada', 'Hindi', 'Social Science', 'Revision'],
    Fri: ['Mathematics', 'Kannada', 'English', 'Science Lab', 'Social Science', 'Physical Education', 'Quiz'],
    Sat: ['Science', 'Mathematics Practice', 'English Grammar', 'Computer Lab', 'GK', 'Sports', 'Moral Science'],
  },
  9: {
    Mon: ['Mathematics', 'Science', 'English', 'Kannada', 'Social Science', 'Hindi', 'Physical Education'],
    Tue: ['Science', 'Mathematics', 'Kannada', 'Social Science', 'English', 'Computer', 'Sports'],
    Wed: ['English', 'Mathematics', 'Science', 'Kannada', 'Hindi', 'Social Science', 'Lab Activity'],
    Thu: ['Mathematics', 'Social Science', 'Science', 'English', 'Kannada', 'Computer', 'Revision'],
    Fri: ['Science', 'Kannada', 'Mathematics', 'English', 'Social Science', 'Hindi', 'Sports'],
    Sat: ['Mathematics Test', 'Science Lab', 'Social Science Quiz', 'Computer Practical', 'English Writing', 'Library', 'Club Activity'],
  },
  10: {
    Mon: ['Mathematics', 'Science', 'English', 'Kannada', 'Social Science', 'Hindi', 'Exam Preparation'],
    Tue: ['Science', 'Mathematics', 'Social Science', 'Kannada', 'English', 'Computer', 'Board Revision'],
    Wed: ['Mathematics', 'English', 'Science', 'Social Science', 'Kannada', 'Hindi', 'Model Paper Practice'],
    Thu: ['Science', 'Kannada', 'Mathematics', 'English', 'Social Science', 'Computer', 'Doubt Clearing'],
    Fri: ['Mathematics', 'Science', 'Hindi', 'Social Science', 'Kannada', 'English', 'Weekly Test'],
    Sat: ['Mathematics Revision', 'Science Practical', 'English Grammar', 'Social Science Map Work', 'Previous Year Papers', 'Career Guidance', 'Physical Education'],
  },
};

const TEACHER_POOL = [
  { id: 'tch_1', name: 'Kavitha Deshmukh', tags: ['science', 'lab', 'moral'] },
  { id: 'tch_2', name: 'Raghavendra Gowda', tags: ['kannada', 'reading', 'library'] },
  { id: 'tch_3', name: 'Meenakshi Patil', tags: ['english', 'career'] },
  { id: 'tch_4', name: 'Suresh Nayak', tags: ['social', 'gk', 'general knowledge', 'quiz', 'map'] },
  { id: 'tch_5', name: 'Lakshmi Narayanan', tags: ['mathematics', 'exam', 'model paper', 'weekly test', 'board'] },
  { id: 'tch_6', name: 'Prakash Kulkarni', tags: ['computer', 'math', 'doubt'] },
  { id: 'tch_7', name: 'Shobha Hiremath', tags: ['hindi', 'art', 'cultural'] },
  { id: 'tch_8', name: 'Vinayak Joshi', tags: ['physical', 'sports', 'activity', 'club', 'revision'] },
];

const ROOM_BY_GRADE: Record<number, string> = {
  6: 'R-601',
  7: 'R-701',
  8: 'R-801',
  9: 'R-901',
  10: 'R-1001',
};

export function generateExactClass6to10TimetableSlots(schoolId = 'rmsa_hunsikatte'): Array<Omit<TimetableSlot, 'schoolId'> & { schoolId: string }> {
  const days: DayKey[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const grades = [6, 7, 8, 9, 10];
  const slots: Array<Omit<TimetableSlot, 'schoolId'> & { schoolId: string }> = [];

  for (const day of days) {
    for (let pIdx = 0; pIdx < SCHOOL_TIMETABLE_PERIODS.length; pIdx++) {
      const pInfo = SCHOOL_TIMETABLE_PERIODS[pIdx];
      const usedTeacherIds = new Set<string>();

      for (const grade of grades) {
        const subjectName = CLASS_TIMETABLE_MATRIX[grade][day][pIdx];
        const lowerSub = subjectName.toLowerCase();

        // Pick best-matching teacher not yet teaching this period in another grade
        let chosen = TEACHER_POOL.find(
          (t) => !usedTeacherIds.has(t.id) && t.tags.some((tag) => lowerSub.includes(tag))
        );
        if (!chosen) {
          chosen = TEACHER_POOL.find((t) => !usedTeacherIds.has(t.id)) || TEACHER_POOL[(grade + pIdx) % TEACHER_POOL.length];
        }
        usedTeacherIds.add(chosen.id);

        const isLab = lowerSub.includes('lab') || lowerSub.includes('computer');
        const roomNumber = isLab
          ? lowerSub.includes('computer')
            ? `IT-LAB-${grade >= 9 ? 2 : 1}`
            : 'SCI-LAB'
          : ROOM_BY_GRADE[grade];

        slots.push({
          id: `tt_nx_${grade}_${day.toLowerCase()}_p${pInfo.num}`,
          schoolId,
          classId: `cls_${grade}`,
          className: `Class ${grade}`,
          sectionName: 'A',
          dayOfWeek: day,
          periodNumber: pInfo.num,
          startTime: pInfo.start,
          endTime: pInfo.end,
          subjectName,
          teacherId: chosen.id,
          teacherName: chosen.name,
          roomNumber,
          isDemo: true,
        });
      }
    }
  }
  return slots;
}

export const DEFAULT_LEARNING_CHAPTERS: LearningChapter[] = [
  // Class 6
  {
    id: 'ch_6_math_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_6',
    className: 'Class 6',
    gradeLevel: 6,
    subjectName: 'Mathematics',
    chapterNumber: 1,
    title: 'Knowing Our Numbers & Place Value',
    summary:
      'Compare large multi-digit numbers using Indian (Lakhs, Crores) and International (Millions) place value systems, estimate sums/products by rounding, and apply BODMAS correctly.',
    keyPoints: [
      '10 Lakhs = 1 Million; 1 Crore = 10 Millions.',
      'Indian commas group 3 digits first from right, then pairs (e.g., 45,67,890).',
      'International commas group strictly in threes (e.g., 4,567,890).',
      'Estimation helps verify answers before finalizing calculations.',
    ],
    formulas: ['1 Crore = 100 Lakhs = 10,000,000', '1 Kilogram = 1,000 Grams; 1 Km = 1,000 Metres'],
    practiceQuestions: [
      'Write 7,34,543 in words in the Indian Number System.',
      'Estimate 5,290 + 17,986 to the nearest thousand.',
    ],
    videoTitle: 'Indian vs International Place Value System',
    videoUrl: 'https://www.youtube.com/results?search_query=class+6+knowing+our+numbers+karnataka',
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_6_sci_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_6',
    className: 'Class 6',
    gradeLevel: 6,
    subjectName: 'Science',
    chapterNumber: 2,
    title: 'Components of Food & Balanced Diet',
    summary:
      'Understand essential nutrients — carbohydrates, proteins, fats, vitamins, minerals, and dietary fibre — their food sources, deficiency diseases, and simple classroom food tests.',
    keyPoints: [
      'Carbohydrates and fats are primary energy-giving foods.',
      'Proteins build and repair body tissues (body-building foods).',
      'Starch turns blue-black with dilute iodine solution.',
      'Deficiency of Vitamin C causes Scurvy; Vitamin D deficiency causes Rickets.',
    ],
    formulas: ['Balanced Diet = Energy Foods + Body-Building Proteins + Protective Vitamins & Minerals + Water'],
    practiceQuestions: [
      'Which reagent tests the presence of starch in potato slices?',
      'Name two mineral-rich foods that prevent anaemia and goitre.',
    ],
    videoTitle: 'Testing Food Nutrients Safely',
    videoUrl: 'https://www.youtube.com/results?search_query=class+6+components+of+food',
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_6_kan_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_6',
    className: 'Class 6',
    gradeLevel: 6,
    subjectName: 'Kannada – First Language',
    chapterNumber: 1,
    title: 'ದೊಡ್ಡವರ ದಾರಿ & ಕನ್ನಡ ವ್ಯಾಕರಣ (Varnamale & Gunithaksharagalu)',
    summary:
      'Foundational Kannada prose reading comprehension combined with Swara (ಸ್ವರಗಳು), Vyanjana (ವ್ಯಂಜನಗಳು), Yogavaha (ಯೋಗವಾಹಗಳು), and sentence formation.',
    keyPoints: [
      'ಕನ್ನಡ ವರ್ಣಮಾಲೆಯಲ್ಲಿ ಒಟ್ಟು 49 ಅಕ್ಷರಗಳಿವೆ (13 ಸ್ವರಗಳು + 2 ಯೋಗವಾಹಗಳು + 34 ವ್ಯಂಜನಗಳು).',
      'ಹ್ರಸ್ವ ಸ್ವರಗಳು (ಅ, ಇ, ಉ, ಋ, ಎ, ಒ) ಮತ್ತು ದೀರ್ಘ ಸ್ವರಗಳು (ಆ, ಈ, ಊ, ಏ, ಐ, ಓ, ಔ).',
      'ಪದಗಳ ಅರ್ಥ ಮತ್ತು ಸರಳ ವಾಕ್ಯ ರಚನೆ ಅಭ್ಯಾಸ.',
    ],
    practiceQuestions: [
      'ಸ್ವರಗಳು ಮತ್ತು ವ್ಯಂಜನಗಳ ನಡುವಿನ ವ್ಯತ್ಯಾಸವನ್ನು ಉದಾಹರಣೆಯೊಂದಿಗೆ ಬರೆಯಿರಿ.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  // Class 7
  {
    id: 'ch_7_math_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_7',
    className: 'Class 7',
    gradeLevel: 7,
    subjectName: 'Mathematics',
    chapterNumber: 1,
    title: 'Integers, Properties & Number Line Operations',
    summary:
      'Master addition, subtraction, multiplication, and division of positive and negative integers using closure, commutative, associative, and distributive properties.',
    keyPoints: [
      'Product of two negative integers is always positive: (-a) x (-b) = +ab.',
      'Additive identity of any integer is 0; multiplicative identity is 1.',
      'Distributive property: a x (b + c) = (a x b) + (a x c) simplifies mental math.',
    ],
    formulas: ['a × (b + c) = a × b + a × c', '(-1) × (-1) = +1', 'a ÷ 0 is undefined'],
    practiceQuestions: [
      'Evaluate (-25) × 37 + (-25) × 63 using the distributive property.',
      'A submarine descends 12 m/min from +10 m. What is its depth after 15 minutes?',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_7_sci_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_7',
    className: 'Class 7',
    gradeLevel: 7,
    subjectName: 'Science',
    chapterNumber: 3,
    title: 'Acids, Bases, Indicators & Neutralisation',
    summary:
      'Identify natural and synthetic indicators (litmus, turmeric, china rose), compare properties of common acids and bases, and explore neutralisation in everyday life.',
    keyPoints: [
      'Acids taste sour and turn blue litmus red.',
      'Bases feel soapy, taste bitter, and turn red litmus blue.',
      'Acid + Base → Salt + Water + Heat (Neutralisation reaction).',
      'Antacids (Milk of Magnesia) neutralise excess stomach HCl.',
    ],
    formulas: ['HCl + NaOH → NaCl + H₂O (Neutralisation)'],
    practiceQuestions: [
      'How does baking soda help soothe an ant sting?',
      'What colour change occurs when turmeric paste touches soap solution?',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  // Class 8
  {
    id: 'ch_8_math_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_8',
    className: 'Class 8',
    gradeLevel: 8,
    subjectName: 'Mathematics',
    chapterNumber: 2,
    title: 'Linear Equations in One Variable & Algebraic Applications',
    summary:
      'Form and solve first-degree linear equations with variables on one or both sides, and translate age, perimeter, and ratio word problems into equations.',
    keyPoints: [
      'Transposing a term across the equals sign changes its sign (+ to -, × to ÷).',
      'Check every solution by substituting the root back into LHS and RHS.',
      'Linear equations always have the highest variable power equal to 1.',
    ],
    formulas: ['ax + b = c ⇒ x = (c - b) / a (for a ≠ 0)'],
    practiceQuestions: [
      'Solve 5x - 7 = 2x + 8.',
      'The perimeter of a rectangle is 52 cm and length is 6 cm more than width. Find its sides.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_8_sci_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_8',
    className: 'Class 8',
    gradeLevel: 8,
    subjectName: 'Science',
    chapterNumber: 4,
    title: 'Force, Pressure & Friction in Motion',
    summary:
      'Distinguish contact and non-contact forces, understand fluid and atmospheric pressure, and evaluate ways to increase or reduce friction cleanly.',
    keyPoints: [
      'Pressure equals Force divided by the perpendicular surface Area.',
      'Smaller contact area produces larger pressure for the same force (sharp knife edge).',
      'Rolling friction < Sliding friction < Static friction.',
    ],
    formulas: ['Pressure (P) = Force (F) / Area (A)  [Unit: Pascal = N/m²]'],
    practiceQuestions: [
      'Calculate pressure when 200 N force acts on an area of 0.5 m².',
      'Why do heavy school bags use wide shoulder straps?',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_8_cs_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_8',
    className: 'Class 8',
    gradeLevel: 8,
    subjectName: 'Computer Education',
    chapterNumber: 1,
    title: 'Algorithms, Flowcharts & Python Logic Basics',
    summary:
      'Design step-by-step algorithms, draw standard flowchart shapes (Start/Stop, Input, Process, Decision), and write clean conditional logic.',
    keyPoints: [
      'An algorithm is a finite, unambiguous step-by-step recipe to solve a problem.',
      'Diamonds represent yes/no branching decisions in flowcharts.',
      'Break complex problems into input → processing → output stages.',
    ],
    practiceQuestions: [
      'Write a 5-step algorithm to check whether a number is even or odd.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  // Class 9
  {
    id: 'ch_9_math_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_9',
    className: 'Class 9',
    gradeLevel: 9,
    subjectName: 'Mathematics',
    chapterNumber: 2,
    title: 'Polynomials, Factorisation & Algebraic Identities',
    summary:
      'Classify linear, quadratic, and cubic polynomials, apply Remainder and Factor Theorems, and factorise expressions using standard algebraic identities.',
    keyPoints: [
      'Degree of a polynomial is the highest exponent of the variable with non-zero coefficient.',
      'Factor Theorem: (x - a) is a factor of p(x) if and only if p(a) = 0.',
      'Verify cubic expansions accurately using standard identities.',
    ],
    formulas: [
      '(a + b)² = a² + 2ab + b²',
      'a² - b² = (a - b)(a + b)',
      '(x + a)(x + b) = x² + (a + b)x + ab',
      'a³ + b³ + c³ - 3abc = (a + b + c)(a² + b² + c² - ab - bc - ca)',
    ],
    practiceQuestions: [
      'Find the remainder when x³ + 3x² + 3x + 1 is divided by x + 1.',
      'Factorise 2x² + 7x + 3 using splitting the middle term.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_9_sci_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_9',
    className: 'Class 9',
    gradeLevel: 9,
    subjectName: 'Science',
    chapterNumber: 8,
    title: 'Laws of Motion & Kinematics Equations',
    summary:
      'Derive uniformly accelerated motion equations graphically and apply Newton’s Three Laws of Motion with momentum conservation.',
    keyPoints: [
      'First Law defines inertia proportional to mass.',
      'Second Law links net force to rate of change of momentum: F = m × a.',
      'Third Law: every action has an equal and opposite reaction on distinct bodies.',
    ],
    formulas: ['v = u + at', 's = ut + ½at²', 'v² - u² = 2as', 'F = ma ; p = mv'],
    practiceQuestions: [
      'A car accelerates uniformly from 5 m/s to 25 m/s in 10 s. Find acceleration and distance covered.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  // Class 10 (Board Exam Focus)
  {
    id: 'ch_10_math_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_10',
    className: 'Class 10',
    gradeLevel: 10,
    subjectName: 'Mathematics',
    chapterNumber: 4,
    title: 'Quadratic Equations & Introduction to Trigonometry',
    summary:
      'Solve quadratic equations via factorisation and the Quadratic Formula, analyse root nature via the discriminant, and master trigonometric ratios & identities for SSLC/CBSE board mastery.',
    keyPoints: [
      'Standard quadratic form: ax² + bx + c = 0 (a ≠ 0).',
      'Discriminant D = b² - 4ac: D > 0 gives two distinct real roots; D = 0 equal roots; D < 0 no real roots.',
      'Fundamental trig identity: sin²θ + cos²θ = 1 holds for every angle θ.',
    ],
    formulas: [
      'x = [-b ± √(b² - 4ac)] / (2a)',
      'sin²θ + cos²θ = 1',
      '1 + tan²θ = sec²θ',
      'sin 30° = 1/2, cos 60° = 1/2, tan 45° = 1',
    ],
    practiceQuestions: [
      'Find the roots and discriminant of 2x² - 7x + 3 = 0.',
      'If sin A = 3/5, find cos A and tan A without using a calculator.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_10_sci_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_10',
    className: 'Class 10',
    gradeLevel: 10,
    subjectName: 'Science',
    chapterNumber: 12,
    title: 'Electricity, Ohm’s Law & Chemical Reactions',
    summary:
      'Analyse series and parallel resistor circuits, calculate electric power & household energy consumption in kWh, and balance chemical equations accurately.',
    keyPoints: [
      'Ohm’s Law: V = I × R at constant temperature.',
      'In series, total resistance adds directly: R = R₁ + R₂.',
      'In parallel, 1/R = 1/R₁ + 1/R₂ and potential difference stays equal across branches.',
    ],
    formulas: ['V = IR', 'P = VI = I²R = V²/R', 'H = I²Rt (Joule Heating)', '1 kWh = 3.6 × 10⁶ J'],
    practiceQuestions: [
      'Two resistors of 4 Ω and 6 Ω are connected in parallel across a 12 V battery. Find total current.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_10_soc_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_10',
    className: 'Class 10',
    gradeLevel: 10,
    subjectName: 'Social Science',
    chapterNumber: 6,
    title: 'Indian Freedom Movement & Constitutional Values',
    summary:
      'Trace key phases of the Indian National Movement, Karnataka’s contributions (Kittur Rani Chennamma, Sangolli Rayanna), and fundamental rights & duties in the Constitution.',
    keyPoints: [
      '1857 First War of Indian Independence sparked nationwide resistance.',
      'Non-Cooperation (1920), Civil Disobedience / Dandi March (1930), and Quit India (1942) united millions.',
      'Article 14–32 guarantee Fundamental Rights to every Indian citizen.',
    ],
    practiceQuestions: [
      'Compare the Moderates and Extremists phases of the Indian National Congress.',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
  {
    id: 'ch_10_eng_1',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_10',
    className: 'Class 10',
    gradeLevel: 10,
    subjectName: 'English – Second Language',
    chapterNumber: 1,
    title: 'Formal Letter Writing, Active-Passive Voice & Reading Skills',
    summary:
      'Master SSLC/Class 10 grammar transformations (Reported Speech, Voice, Question Tags) and structured Formal Letter & Essay writing formats.',
    keyPoints: [
      'Always include Sender Address, Date, Receiver Designation, Clear Subject, Salutation, Body, and Sign-off.',
      'Active-Passive preserves the original tense while shifting object to subject.',
    ],
    practiceQuestions: [
      'Convert into passive voice: "The students planted fifty saplings in the campus."',
    ],
    board: 'karnataka_state',
    isDemo: true,
  },
];

export const DEFAULT_STUDY_MATERIALS: StudyMaterial[] = [
  {
    id: 'mat_10_math_notes',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_10',
    className: 'Class 10',
    subjectName: 'Mathematics',
    chapterId: 'ch_10_math_1',
    chapterTitle: 'Quadratic Equations & Introduction to Trigonometry',
    materialType: 'notes',
    title: 'Board Exam Formula Sheet: Algebra & Trigonometry',
    content:
      'Quick-revision sheet covering Discriminant test (b² - 4ac), Vieta’s sum/product of roots (-b/a, c/a), exact trig ratio table for 0°, 30°, 45°, 60°, 90°, and heights & distances problem tips.',
    uploadedByUid: 'seed',
    uploadedByName: 'Lakshmi Narayanan',
    isDemo: true,
  },
  {
    id: 'mat_10_sci_qbank',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_10',
    className: 'Class 10',
    subjectName: 'Science',
    chapterId: 'ch_10_sci_1',
    chapterTitle: 'Electricity, Ohm’s Law & Chemical Reactions',
    materialType: 'question_bank',
    title: 'SSLC Circuits & Chemical Equations Question Bank (25 Qs)',
    content:
      'Includes 10 circuit diagram numericals, 8 balanced chemical equation drills (displacement, double displacement, redox), and 7 3-mark reasoning questions.',
    uploadedByUid: 'seed',
    uploadedByName: 'Kavitha Deshmukh',
    isDemo: true,
  },
  {
    id: 'mat_9_sci_notes',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_9',
    className: 'Class 9',
    subjectName: 'Science',
    chapterId: 'ch_9_sci_1',
    chapterTitle: 'Laws of Motion & Kinematics Equations',
    materialType: 'assignment',
    title: 'Graphical Derivation Worksheet: Velocity-Time Graphs',
    content:
      'Plot v-t graphs for uniform acceleration and derive s = ut + ½at² by computing area under the trapezium.',
    uploadedByUid: 'seed',
    uploadedByName: 'Kavitha Deshmukh',
    isDemo: true,
  },
  {
    id: 'mat_8_math_notes',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_8',
    className: 'Class 8',
    subjectName: 'Mathematics',
    chapterId: 'ch_8_math_1',
    chapterTitle: 'Linear Equations in One Variable & Algebraic Applications',
    materialType: 'notes',
    title: 'Step-by-Step Word Problems Solving Template',
    content:
      '1) Assign x to the unknown quantity. 2) Express remaining quantities in terms of x. 3) Form equation from clue sentence. 4) Solve & check units.',
    uploadedByUid: 'seed',
    uploadedByName: 'Prakash Kulkarni',
    isDemo: true,
  },
  {
    id: 'mat_7_sci_notes',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_7',
    className: 'Class 7',
    subjectName: 'Science',
    chapterId: 'ch_7_sci_1',
    chapterTitle: 'Acids, Bases, Indicators & Neutralisation',
    materialType: 'notes',
    title: 'Household Indicators Colour Chart',
    content:
      'Litmus (Red/Blue), Turmeric (Yellow → Red-Brown in Base), China Rose (Pink in Acid → Green in Base). Safe lab safety rules included.',
    uploadedByUid: 'seed',
    uploadedByName: 'Kavitha Deshmukh',
    isDemo: true,
  },
  {
    id: 'mat_6_math_notes',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_6',
    className: 'Class 6',
    subjectName: 'Mathematics',
    chapterId: 'ch_6_math_1',
    chapterTitle: 'Knowing Our Numbers & Place Value',
    materialType: 'assignment',
    title: 'Place Value & Roman Numerals Practice Drill',
    content:
      'Practice converting numbers between Indian System, International System, and Roman Numerals (I to C) with word problems.',
    uploadedByUid: 'seed',
    uploadedByName: 'Prakash Kulkarni',
    isDemo: true,
  },
];

export const DEFAULT_ONLINE_QUIZZES: OnlineQuiz[] = [
  {
    id: 'quiz_10_math',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_10',
    className: 'Class 10',
    subjectName: 'Mathematics',
    chapterTitle: 'Quadratic Equations & Trigonometry',
    title: 'Class 10 Board Readiness Check: Algebra & Trig',
    durationMinutes: 10,
    createdByUid: 'seed',
    createdByName: 'Lakshmi Narayanan',
    isDemo: true,
    questions: [
      {
        question: 'If the discriminant b² - 4ac = 0 for a quadratic equation ax² + bx + c = 0, the roots are:',
        options: ['Two distinct real roots', 'Two equal real roots', 'No real roots', 'Always zero'],
        correctIndex: 1,
        explanation: 'When D = 0, the quadratic formula reduces to x = -b / (2a), giving two equal real roots.',
      },
      {
        question: 'What is the exact value of sin² 30° + cos² 30°?',
        options: ['0', '1/2', '1', '√3/2'],
        correctIndex: 2,
        explanation: 'By the fundamental Pythagorean identity sin²θ + cos²θ = 1 for any angle θ.',
      },
      {
        question: 'Which pair gives the roots of x² - 5x + 6 = 0?',
        options: ['2 and 3', '-2 and -3', '1 and 6', '2 and -3'],
        correctIndex: 0,
        explanation: '(x - 2)(x - 3) = x² - 5x + 6 = 0 ⇒ x = 2 or x = 3.',
      },
      {
        question: 'If tan θ = 1 for an acute angle θ, what is θ?',
        options: ['30°', '45°', '60°', '90°'],
        correctIndex: 1,
        explanation: 'sin 45° = cos 45° = 1/√2, so tan 45° = 1.',
      },
    ],
  },
  {
    id: 'quiz_9_sci',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_9',
    className: 'Class 9',
    subjectName: 'Science',
    chapterTitle: 'Laws of Motion & Kinematics',
    title: 'Class 9 Physics Quick Quiz: Force & Motion',
    durationMinutes: 8,
    createdByUid: 'seed',
    createdByName: 'Kavitha Deshmukh',
    isDemo: true,
    questions: [
      {
        question: 'What is the SI unit of Force?',
        options: ['Joule', 'Watt', 'Newton', 'Pascal'],
        correctIndex: 2,
        explanation: 'Force = mass × acceleration ⇒ kg·m/s², named Newton (N).',
      },
      {
        question: 'A 4 kg object accelerates at 3 m/s². What net force acts on it?',
        options: ['7 N', '12 N', '1.33 N', '36 N'],
        correctIndex: 1,
        explanation: 'By Newton’s Second Law, F = m × a = 4 × 3 = 12 N.',
      },
      {
        question: 'Which physical quantity measures an object’s inertia?',
        options: ['Velocity', 'Mass', 'Volume', 'Weightlessness'],
        correctIndex: 1,
        explanation: 'Greater mass means greater resistance to change in state of motion (inertia).',
      },
    ],
  },
  {
    id: 'quiz_8_math',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_8',
    className: 'Class 8',
    subjectName: 'Mathematics',
    chapterTitle: 'Linear Equations in One Variable',
    title: 'Class 8 Algebra Drill: Solving Linear Equations',
    durationMinutes: 8,
    createdByUid: 'seed',
    createdByName: 'Prakash Kulkarni',
    isDemo: true,
    questions: [
      {
        question: 'Solve for x: 3x + 7 = 22',
        options: ['x = 3', 'x = 5', 'x = 15', 'x = 29/3'],
        correctIndex: 1,
        explanation: '3x = 22 - 7 = 15 ⇒ x = 15 / 3 = 5.',
      },
      {
        question: 'What is the solution to 5x - 3 = 2x + 9?',
        options: ['x = 2', 'x = 4', 'x = 6', 'x = -4'],
        correctIndex: 1,
        explanation: '5x - 2x = 9 + 3 ⇒ 3x = 12 ⇒ x = 4.',
      },
      {
        question: 'Pressure is defined mathematically as:',
        options: ['Force × Area', 'Force / Area', 'Mass × Velocity', 'Area / Force'],
        correctIndex: 1,
        explanation: 'Pressure P = F / A (measured in N/m² or Pascals).',
      },
    ],
  },
  {
    id: 'quiz_7_sci',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_7',
    className: 'Class 7',
    subjectName: 'Science',
    chapterTitle: 'Acids, Bases & Indicators',
    title: 'Class 7 Science Check: Acids, Bases & Salts',
    durationMinutes: 6,
    createdByUid: 'seed',
    createdByName: 'Kavitha Deshmukh',
    isDemo: true,
    questions: [
      {
        question: 'Turmeric paper turns which colour when dipped in soap solution?',
        options: ['Blue', 'Reddish-brown', 'Colourless', 'Violet'],
        correctIndex: 1,
        explanation: 'Turmeric acts as a natural indicator that turns reddish-brown in basic (alkaline) solutions.',
      },
      {
        question: 'What are the products of an Acid + Base neutralisation reaction?',
        options: ['Only Gas', 'Salt and Water', 'Oxygen and Hydrogen', 'Pure Metal'],
        correctIndex: 1,
        explanation: 'Acid + Base yields a Salt + Water alongside released heat.',
      },
    ],
  },
  {
    id: 'quiz_6_math',
    schoolId: 'rmsa_hunsikatte',
    classId: 'cls_6',
    className: 'Class 6',
    subjectName: 'Mathematics',
    chapterTitle: 'Knowing Our Numbers',
    title: 'Class 6 Numbers & Place Value Warm-Up',
    durationMinutes: 6,
    createdByUid: 'seed',
    createdByName: 'Prakash Kulkarni',
    isDemo: true,
    questions: [
      {
        question: 'How many lakhs make 1 Million?',
        options: ['1 Lakh', '10 Lakhs', '100 Lakhs', '5 Lakhs'],
        correctIndex: 1,
        explanation: '1 Million = 1,000,000 = 10 × 1,00,000 = 10 Lakhs.',
      },
      {
        question: 'What is the successor of 99,999?',
        options: ['99,998', '1,00,000', '10,000', '1,00,001'],
        correctIndex: 1,
        explanation: '99,999 + 1 = 1,00,000 (One Lakh).',
      },
      {
        question: 'Which food nutrient turns blue-black with iodine solution?',
        options: ['Protein', 'Starch (Carbohydrate)', 'Fat', 'Vitamin C'],
        correctIndex: 1,
        explanation: 'Dilute iodine turns blue-black in the presence of starch.',
      },
    ],
  },
];

export const BOARD_LABELS: Record<CurriculumBoard, string> = {
  karnataka_state: 'Karnataka State Board (DSERT)',
  cbse: 'CBSE Curriculum',
  custom: 'Custom School Curriculum',
};
