-- DDF NEWS – Idempotent Migration 002: Seed Official Category Taxonomy (5 Parents + 34 Subcategories)
-- Safe to run multiple times in Supabase SQL Editor.

INSERT INTO public.categories (parent_id, name_bn, name_en, slug, description, is_region, display_order, is_active)
VALUES
  (NULL, 'জামালপুর', 'Jamalpur', 'jamalpur', 'জামালপুর জেলা ও সকল উপজেলার সর্বশেষ সংবাদ', TRUE, 1, TRUE),
  (NULL, 'বিভাগীয় সংবাদ', 'Divisional News', 'divisional', 'বাংলাদেশের আটটি বিভাগের আঞ্চলিক ও উন্নয়ন সংবাদ', TRUE, 2, TRUE),
  (NULL, 'জাতীয় সংবাদ', 'National News', 'national', 'বাংলাদেশের জাতীয়, রাজনৈতিক, অর্থনৈতিক ও সারাদেশের সংবাদ', FALSE, 3, TRUE),
  (NULL, 'আন্তর্জাতিক', 'International', 'international', 'বিশ্বজুড়ে ঘটে যাওয়া সর্বশেষ আন্তর্জাতিক সংবাদ', FALSE, 4, TRUE),
  (NULL, 'স্বাস্থ্য টিপস', 'Health Tips', 'health-tips', 'স্বাস্থ্য সচেতনতা, পুষ্টি, রোগ প্রতিরোধ ও চিকিৎসা পরামর্শ', FALSE, 5, TRUE)
ON CONFLICT (slug) DO UPDATE SET
  parent_id = NULL,
  name_bn = EXCLUDED.name_bn,
  name_en = EXCLUDED.name_en,
  description = EXCLUDED.description,
  is_region = EXCLUDED.is_region,
  display_order = EXCLUDED.display_order,
  is_active = TRUE;

-- Jamalpur upazilas
INSERT INTO public.categories (parent_id, name_bn, name_en, slug, description, is_region, display_order, is_active)
SELECT p.id, v.name_bn, v.name_en, v.slug, v.description, v.is_region, v.display_order, TRUE
FROM public.categories p
JOIN (VALUES
  ('দেওয়ানগঞ্জ', 'Dewanganj', 'dewanganj', 'দেওয়ানগঞ্জ উপজেলার সর্বশেষ সংবাদ ও উন্নয়ন', TRUE, 10),
  ('জামালপুর সদর', 'Jamalpur Sadar', 'jamalpur-sadar', 'জামালপুর সদর উপজেলার সংবাদ ও প্রতিবেদন', TRUE, 11),
  ('ইসলামপুর', 'Islampur', 'islampur', 'ইসলামপুর উপজেলার সংবাদ ও খবরাখবর', TRUE, 12),
  ('মেলান্দহ', 'Melandah', 'melandah', 'মেলান্দহ উপজেলার খবরাখবর', TRUE, 13),
  ('মাদারগঞ্জ', 'Madarganj', 'madarganj', 'মাদারগঞ্জ উপজেলার সর্বশেষ সংবাদ', TRUE, 14),
  ('সরিষাবাড়ী', 'Sarishabari', 'sarishabari', 'সরিষাবাড়ী উপজেলার সংবাদ ও প্রতিবেদন', TRUE, 15),
  ('বকশীগঞ্জ', 'Bakshiganj', 'bakshiganj', 'বকশীগঞ্জ উপজেলার সর্বশেষ খবরাখবর', TRUE, 16)
) AS v(name_bn, name_en, slug, description, is_region, display_order) ON TRUE
WHERE p.slug = 'jamalpur'
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  name_bn = EXCLUDED.name_bn,
  name_en = EXCLUDED.name_en,
  description = EXCLUDED.description,
  is_region = EXCLUDED.is_region,
  display_order = EXCLUDED.display_order,
  is_active = TRUE;

