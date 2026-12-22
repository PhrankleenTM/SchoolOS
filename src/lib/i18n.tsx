import { createContext, useContext, useState, type ReactNode } from 'react';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ha', label: 'Hausa' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ig', label: 'Igbo' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

const STORAGE_KEY = 'schoolos-language';

/**
 * Starter UI dictionary. English is the source text; the Hausa, Yoruba and
 * Igbo strings need review by native speakers before they are relied on.
 */
const messages = {
  'login.identifier': {
    en: 'Registration number, email or phone',
    ha: 'Lambar rajista, imel ko waya',
    yo: 'Nọ́mbà ìforúkọsílẹ̀, ímeèlì tàbí fọ́nù',
    ig: 'Nọmba ndebanye aha, ozi ịntanetị ma ọ bụ ekwentị',
  },
  'login.password': {
    en: 'Password',
    ha: 'Kalmar sirri',
    yo: 'Ọ̀rọ̀ aṣínà',
    ig: 'Okwuntughe',
  },
  'login.signIn': {
    en: 'Sign in',
    ha: 'Shiga',
    yo: 'Wọlé',
    ig: 'Banye',
  },
  'login.signingIn': {
    en: 'Signing in...',
    ha: 'Ana shiga...',
    yo: 'Ń wọlé...',
    ig: 'Na-abanye...',
  },
  'login.continueWith': {
    en: 'Or continue with',
    ha: 'Ko ci gaba da',
    yo: 'Tàbí tẹ̀síwájú pẹ̀lú',
    ig: 'Ma ọ bụ gaa n’ihu na',
  },
  'login.newStudent': {
    en: 'New student?',
    ha: 'Sabon ɗalibi?',
    yo: 'Akẹ́kọ̀ọ́ tuntun?',
    ig: 'Nwa akwụkwọ ọhụrụ?',
  },
  'login.apply': {
    en: 'Apply for admission',
    ha: 'Nemi shiga',
    yo: 'Beere fún ìgbàwọlé',
    ig: 'Rịọ maka nnabata',
  },
  'nav.home': { en: 'Home', ha: 'Gida', yo: 'Ilé', ig: 'Ụlọ' },
  'nav.work': { en: 'Work', ha: 'Ayyuka', yo: 'Iṣẹ́', ig: 'Ọrụ' },
  'nav.attendance': { en: 'Attendance', ha: 'Halarta', yo: 'Ìwájú', ig: 'Ọbịbịa' },
  'nav.timetable': {
    en: 'Timetable',
    ha: 'Jadawalin lokaci',
    yo: 'Ìtòlẹ́sẹẹsẹ',
    ig: 'Nhazi oge',
  },
  'nav.results': { en: 'Results', ha: 'Sakamako', yo: 'Àwọn èsì', ig: 'Nsonaazụ' },
  'nav.fees': { en: 'Fees', ha: 'Kuɗi', yo: 'Owó', ig: 'Ego' },
  'nav.services': { en: 'Services', ha: 'Ayyuka', yo: 'Àwọn iṣẹ́', ig: 'Ọrụ' },
  'nav.wellbeing': { en: 'Wellbeing', ha: 'Lafiyar jiki', yo: 'Ìlera', ig: 'Ahụike' },
  'nav.forms': { en: 'Forms', ha: 'Fom', yo: 'Fọ́ọ̀mù', ig: 'Fọm' },
  'nav.surveys': { en: 'Surveys', ha: 'Bincike', yo: 'Ìwádìí', ig: 'Nnyocha' },
  'nav.conferences': { en: 'Conferences', ha: 'Taro', yo: 'Ìpàdé', ig: 'Nzukọ' },
  'nav.materials': {
    en: 'Materials',
    ha: 'Kayan karatu',
    yo: 'Àwọn ohun èlò ìkẹ́kọ̀ọ́',
    ig: 'Ihe ọmụmụ',
  },
  'nav.discussions': {
    en: 'Discussions',
    ha: 'Tattaunawa',
    yo: 'Ìjíròrò',
    ig: 'Mkparịta ụka',
  },
  'nav.quizzes': {
    en: 'Quizzes',
    ha: 'Tambayoyi',
    yo: 'Àwọn ìdánwò kúkúrú',
    ig: 'Nnwale dị mkpirikpi',
  },
  'portal.parent': {
    en: 'Parent portal',
    ha: 'Ƙofar iyaye',
    yo: 'Ẹnu-ọ̀nà àwọn òbí',
    ig: 'Portal nne na nna',
  },
  'portal.student': {
    en: 'Student portal',
    ha: 'Ƙofar ɗalibi',
    yo: 'Ẹnu-ọ̀nà akẹ́kọ̀ọ́',
    ig: 'Portal ụmụ akwụkwọ',
  },
  'common.language': {
    en: 'Language',
    ha: 'Harshe',
    yo: 'Èdè',
    ig: 'Asụsụ',
  },
} satisfies Record<string, Record<Language, string>>;

export type MessageKey = keyof typeof messages;

function isLanguage(value: string | null): value is Language {
  return LANGUAGES.some((language) => language.code === value);
}

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: MessageKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      return isLanguage(stored) ? stored : 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = (next: Language) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be blocked; the choice still holds for this visit.
    }
  };

  const t = (key: MessageKey) => messages[key][language] ?? messages[key].en;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider');
  return context;
}

export function LanguageSelect({ className }: { className?: string }) {
  const { language, setLanguage } = useLanguage();
  return (
    <select
      aria-label="Language"
      className={
        className ?? 'h-9 rounded-md border border-border bg-card px-2 text-xs text-foreground'
      }
      value={language}
      onChange={(event) => setLanguage(event.target.value as Language)}
    >
      {LANGUAGES.map((option) => (
        <option key={option.code} value={option.code}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
