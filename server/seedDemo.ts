import { db } from './db.ts';

export function seedDemoDataIfNeeded(): void {
  const alreadySeeded = db
    .prepare("SELECT value FROM site_settings WHERE key = 'demo_seeded'")
    .get() as { value: string } | undefined;

  if (alreadySeeded?.value === '1') {
    return;
  }

  const newsCount = (db.prepare('SELECT COUNT(*) as c FROM news').get() as { c: number }).c;
  if (newsCount > 0) {
    db.prepare(
      "INSERT INTO site_settings (key, value) VALUES ('demo_seeded', '1') ON CONFLICT(key) DO NOTHING",
    ).run();
    return;
  }

  const getCatId = (slug: string): number => {
    const row = db.prepare('SELECT id FROM categories WHERE slug = ? LIMIT 1').get(slug) as
      | { id: number }
      | undefined;
    if (row) return row.id;
    const fallback = db.prepare('SELECT id FROM categories ORDER BY id ASC LIMIT 1').get() as {
      id: number;
    };
    return fallback.id;
  };

  // 1. Reporters (no user accounts created; purely attribution records for editorial articles)
  const insertReporter = db.prepare(
    'INSERT INTO reporters (name, designation, beat_location, email, bio, is_active) VALUES (?, ?, ?, ?, ?, 1)',
  );
  const rep1 = Number(
    insertReporter.run(
      'মাহমুদুল হাসান',
      'দেওয়ানগঞ্জ ও জামালপুর প্রতিনিধি',
      'দেওয়ানগঞ্জ, জামালপুর',
      'dewanganj@ddfnews.com',
      'জামালপুর জেলার নদীভাঙন, কৃষি ও স্থানীয় উন্নয়ন বিষয়ে নিয়মিত প্রতিবেদন করেন।',
    ).lastInsertRowid,
  );
  const rep2 = Number(
    insertReporter.run(
      'তানভীর আহমেদ',
      'জ্যেষ্ঠ জাতীয় প্রতিবেদক',
      'ঢাকা',
      'dhaka@ddfnews.com',
      'জাতীয় অবকাঠামো, অর্থনীতি ও জনগুরুত্বপূর্ণ বিষয় কভার করেন।',
    ).lastInsertRowid,
  );
  const rep3 = Number(
    insertReporter.run(
      'ডা. ফারজানা করিম',
      'স্বাস্থ্য ও জীবনধারা ডেস্ক',
      'ঢাকা',
      'health@ddfnews.com',
      'চিকিৎসা পরামর্শ, পুষ্টি ও জনস্বাস্থ্য সচেতনতা বিষয়ক সম্পাদক।',
    ).lastInsertRowid,
  );

  // 2. Demo Published News Articles across all 5 pillars & Video News
  const articles: Array<{
    title: string;
    slug: string;
    subtitle: string;
    summary: string;
    content_html: string;
    featured_image: string;
    featured_caption: string;
    catSlug: string;
    location: string;
    reporterId: number;
    is_featured: number;
    is_important: number;
    is_breaking: number;
    news_type: 'article' | 'video' | 'photo';
    video_url: string;
    view_count: number;
    hoursAgo: number;
  }> = [
    {
      title: 'জামালপুরে ব্রহ্মপুত্র নদে পানি বৃদ্ধি, প্লাবিত হচ্ছে চরাঞ্চল ও কৃষি জমি',
      slug: 'jamalpur-brahmaputra-river-water-rise',
      subtitle: 'দেওয়ানগঞ্জ ও ইসলামপুরের নিম্নাঞ্চলে সতর্কতা জারি',
      summary:
        'টানা বৃষ্টি ও উজান থেকে নেমে আসা ঢলে জামালপুরের ব্রহ্মপুত্র নদের পানি বৃদ্ধি পেয়েছে। এতে দেওয়ানগঞ্জ ও ইসলামপুর উপজেলার চরাঞ্চলের বেশ কয়েকটি নিচু এলাকা প্লাবিত হয়েছে।',
      content_html:
        '<p>গত কয়েক দিনের টানা বর্ষণ ও উজান থেকে নেমে আসা পাহাড়ি ঢলের কারণে জামালপুরের ব্রহ্মপুত্র নদের পানি দ্রুত বাড়তে শুরু করেছে। পানি উন্নয়ন বোর্ডের তথ্যমতে, নদের কয়েকটি পয়েন্টে পানি বিপৎসীমার কাছাকাছি প্রবাহিত হচ্ছে।</p><p>দেওয়ানগঞ্জের চুকাইবাড়ী, চিকাজানী এবং ইসলামপুরের কুলকান্দি ও বেলগাছা ইউনিয়নের চরাঞ্চলের নিচু রাস্তায় পানি উঠেছে। স্থানীয় কৃষকেরা আগাম সবজি ও ফসল রক্ষায় ব্যস্ত সময় পার করছেন।</p><p>উপজেলা প্রশাসন জানিয়েছে, সম্ভাব্য পরিস্থিতি মোকাবিলায় জরুরি শুকনো খাবার ও আশ্রয়কেন্দ্র প্রস্তুত রাখা হয়েছে এবং সার্বক্ষণিক পর্যবেক্ষণ চলছে।</p>',
      featured_image: '/assets/demo/brahmaputra-river.jpg',
      featured_caption: 'দেওয়ানগঞ্জ অংশে ব্রহ্মপুত্র নদের বর্ধিত জলরাশি — ফাইল ছবি: DDF NEWS',
      catSlug: 'dewanganj',
      location: 'দেওয়ানগঞ্জ, জামালপুর',
      reporterId: rep1,
      is_featured: 1,
      is_important: 1,
      is_breaking: 1,
      news_type: 'article',
      video_url: '',
      view_count: 1840,
      hoursAgo: 1,
    },
    {
      title: 'জামালপুর শহরে অটোরিকশার শৃঙ্খলা ফেরাতে ট্রাফিক বিভাগের বিশেষ অভিযান',
      slug: 'jamalpur-town-traffic-discipline-drive',
      subtitle: 'প্রধান সড়কগুলোতে যানজট নিরসনে নতুন নির্দেশনা',
      summary:
        'জামালপুর জেলা শহরের প্রধান বাজার ও দয়াময়ী মোড় এলাকায় ব্যাটারিচালিত অটোরিকশার যানজট কমাতে নির্দিষ্ট লেন ও স্ট্যান্ড নির্ধারণ করেছে প্রশাসন।',
      content_html:
        '<p>জামালপুর শহরের ব্যস্ততম দয়াময়ী মোড়, গেটপাড় ও বকুলতলা এলাকায় দীর্ঘদিনের যানজট নিরসনে ট্রাফিক পুলিশ ও পৌরসভার যৌথ উদ্যোগে বিশেষ অভিযান শুরু হয়েছে।</p><p>অভিযানের আওতায় নির্ধারিত স্ট্যান্ডের বাইরে যাত্রী ওঠানামা বন্ধ এবং লাইসেন্সবিহীন যানবাহন নিয়ন্ত্রণে কাজ চলছে। স্থানীয় ব্যবসায়ী ও পথচারীরা এ উদ্যোগকে স্বাগত জানিয়েছেন।</p>',
      featured_image: '/assets/demo/bangladesh-town.jpg',
      featured_caption: 'জামালপুর শহরের ব্যস্ত সড়ক ও গণপরিবহন',
      catSlug: 'jamalpur-sadar',
      location: 'জামালপুর সদর',
      reporterId: rep1,
      is_featured: 0,
      is_important: 1,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 1290,
      hoursAgo: 2,
    },
    {
      title: 'ইসলামপুরে অবৈধ ড্রেজার ও বালু উত্তোলন বন্ধে ভ্রাম্যমাণ আদালতের অভিযান',
      slug: 'islampur-illegal-sand-dredging-operation',
      subtitle: 'নদীভাঙন রোধে প্রশাসনের কঠোর অবস্থান',
      summary:
        'ইসলামপুর উপজেলার যমুনা ও ব্রহ্মপুত্র তীরবর্তী এলাকায় অবৈধভাবে বালু উত্তোলনের দায়ে ভ্রাম্যমাণ আদালত পরিচালনা করে একাধিক ড্রেজার মেশিন জব্দ করা হয়েছে।',
      content_html:
        '<p>নদীভাঙন রোধ এবং ফসলি জমি সুরক্ষায় জামালপুরের ইসলামপুরে অবৈধ বালু উত্তোলনের বিরুদ্ধে ভ্রাম্যমাণ আদালত অভিযান পরিচালনা করেছে।</p><p>অভিযানকালে নদীর তীর ঘেঁষে বসানো তিনটি ড্রেজার মেশিন বিকল ও জরিমানা আদায় করা হয়। স্থানীয় প্রশাসন জানিয়েছে, জনস্বার্থে এ ধরনের অভিযান নিয়মিত চলবে।</p>',
      featured_image: '/assets/demo/brahmaputra-river.jpg',
      featured_caption: 'ইসলামপুরের নদী তীরবর্তী এলাকা',
      catSlug: 'islampur',
      location: 'ইসলামপুর, জামালপুর',
      reporterId: rep1,
      is_featured: 0,
      is_important: 1,
      is_breaking: 0,
      news_type: 'video',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      view_count: 980,
      hoursAgo: 3,
    },
    {
      title: 'মেলান্দহে আমন ধানের বাম্পার ফলনে কৃষকের মুখে হাসি, বাজারে ন্যায্যমূল্যের প্রত্যাশা',
      slug: 'melandah-paddy-harvest-bumper-yield',
      subtitle: 'মাঠে মাঠে ফসল কাটার উৎসব',
      summary:
        'অনুকূল আবহাওয়া ও সময়মতো কৃষি পরামর্শ পাওয়ায় মেলান্দহ উপজেলায় চলতি মৌসুমে ধানের বাম্পার ফলন হয়েছে বলে জানিয়েছে কৃষি বিভাগ।',
      content_html:
        '<p>জামালপুরের মেলান্দহ উপজেলার বিস্তীর্ণ ফসলের মাঠে এখন ধান কাটা ও মাড়াইয়ের ব্যস্ততা। আবহাওয়া অনুকূলে থাকায় এবং পোকামাকড়ের আক্রমণ কম হওয়ায় এবার ফলন লক্ষ্যমাত্রা ছাড়িয়ে গেছে।</p><p>কৃষকেরা জানান, ধানের বাজারদর স্থিতিশীল থাকলে উৎপাদন খরচ উঠিয়ে ভালো লাভ হবে বলে তারা আশা করছেন।</p>',
      featured_image: '/assets/demo/agriculture-harvest.jpg',
      featured_caption: 'মেলান্দহের ফসলের মাঠে ধান কাটায় ব্যস্ত কৃষকেরা',
      catSlug: 'melandah',
      location: 'মেলান্দহ, জামালপুর',
      reporterId: rep1,
      is_featured: 0,
      is_important: 1,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 875,
      hoursAgo: 4,
    },
    {
      title: 'ঢাকায় মেট্রোরেল যাত্রীসেবা ও সময়সূচি আরও সম্প্রসারণের উদ্যোগ',
      slug: 'dhaka-metro-rail-schedule-expansion',
      subtitle: 'সকাল থেকে রাত পর্যন্ত বাড়তি ট্রিপ চালুর পরিকল্পনা',
      summary:
        'রাজধানীর ব্যস্ত সময়গুলোতে যাত্রীচাপ সামাল দিতে মেট্রোরেলের হেডওয়ে কমানো এবং অতিরিক্ত কোচ সংযোজনের পরিকল্পনা নিয়েছে কর্তৃপক্ষ।',
      content_html:
        '<p>ঢাকা মহানগরীর গণপরিবহন ব্যবস্থায় স্বস্তি আনা মেট্রোরেলে প্রতিদিন রেকর্ড সংখ্যক যাত্রী যাতায়াত করছেন। অফিস সময়ে স্টেশনগুলোতে যাত্রীদের চাপ কমাতে ট্রেনের মধ্যবর্তী বিরতি আরও কমিয়ে আনার কাজ চলছে।</p><p>কর্তৃপক্ষ জানিয়েছে, যাত্রীসেবার মান ধরে রাখতে আধুনিক টিকিটিং ব্যবস্থা ও স্টেশন ব্যবস্থাপনাও আরও উন্নত করা হচ্ছে।</p>',
      featured_image: '/assets/demo/dhaka-metro.jpg',
      featured_caption: 'সন্ধ্যার আলোয় রাজধানীর মেট্রোরেল ও সড়ক পথ',
      catSlug: 'bangladesh-important',
      location: 'ঢাকা',
      reporterId: rep2,
      is_featured: 0,
      is_important: 1,
      is_breaking: 1,
      news_type: 'article',
      video_url: '',
      view_count: 2150,
      hoursAgo: 5,
    },
    {
      title: 'দেশের প্রধান নিত্যপণ্যের বাজার তদারকি জোরদার ও সরবরাহ বৃদ্ধির নির্দেশ',
      slug: 'national-essential-goods-market-monitoring',
      subtitle: 'সরবরাহ শৃঙ্খল স্বাভাবিক রাখতে সমন্বিত উদ্যোগ',
      summary:
        'সারা দেশের পাইকারি ও খুচরা বাজারে চাল, ডাল ও সবজিসহ নিত্যপ্রয়োজনীয় পণ্যের মূল্য স্থিতিশীল রাখতে নিয়মিত বাজার মনিটরিং পরিচালনা করা হচ্ছে।',
      content_html:
        '<p>ভোক্তাদের স্বস্তি দিতে দেশের বিভিন্ন জেলা ও বিভাগীয় শহরের বাজারগুলোতে মূল্যতালিকা প্রদর্শন ও রসিদ সংরক্ষণ নিশ্চিত করতে মাঠপর্যায়ে অভিযান চলছে।</p><p>সংশ্লিষ্ট কর্মকর্তারা জানান, মহাসড়কে পণ্যবাহী পরিবহন নির্বিঘ্ন রাখা এবং কৃত্রিম সংকট সৃষ্টিকারীদের বিরুদ্ধে আইনানুগ ব্যবস্থা গ্রহণ করা হচ্ছে।</p>',
      featured_image: '/assets/demo/bangladesh-town.jpg',
      featured_caption: 'স্থানীয় বাজারে নিত্যপণ্য ক্রয়-বিক্রয়',
      catSlug: 'economy',
      location: 'ঢাকা ও সারাদেশ',
      reporterId: rep2,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 1120,
      hoursAgo: 6,
    },
    {
      title: 'ময়মনসিংহ বিভাগে গ্রামীণ সড়ক ও সেতু সংস্কার প্রকল্পের কাজ দ্রুত এগিয়ে চলছে',
      slug: 'mymensingh-division-rural-road-bridge-project',
      subtitle: 'কৃষিপণ্য পরিবহনে কমবে সময় ও ব্যয়',
      summary:
        'ময়মনসিংহ, জামালপুর, শেরপুর ও নেত্রকোণা জেলার সংযোগ সড়ক এবং একাধিক ক্ষতিগ্রস্ত কালভার্ট ও সেতু পুনর্নির্মাণের কাজ চলমান রয়েছে।',
      content_html:
        '<p>ময়মনসিংহ বিভাগের চার জেলার আন্তঃউপজেলা যোগাযোগ ব্যবস্থা উন্নত করতে এলজিইডি ও সড়ক বিভাগের অধীনে একাধিক উন্নয়ন প্রকল্প বাস্তবায়িত হচ্ছে।</p><p>প্রকল্পগুলো শেষ হলে কৃষিপণ্য সরাসরি বিভাগীয় ও কেন্দ্রীয় বাজারে পরিবহন করা আরও সহজ ও সাশ্রয়ী হবে।</p>',
      featured_image: '/assets/demo/agriculture-harvest.jpg',
      featured_caption: 'গ্রামীণ কৃষি অর্থনীতি ও সড়ক যোগাযোগ',
      catSlug: 'mymensingh-division',
      location: 'ময়মনসিংহ বিভাগ',
      reporterId: rep1,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 740,
      hoursAgo: 7,
    },
    {
      title: 'ঢাকা ও চট্টগ্রাম বিভাগে শিক্ষাপ্রতিষ্ঠানে ডিজিটাল ল্যাব আধুনিকায়ন',
      slug: 'dhaka-chattogram-digital-school-labs',
      subtitle: 'তথ্যপ্রযুক্তি শিক্ষায় নতুন গতি',
      summary:
        'মাধ্যমিক ও উচ্চমাধ্যমিক পর্যায়ে শিক্ষার্থীদের হাতে-কলমে কম্পিউটার ও বিজ্ঞান শিক্ষার সুযোগ বাড়াতে নতুন ল্যাব সরঞ্জাম বিতরণ করা হয়েছে।',
      content_html:
        '<p>বিভাগীয় পর্যায়ের সরকারি ও এমপিওভুক্ত শিক্ষাপ্রতিষ্ঠানগুলোতে আধুনিক কম্পিউটার ল্যাব ও উচ্চগতির ইন্টারনেট সংযোগ নিশ্চিত করার উদ্যোগ নেওয়া হয়েছে।</p><p>শিক্ষাবিদরা মনে করেন, প্রযুক্তিনির্ভর দক্ষ মানবসম্পদ গড়ে তুলতে এ ধরনের উদ্যোগ মাইলফলক হয়ে থাকবে।</p>',
      featured_image: '/assets/demo/dhaka-metro.jpg',
      featured_caption: 'নগর অবকাঠামো ও আধুনিক শিক্ষা ব্যবস্থা',
      catSlug: 'dhaka-division',
      location: 'ঢাকা বিভাগ',
      reporterId: rep2,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 680,
      hoursAgo: 8,
    },
    {
      title: 'বৈশ্বিক জলবায়ু সম্মেলনে উন্নয়নশীল দেশগুলোর অর্থায়ন বৃদ্ধির জোর দাবি',
      slug: 'global-climate-summit-developing-nations-funding',
      subtitle: 'নদীভাঙন ও উপকূল সুরক্ষায় আন্তর্জাতিক সহযোগিতার আহ্বান',
      summary:
        'জলবায়ু পরিবর্তনের ঝুঁকিতে থাকা দেশগুলোর অভিযোজন ও ক্ষতিপূরণ তহবিল দ্রুত ছাড় করার আহ্বান জানিয়েছেন আন্তর্জাতিক সম্মেলনে অংশ নেওয়া প্রতিনিধিরা।',
      content_html:
        '<p>আন্তর্জাতিক জলবায়ু ও টেকসই উন্নয়ন সম্মেলনে বাংলাদেশের মতো জলবায়ু ঝুঁকিপূর্ণ দেশগুলোর জন্য সহজ শর্তে অর্থায়ন ও প্রযুক্তি হস্তান্তরের দাবি জোরালোভাবে উঠে এসেছে।</p><p>সম্মেলনে বক্তারা বলেন, কার্বন নিঃসরণ কমানোর পাশাপাশি নদীভাঙন ও ঘূর্ণিঝড়প্রবণ অঞ্চলের মানুষের জীবন-জীবিকা রক্ষায় বৈশ্বিক প্রতিশ্রুতি বাস্তবায়ন এখন সময়ের দাবি।</p>',
      featured_image: '/assets/demo/global-summit.jpg',
      featured_caption: 'আন্তর্জাতিক কূটনৈতিক সম্মেলনের মূল অধিবেশন',
      catSlug: 'world-news',
      location: 'জেনেভা · আন্তর্জাতিক ডেস্ক',
      reporterId: rep2,
      is_featured: 0,
      is_important: 0,
      is_breaking: 1,
      news_type: 'article',
      video_url: '',
      view_count: 910,
      hoursAgo: 9,
    },
    {
      title: 'এশিয়া ও মধ্যপ্রাচ্যে প্রবাসী কর্মীদের জন্য নতুন দক্ষতা উন্নয়ন ও রেমিট্যান্স সুবিধা',
      slug: 'asia-middle-east-expatriate-skill-remittance',
      subtitle: 'বৈধ পথে রেমিট্যান্স পাঠাতে প্রণোদনা ও ডিজিটাল সেবা',
      summary:
        'মধ্যপ্রাচ্য ও দক্ষিণ-পূর্ব এশিয়ায় কর্মরত বাংলাদেশি প্রবাসীদের জন্য ব্যাংকিং চ্যানেলে দ্রুত অর্থ প্রেরণ ও আইনি সহায়তা কেন্দ্র সম্প্রসারিত হচ্ছে।',
      content_html:
        '<p>প্রবাসী কর্মীদের কল্যাণে দূতাবাসগুলোতে হেল্পডেস্ক ও ডিজিটাল পাসপোর্ট নবায়ন প্রক্রিয়া আরও সহজ করা হয়েছে। পাশাপাশি কারিগরি প্রশিক্ষণ কেন্দ্রের মাধ্যমে দক্ষ কর্মী পাঠানোর ওপর জোর দেওয়া হচ্ছে।</p>',
      featured_image: '/assets/demo/global-summit.jpg',
      featured_caption: 'আন্তর্জাতিক শ্রম ও অর্থনৈতিক সহযোগিতা বৈঠক',
      catSlug: 'middle-east',
      location: 'আন্তর্জাতিক ডেস্ক',
      reporterId: rep2,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 615,
      hoursAgo: 10,
    },
    {
      title: 'উপজেলা হাসপাতালে ২৪ ঘণ্টা জরুরি চিকিৎসা ও বিশেষজ্ঞ চিকিৎসক পদায়নের দাবি',
      slug: 'upazila-hospital-emergency-care-improvement',
      subtitle: 'স্বাস্থ্যসেবা নিশ্চিত করতে নতুন নির্দেশনা',
      summary:
        'জামালপুরসহ দেশের মফস্বল এলাকার স্বাস্থ্য কমপ্লেক্সগুলোতে জরুরি বিভাগ, প্যাথলজি সেবা ও মাতৃস্বাস্থ্য সুরক্ষা জোরদার করার পদক্ষেপ নেওয়া হয়েছে।',
      content_html:
        '<p>গ্রামীণ জনগোষ্ঠীর দোরগোড়ায় মানসম্মত স্বাস্থ্যসেবা পৌঁছে দিতে উপজেলা স্বাস্থ্য কমপ্লেক্সগুলোতে চিকিৎসক উপস্থিতি ও প্রয়োজনীয় ওষুধ সরবরাহ নিশ্চিত করতে মনিটরিং বাড়ানো হয়েছে।</p><p>চিকিৎসকেরা জানান, সময়মতো প্রাথমিক রোগ নির্ণয় হলে জটিল রোগের ঝুঁকি অনেকটাই কমিয়ে আনা সম্ভব।</p>',
      featured_image: '/assets/demo/hospital-care.jpg',
      featured_caption: 'হাসপাতালের বহির্বিভাগে রোগীদের চিকিৎসা পরামর্শ',
      catSlug: 'medical-advice',
      location: 'স্বাস্থ্য ডেস্ক',
      reporterId: rep3,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'video',
      video_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      view_count: 1430,
      hoursAgo: 11,
    },
    {
      title: 'আবহাওয়া পরিবর্তনে জ্বর ও সর্দি-কাশি থেকে বাঁচতে চিকিৎসকের ৫ জরুরি পরামর্শ',
      slug: 'seasonal-flu-prevention-doctor-tips',
      subtitle: 'রোগ প্রতিরোধ ক্ষমতা বাড়াতে সুষম খাদ্যাভ্যাস ও পর্যাপ্ত পানি পান',
      summary:
        'দিন ও রাতের তাপমাত্রার তারতম্যের কারণে শিশু ও বয়স্কদের মধ্যে মৌসুমি জ্বর ও শ্বাসকষ্টের প্রবণতা বাড়ছে। প্রতিরোধে সচেতনতার পরামর্শ দিয়েছেন বিশেষজ্ঞরা।',
      content_html:
        '<p>মৌসুম পরিবর্তনের সময় ভাইরাসজনিত জ্বর, গলাব্যথা ও সর্দি-কাশি থেকে সুরক্ষিত থাকতে পরিচ্ছন্নতা বজায় রাখা ও বিশুদ্ধ পানি পান করা অত্যন্ত জরুরি।</p><ul><li>প্রতিদিন পর্যাপ্ত কুসুম গরম পানি ও ভিটামিন-সি সমৃদ্ধ ফলমূল গ্রহণ করুন।</li><li>শিশু ও প্রবীণদের ঠান্ডা বাতাস থেকে সুরক্ষিত রাখুন।</li><li>টানা তিন দিনের বেশি জ্বর থাকলে চিকিৎসকের পরামর্শ ব্যতীত অ্যান্টিবায়োটিক সেবন করবেন না।</li></ul>',
      featured_image: '/assets/demo/hospital-care.jpg',
      featured_caption: 'বিশেষজ্ঞ চিকিৎসকের স্বাস্থ্য পরামর্শ',
      catSlug: 'health-awareness',
      location: 'স্বাস্থ্য টিপস ডেস্ক',
      reporterId: rep3,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 1090,
      hoursAgo: 12,
    },
    {
      title: 'উচ্চ মাধ্যমিক ও সমমান পরীক্ষার প্রস্তুতিতে শিক্ষার্থীদের জন্য নতুন নির্দেশনা',
      slug: 'education-board-exam-preparation-guidelines',
      subtitle: 'নিয়মিত পাঠ্যবই অনুশীলনের পরামর্শ শিক্ষাবিদদের',
      summary:
        'আসন্ন পাবলিক পরীক্ষার রুটিন ও প্রশ্নকাঠামো অনুযায়ী শিক্ষার্থীদের মানসিক চাপমুক্ত থেকে প্রস্তুতি নেওয়ার আহ্বান জানিয়েছেন শিক্ষাবিদরা।',
      content_html:
        '<p>শিক্ষা বোর্ডের নির্দেশনা অনুসারে নির্ধারিত সিলেবাসে সৃজনশীল ও বহুনির্বাচনি অংশের অনুশীলনে নিয়মিত সময় দেওয়ার পরামর্শ দিয়েছেন কলেজের অধ্যক্ষরা।</p>',
      featured_image: '/assets/demo/bangladesh-town.jpg',
      featured_caption: 'শিক্ষা ডেস্ক প্রতিবেদন',
      catSlug: 'education',
      location: 'ঢাকা',
      reporterId: rep2,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 540,
      hoursAgo: 13,
    },
    {
      title: 'রংপুর ও রাজশাহী অঞ্চলে শীতকালীন সবজি চাষে কৃষকদের নতুন প্রযুক্তির ব্যবহার',
      slug: 'rajshahi-rangpur-winter-vegetable-farming',
      subtitle: 'নিরাপদ সবজি উৎপাদনে জৈব সার ও ফেরোমন ফাঁদ',
      summary:
        'রাসায়নিক কীটনাশক কমিয়ে নিরাপদ সবজি উৎপাদনে উত্তরাঞ্চলের কৃষকদের মধ্যে জৈব সার ও আধুনিক সেচ পদ্ধতির ব্যবহার দ্রুত জনপ্রিয় হচ্ছে।',
      content_html:
        '<p>উত্তরাঞ্চলের বিভিন্ন জেলায় বিষমুক্ত সবজি উৎপাদনে কৃষি সম্প্রসারণ অধিদপ্তরের মাঠকর্মীরা কৃষকদের প্রশিক্ষণ দিচ্ছেন। এর ফলে সবজির গুণগত মান ও বাজার চাহিদা দুটিই বেড়েছে।</p>',
      featured_image: '/assets/demo/agriculture-harvest.jpg',
      featured_caption: 'উত্তরাঞ্চলের কৃষি মাঠে কৃষকদের কর্মযজ্ঞ',
      catSlug: 'rajshahi-division',
      location: 'রাজশাহী বিভাগ',
      reporterId: rep1,
      is_featured: 0,
      is_important: 0,
      is_breaking: 0,
      news_type: 'article',
      video_url: '',
      view_count: 495,
      hoursAgo: 14,
    },
  ];

  const insertNews = db.prepare(`
    INSERT INTO news (
      title, slug, subtitle, summary, content_html, featured_image, featured_caption,
      category_id, location, reporter_id, status, is_featured, is_important, is_breaking,
      news_type, video_url, view_count, published_at, seo_title, seo_description, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, datetime('now', ?), ?, ?, datetime('now', ?), datetime('now', ?))
  `);

  for (const a of articles) {
    const catId = getCatId(a.catSlug);
    const offset = `-${a.hoursAgo} hours`;
    insertNews.run(
      a.title,
      a.slug,
      a.subtitle,
      a.summary,
      a.content_html,
      a.featured_image,
      a.featured_caption,
      catId,
      a.location,
      a.reporterId,
      a.is_featured,
      a.is_important,
      a.is_breaking,
      a.news_type,
      a.video_url,
      a.view_count,
      offset,
      a.title,
      a.summary,
      offset,
      offset,
    );
  }

  // 3. Breaking News Ticker Items
  const insertBreaking = db.prepare(
    'INSERT INTO breaking_news (headline, news_slug, external_url, is_active, priority) VALUES (?, ?, ?, 1, ?)',
  );
  insertBreaking.run(
    'জামালপুরে ব্রহ্মপুত্র নদে পানি বৃদ্ধি, প্লাবিত হচ্ছে চরাঞ্চল ও কৃষি জমি',
    'jamalpur-brahmaputra-river-water-rise',
    '',
    1,
  );
  insertBreaking.run(
    'ঢাকায় মেট্রোরেল যাত্রীসেবা ও সময়সূচি আরও সম্প্রসারণের উদ্যোগ',
    'dhaka-metro-rail-schedule-expansion',
    '',
    2,
  );
  insertBreaking.run(
    'বৈশ্বিক জলবায়ু সম্মেলনে উন্নয়নশীল দেশগুলোর অর্থায়ন বৃদ্ধির জোর দাবি',
    'global-climate-summit-developing-nations-funding',
    '',
    3,
  );

  // 4. Photo Gallery Media Items
  const insertMedia = db.prepare(
    'INSERT INTO media_gallery (title, caption, file_url, media_type, category_tag) VALUES (?, ?, ?, ?, ?)',
  );
  insertMedia.run(
    'সন্ধ্যায় ব্রহ্মপুত্র নদে জেলেদের নৌকা ও চরাঞ্চলের দৃশ্য',
    'দেওয়ানগঞ্জ, জামালপুর',
    '/assets/demo/brahmaputra-river.jpg',
    'photo',
    'জামালপুর',
  );
  insertMedia.run(
    'রাজধানী ঢাকার সন্ধ্যাকালীন মেট্রোরেল ও আলোকিত সড়ক',
    'ঢাকা',
    '/assets/demo/dhaka-metro.jpg',
    'photo',
    'জাতীয়',
  );
  insertMedia.run(
    'আমন ধানের ফসল কাটা ও মাড়াইয়ে ব্যস্ত কৃষকেরা',
    'মেলান্দহ, জামালপুর',
    '/assets/demo/agriculture-harvest.jpg',
    'photo',
    'কৃষি',
  );
  insertMedia.run(
    'জামালপুর জেলা শহরের সকালের ব্যস্ত জনজীবন',
    'জামালপুর সদর',
    '/assets/demo/bangladesh-town.jpg',
    'photo',
    'জামালপুর',
  );

  // 5. Demo Direct Advertiser & Sample Direct Banner Ads (NOT fake AdSense)
  const advId = Number(
    db
      .prepare(
        'INSERT INTO advertisers (name, company, email, phone, address, notes, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)',
      )
      .run(
        'DDF NEWS বাণিজ্যিক বিভাগ',
        'DDF Media Ad Desk',
        'ddfnewstv@gmail.com',
        '+880 1700-000000',
        'দেওয়ানগঞ্জ ও ঢাকা',
        'ডেমো ডিরেক্ট বিজ্ঞাপন স্লট প্রদর্শন',
      ).lastInsertRowid,
  );

  const insertAd = db.prepare(`
    INSERT INTO advertisements (
      advertiser_id, advertiser_name, title, position, ad_type,
      html_code, target_url, start_date, end_date, campaign_price, status, is_active
    ) VALUES (?, ?, ?, ?, 'html', ?, ?, ?, ?, ?, 'active', 1)
  `);

  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10);

  insertAd.run(
    advId,
    'DDF Media Ad Desk',
    'হেডার ব্যানার বিজ্ঞাপন স্লট (728×90)',
    'header_banner',
    '<div style="background:linear-gradient(90deg,#5c0707,#8b0f0f);color:#fff;padding:12px 20px;text-align:center;"><div style="font-size:16px;font-weight:700;">বিজ্ঞাপনের জন্য এখানে ক্লিক করুন</div><div style="font-size:11px;opacity:0.85;font-family:monospace;">728×90 · DDF NEWS Header Ad Slot</div></div>',
    '/advertise',
    today,
    nextYear,
    15000,
  );

  insertAd.run(
    advId,
    'DDF Media Ad Desk',
    'সাইডবার বিজ্ঞাপন স্লট (300×250)',
    'homepage_sidebar',
    '<div style="background:linear-gradient(180deg,#6e0a0a,#2a0404);color:#fff;padding:28px 16px;text-align:center;"><div style="font-size:18px;font-weight:700;margin-bottom:6px;">বিজ্ঞাপন দিন</div><div style="font-size:13px;opacity:0.92;margin-bottom:14px;">আপনার প্রতিষ্ঠানের বিজ্ঞাপন দিন</div><span style="display:inline-block;background:#fff;color:#111;padding:6px 14px;font-size:12px;font-weight:700;">এখানে ক্লিক করুন</span><div style="font-size:12px;opacity:0.8;margin-top:14px;font-family:monospace;">300×250</div></div>',
    '/advertise',
    today,
    nextYear,
    10000,
  );

  insertAd.run(
    advId,
    'DDF Media Ad Desk',
    'মোবাইল রেসপনসিভ ব্যানার স্লট',
    'mobile_banner',
    '<div style="background:linear-gradient(90deg,#7f1d1d,#171717);color:#fff;padding:10px 14px;text-align:center;"><div style="font-size:13px;font-weight:700;">আপনার ব্যবসার বিজ্ঞাপনের জন্য যোগাযোগ করুন</div><div style="font-size:11px;opacity:0.85;">DDF NEWS মোবাইল বিজ্ঞাপন স্লট</div></div>',
    '/advertise',
    today,
    nextYear,
    8000,
  );

  db.prepare(
    "INSERT INTO site_settings (key, value) VALUES ('demo_seeded', '1') ON CONFLICT(key) DO UPDATE SET value = '1'",
  ).run();
}