-- Divisional news
INSERT INTO public.categories (parent_id, name_bn, name_en, slug, description, is_region, display_order, is_active)
SELECT p.id, v.name_bn, v.name_en, v.slug, v.description, v.is_region, v.display_order, TRUE
FROM public.categories p
JOIN (VALUES
  ('ঢাকা বিভাগ', 'Dhaka Division', 'dhaka-division', 'ঢাকা বিভাগের সকল জেলার সংবাদ', TRUE, 17),
  ('চট্টগ্রাম বিভাগ', 'Chattogram Division', 'chattogram-division', 'চট্টগ্রাম বিভাগের সকল জেলার সংবাদ', TRUE, 18),
  ('রাজশাহী বিভাগ', 'Rajshahi Division', 'rajshahi-division', 'রাজশাহী বিভাগের সকল জেলার সংবাদ', TRUE, 19),
  ('খুলনা বিভাগ', 'Khulna Division', 'khulna-division', 'খুলনা বিভাগের সকল জেলার সংবাদ', TRUE, 20),
  ('বরিশাল বিভাগ', 'Barishal Division', 'barishal-division', 'বরিশাল বিভাগের সকল জেলার সংবাদ', TRUE, 21),
  ('সিলেট বিভাগ', 'Sylhet Division', 'sylhet-division', 'সিলেট বিভাগের সকল জেলার সংবাদ', TRUE, 22),
  ('রংপুর বিভাগ', 'Rangpur Division', 'rangpur-division', 'রংপুর বিভাগের সকল জেলার সংবাদ', TRUE, 23),
  ('ময়মনসিংহ বিভাগ', 'Mymensingh Division', 'mymensingh-division', 'ময়মনসিংহ বিভাগের সকল জেলার সংবাদ', TRUE, 24)
) AS v(name_bn, name_en, slug, description, is_region, display_order) ON TRUE
WHERE p.slug = 'divisional'
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  name_bn = EXCLUDED.name_bn,
  name_en = EXCLUDED.name_en,
  description = EXCLUDED.description,
  is_region = EXCLUDED.is_region,
  display_order = EXCLUDED.display_order,
  is_active = TRUE;

-- National news
INSERT INTO public.categories (parent_id, name_bn, name_en, slug, description, is_region, display_order, is_active)
SELECT p.id, v.name_bn, v.name_en, v.slug, v.description, v.is_region, v.display_order, TRUE
FROM public.categories p
JOIN (VALUES
  ('সারাদেশের গুরুত্বপূর্ণ সংবাদ', 'Bangladesh Important', 'bangladesh-important', 'সারাদেশের গুরুত্বপূর্ণ ও আলোচিত সংবাদ', FALSE, 25),
  ('রাজনীতি', 'Politics', 'politics', 'রাজনৈতিক বিশ্লেষণ, দলীয় ও নির্বাচন সংবাদ', FALSE, 26),
  ('অপরাধ', 'Crime', 'crime', 'আইন-শৃঙ্খলা ও অপরাধ বিষয়ক প্রতিবেদন', FALSE, 27),
  ('শিক্ষা', 'Education', 'education', 'শিক্ষাঙ্গন, পরীক্ষা, ফলাফল ও ভর্তি তথ্য', FALSE, 28),
  ('অর্থনীতি', 'Economy', 'economy', 'ব্যবসা-বাণিজ্য, ব্যাংক, কৃষি ও শেয়ারবাজার', FALSE, 29),
  ('আইন ও আদালত', 'Law & Court', 'law-court', 'আদালতের রায়, আইন ও বিচার সংক্রান্ত সংবাদ', FALSE, 30)
) AS v(name_bn, name_en, slug, description, is_region, display_order) ON TRUE
WHERE p.slug = 'national'
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  name_bn = EXCLUDED.name_bn,
  name_en = EXCLUDED.name_en,
  description = EXCLUDED.description,
  is_region = EXCLUDED.is_region,
  display_order = EXCLUDED.display_order,
  is_active = TRUE;

