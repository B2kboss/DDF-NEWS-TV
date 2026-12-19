export interface TaxonomyChild {
  name_bn: string;
  name_en: string;
  slug: string;
  description: string;
  is_region: number;
}

export interface TaxonomyParent {
  name_bn: string;
  name_en: string;
  slug: string;
  description: string;
  is_region: number;
  order: number;
  children: TaxonomyChild[];
}

export const OFFICIAL_CATEGORY_TAXONOMY: TaxonomyParent[] = [
  {
    name_bn: 'জামালপুর',
    name_en: 'Jamalpur',
    slug: 'jamalpur',
    description: 'জামালপুর জেলা ও সকল উপজেলার সর্বশেষ সংবাদ',
    is_region: 1,
    order: 1,
    children: [
      { name_bn: 'দেওয়ানগঞ্জ', name_en: 'Dewanganj', slug: 'dewanganj', description: 'দেওয়ানগঞ্জ উপজেলার সর্বশেষ সংবাদ ও উন্নয়ন', is_region: 1 },
      { name_bn: 'জামালপুর সদর', name_en: 'Jamalpur Sadar', slug: 'jamalpur-sadar', description: 'জামালপুর সদর উপজেলার সংবাদ ও প্রতিবেদন', is_region: 1 },
      { name_bn: 'ইসলামপুর', name_en: 'Islampur', slug: 'islampur', description: 'ইসলামপুর উপজেলার সংবাদ ও খবরাখবর', is_region: 1 },
      { name_bn: 'মেলান্দহ', name_en: 'Melandah', slug: 'melandah', description: 'মেলান্দহ উপজেলার খবরাখবর', is_region: 1 },
      { name_bn: 'মাদারগঞ্জ', name_en: 'Madarganj', slug: 'madarganj', description: 'মাদারগঞ্জ উপজেলার সর্বশেষ সংবাদ', is_region: 1 },
      { name_bn: 'সরিষাবাড়ী', name_en: 'Sarishabari', slug: 'sarishabari', description: 'সরিষাবাড়ী উপজেলার সংবাদ ও প্রতিবেদন', is_region: 1 },
      { name_bn: 'বকশীগঞ্জ', name_en: 'Bakshiganj', slug: 'bakshiganj', description: 'বকশীগঞ্জ উপজেলার সর্বশেষ খবরাখবর', is_region: 1 },
    ],
  },
  {
    name_bn: 'বিভাগীয় সংবাদ',
    name_en: 'Divisional News',
    slug: 'divisional',
    description: 'বাংলাদেশের আটটি বিভাগের আঞ্চলিক ও উন্নয়ন সংবাদ',
    is_region: 1,
    order: 2,
    children: [
      { name_bn: 'ঢাকা বিভাগ', name_en: 'Dhaka Division', slug: 'dhaka-division', description: 'ঢাকা বিভাগের সকল জেলার সংবাদ', is_region: 1 },
      { name_bn: 'চট্টগ্রাম বিভাগ', name_en: 'Chattogram Division', slug: 'chattogram-division', description: 'চট্টগ্রাম বিভাগের সকল জেলার সংবাদ', is_region: 1 },
      { name_bn: 'রাজশাহী বিভাগ', name_en: 'Rajshahi Division', slug: 'rajshahi-division', description: 'রাজশাহী বিভাগের সকল জেলার সংবাদ', is_region: 1 },
      { name_bn: 'খুলনা বিভাগ', name_en: 'Khulna Division', slug: 'khulna-division', description: 'খুলনা বিভাগের সকল জেলার সংবাদ', is_region: 1 },
      { name_bn: 'বরিশাল বিভাগ', name_en: 'Barishal Division', slug: 'barishal-division', description: 'বরিশাল বিভাগের সকল জেলার সংবাদ', is_region: 1 },
      { name_bn: 'সিলেট বিভাগ', name_en: 'Sylhet Division', slug: 'sylhet-division', description: 'সিলেট বিভাগের সকল জেলার সংবাদ', is_region: 1 },
      { name_bn: 'রংপুর বিভাগ', name_en: 'Rangpur Division', slug: 'rangpur-division', description: 'রংপুর বিভাগের সকল জেলার সংবাদ', is_region: 1 },
      { name_bn: 'ময়মনসিংহ বিভাগ', name_en: 'Mymensingh Division', slug: 'mymensingh-division', description: 'ময়মনসিংহ বিভাগের সকল জেলার সংবাদ', is_region: 1 },
    ],
  },
  {
    name_bn: 'জাতীয় সংবাদ',
    name_en: 'National News',
    slug: 'national',
    description: 'বাংলাদেশের জাতীয়, রাজনৈতিক, অর্থনৈতিক ও সারাদেশের সংবাদ',
    is_region: 0,
    order: 3,
    children: [
      { name_bn: 'সারাদেশের গুরুত্বপূর্ণ সংবাদ', name_en: 'Bangladesh Important', slug: 'bangladesh-important', description: 'সারাদেশের গুরুত্বপূর্ণ ও আলোচিত সংবাদ', is_region: 0 },
      { name_bn: 'রাজনীতি', name_en: 'Politics', slug: 'politics', description: 'রাজনৈতিক বিশ্লেষণ, দলীয় ও নির্বাচন সংবাদ', is_region: 0 },
      { name_bn: 'অপরাধ', name_en: 'Crime', slug: 'crime', description: 'আইন-শৃঙ্খলা ও অপরাধ বিষয়ক প্রতিবেদন', is_region: 0 },
      { name_bn: 'শিক্ষা', name_en: 'Education', slug: 'education', description: 'শিক্ষাঙ্গন, পরীক্ষা, ফলাফল ও ভর্তি তথ্য', is_region: 0 },
      { name_bn: 'অর্থনীতি', name_en: 'Economy', slug: 'economy', description: 'ব্যবসা-বাণিজ্য, ব্যাংক, কৃষি ও শেয়ারবাজার', is_region: 0 },
      { name_bn: 'আইন ও আদালত', name_en: 'Law & Court', slug: 'law-court', description: 'আদালতের রায়, আইন ও বিচার সংক্রান্ত সংবাদ', is_region: 0 },
    ],
  },
  {
    name_bn: 'আন্তর্জাতিক',
    name_en: 'International',
    slug: 'international',
    description: 'বিশ্বজুড়ে ঘটে যাওয়া সর্বশেষ আন্তর্জাতিক সংবাদ',
    is_region: 0,
    order: 4,
    children: [
      { name_bn: 'বিশ্ব সংবাদ', name_en: 'World News', slug: 'world-news', description: 'বৈশ্বিক রাজনীতি, কূটনীতি ও বিশ্ব সংবাদ', is_region: 0 },
      { name_bn: 'এশিয়া', name_en: 'Asia', slug: 'asia', description: 'এশিয়া মহাদেশের সাম্প্রতিক সংবাদ', is_region: 0 },
      { name_bn: 'ইউরোপ', name_en: 'Europe', slug: 'europe', description: 'ইউরোপের দেশসমূহের সর্বশেষ খবর', is_region: 0 },
      { name_bn: 'মধ্যপ্রাচ্য', name_en: 'Middle East', slug: 'middle-east', description: 'মধ্যপ্রাচ্যের রাজনীতি ও প্রবাসী সংবাদ', is_region: 0 },
      { name_bn: 'আমেরিকা', name_en: 'Americas', slug: 'america', description: 'উত্তর ও দক্ষিণ আমেরিকার সংবাদ', is_region: 0 },
      { name_bn: 'অন্যান্য দেশ', name_en: 'Other Countries', slug: 'other-countries', description: 'আফ্রিকা, ওশেনিয়া ও অন্যান্য দেশের সংবাদ', is_region: 0 },
    ],
  },
  {
    name_bn: 'স্বাস্থ্য টিপস',
    name_en: 'Health Tips',
    slug: 'health-tips',
    description: 'স্বাস্থ্য সচেতনতা, পুষ্টি, রোগ প্রতিরোধ ও চিকিৎসা পরামর্শ',
    is_region: 0,
    order: 5,
    children: [
      { name_bn: 'স্বাস্থ্য সচেতনতা', name_en: 'Health Awareness', slug: 'health-awareness', description: 'দৈনন্দিন সুস্থ জীবনযাপন ও স্বাস্থ্য সচেতনতা', is_region: 0 },
      { name_bn: 'পুষ্টি ও খাদ্যাভ্যাস', name_en: 'Nutrition & Diet', slug: 'nutrition-diet', description: 'সুষম খাদ্য, পুষ্টিগুণ ও স্বাস্থ্যকর খাদ্যাভ্যাস', is_region: 0 },
      { name_bn: 'রোগ ও প্রতিকার', name_en: 'Disease & Remedy', slug: 'disease-remedy', description: 'সাধারণ ও জটিল রোগের লক্ষণ ও প্রতিকার', is_region: 0 },
      { name_bn: 'শিশু স্বাস্থ্য', name_en: 'Child Health', slug: 'child-health', description: 'শিশুর যত্ন, টিকা ও পুষ্টি বিষয়ক পরামর্শ', is_region: 0 },
      { name_bn: 'নারী স্বাস্থ্য', name_en: 'Womens Health', slug: 'womens-health', description: 'নারীদের স্বাস্থ্য সুরক্ষা ও মাতৃস্বাস্থ্য', is_region: 0 },
      { name_bn: 'মানসিক স্বাস্থ্য', name_en: 'Mental Health', slug: 'mental-health', description: 'মানসিক প্রশান্তি ও মানসিক স্বাস্থ্য যত্ন', is_region: 0 },
      { name_bn: 'চিকিৎসা ও পরামর্শ', name_en: 'Medical Advice', slug: 'medical-advice', description: 'বিশেষজ্ঞ চিকিৎসকদের পরামর্শ ও চিকিৎসা তথ্য', is_region: 0 },
    ],
  },
];