-- International news
INSERT INTO public.categories (parent_id, name_bn, name_en, slug, description, is_region, display_order, is_active)
SELECT p.id, v.name_bn, v.name_en, v.slug, v.description, v.is_region, v.display_order, TRUE
FROM public.categories p
JOIN (VALUES
  ('বিশ্ব সংবাদ', 'World News', 'world-news', 'বৈশ্বিক রাজনীতি, কূটনীতি ও বিশ্ব সংবাদ', FALSE, 31),
  ('এশিয়া', 'Asia', 'asia', 'এশিয়া মহাদেশের সাম্প্রতিক সংবাদ', FALSE, 32),
  ('ইউরোপ', 'Europe', 'europe', 'ইউরোপের দেশসমূহের সর্বশেষ খবর', FALSE, 33),
  ('মধ্যপ্রাচ্য', 'Middle East', 'middle-east', 'মধ্যপ্রাচ্যের রাজনীতি ও প্রবাসী সংবাদ', FALSE, 34),
  ('আমেরিকা', 'Americas', 'america', 'উত্তর ও দক্ষিণ আমেরিকার সংবাদ', FALSE, 35),
  ('অন্যান্য দেশ', 'Other Countries', 'other-countries', 'আফ্রিকা, ওশেনিয়া ও অন্যান্য দেশের সংবাদ', FALSE, 36)
) AS v(name_bn, name_en, slug, description, is_region, display_order) ON TRUE
WHERE p.slug = 'international'
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  name_bn = EXCLUDED.name_bn,
  name_en = EXCLUDED.name_en,
  description = EXCLUDED.description,
  is_region = EXCLUDED.is_region,
  display_order = EXCLUDED.display_order,
  is_active = TRUE;

-- Health tips
INSERT INTO public.categories (parent_id, name_bn, name_en, slug, description, is_region, display_order, is_active)
SELECT p.id, v.name_bn, v.name_en, v.slug, v.description, v.is_region, v.display_order, TRUE
FROM public.categories p
JOIN (VALUES
  ('স্বাস্থ্য সচেতনতা', 'Health Awareness', 'health-awareness', 'দৈনন্দিন সুস্থ জীবনযাপন ও স্বাস্থ্য সচেতনতা', FALSE, 37),
  ('পুষ্টি ও খাদ্যাভ্যাস', 'Nutrition & Diet', 'nutrition-diet', 'সুষম খাদ্য, পুষ্টিগুণ ও স্বাস্থ্যকর খাদ্যাভ্যাস', FALSE, 38),
  ('রোগ ও প্রতিকার', 'Disease & Remedy', 'disease-remedy', 'সাধারণ ও জটিল রোগের লক্ষণ ও প্রতিকার', FALSE, 39),
  ('শিশু স্বাস্থ্য', 'Child Health', 'child-health', 'শিশুর যত্ন, টিকা ও পুষ্টি বিষয়ক পরামর্শ', FALSE, 40),
  ('নারী স্বাস্থ্য', 'Womens Health', 'womens-health', 'নারীদের স্বাস্থ্য সুরক্ষা ও মাতৃস্বাস্থ্য', FALSE, 41),
  ('মানসিক স্বাস্থ্য', 'Mental Health', 'mental-health', 'মানসিক প্রশান্তি ও মানসিক স্বাস্থ্য যত্ন', FALSE, 42),
  ('চিকিৎসা ও পরামর্শ', 'Medical Advice', 'medical-advice', 'বিশেষজ্ঞ চিকিৎসকদের পরামর্শ ও চিকিৎসা তথ্য', FALSE, 43)
) AS v(name_bn, name_en, slug, description, is_region, display_order) ON TRUE
WHERE p.slug = 'health-tips'
ON CONFLICT (slug) DO UPDATE SET
  parent_id = EXCLUDED.parent_id,
  name_bn = EXCLUDED.name_bn,
  name_en = EXCLUDED.name_en,
  description = EXCLUDED.description,
  is_region = EXCLUDED.is_region,
  display_order = EXCLUDED.display_order,
  is_active = TRUE;
