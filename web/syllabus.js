/* Sarmalix syllabus data: subjects and topics per exam, plus the parts of a full mock exam.
 * Topic lists are a study checklist based on commonly published exam outlines; always check the
 * official exam guide (ÖSYM) for the current syllabus. UMD: window.SarmalixSyllabus / module.exports. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SarmalixSyllabus = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var S = {
    YKS: [
      { subject: "TYT Türkçe", topics: ["Sözcükte anlam", "Cümlede anlam", "Paragraf", "Ses bilgisi", "Yazım kuralları", "Noktalama işaretleri", "Sözcük türleri", "Fiiller ve fiilimsiler", "Cümlenin ögeleri", "Anlatım bozuklukları", "Sözel mantık"] },
      { subject: "TYT Matematik", topics: ["Temel kavramlar", "Sayı basamakları", "Bölme ve bölünebilme", "EBOB-EKOK", "Rasyonel sayılar", "Basit eşitsizlikler", "Mutlak değer", "Üslü sayılar", "Köklü sayılar", "Çarpanlara ayırma", "Oran-orantı", "Problemler", "Kümeler", "Fonksiyonlar", "Permütasyon-kombinasyon-olasılık", "Veri ve istatistik", "Geometri: açılar ve üçgenler", "Geometri: çokgenler, çember, daire", "Analitik geometri"] },
      { subject: "TYT Fizik", topics: ["Fizik bilimine giriş", "Madde ve özellikleri", "Hareket ve kuvvet", "İş, güç, enerji", "Isı ve sıcaklık", "Elektrostatik", "Elektrik ve manyetizma", "Basınç ve kaldırma kuvveti", "Dalgalar", "Optik"] },
      { subject: "TYT Kimya", topics: ["Kimya bilimi", "Atom ve periyodik sistem", "Kimyasal türler arası etkileşimler", "Maddenin halleri", "Doğa ve kimya", "Kimyanın temel kanunları", "Asitler, bazlar ve tuzlar", "Karışımlar", "Kimya her yerde"] },
      { subject: "TYT Biyoloji", topics: ["Canlıların ortak özellikleri", "Canlıların temel bileşenleri", "Hücre ve organeller", "Madde geçişleri", "Canlıların sınıflandırılması", "Hücre bölünmeleri", "Kalıtım", "Ekosistem ekolojisi"] },
      { subject: "TYT Tarih ve Coğrafya", topics: ["Tarih bilimi ve ilk uygarlıklar", "İslamiyet öncesi Türk tarihi", "Osmanlı kuruluş ve yükselme", "Osmanlı gerileme ve dağılma", "Kurtuluş Savaşı", "Atatürk ilke ve inkılapları", "Doğa ve insan, harita bilgisi", "Dünya'nın şekli ve hareketleri", "İklim", "Nüfus ve yerleşme", "Ekonomik faaliyetler"] },
      { subject: "TYT Felsefe ve Din", topics: ["Felsefe: bilgi, varlık, ahlak", "Felsefe: siyaset, sanat, din", "Din kültürü: inanç ve ibadet", "Din kültürü: ahlak ve değerler"] },
      { subject: "AYT Matematik", topics: ["Polinomlar", "İkinci dereceden denklemler", "Karmaşık sayılar", "Parabol", "Logaritma", "Diziler", "Trigonometri", "Limit ve süreklilik", "Türev", "İntegral", "Çember ve daire", "Katı cisimler", "Olasılık"] },
      { subject: "AYT Fizik", topics: ["Vektörler", "Bağıl hareket", "Newton'un hareket yasaları", "Atışlar", "İş, güç, enerji", "İtme ve momentum", "Tork ve denge", "Elektriksel kuvvet ve alan", "Manyetizma", "Alternatif akım", "Dalga mekaniği", "Atom fiziği", "Modern fizik"] },
      { subject: "AYT Kimya", topics: ["Modern atom teorisi", "Gazlar", "Çözeltiler", "Kimyasal tepkimelerde enerji", "Kimyasal tepkimelerde hız", "Kimyasal denge", "Asit-baz dengesi", "Çözünürlük dengesi", "Kimya ve elektrik", "Organik kimya"] },
      { subject: "AYT Biyoloji", topics: ["Sinir sistemi", "Endokrin sistem", "Duyu organları", "Destek ve hareket sistemi", "Sindirim sistemi", "Dolaşım ve bağışıklık", "Solunum ve boşaltım", "Üreme ve gelişme", "Genetik ve biyoteknoloji", "Fotosentez ve kemosentez", "Hücresel solunum", "Bitki biyolojisi"] },
      { subject: "AYT Edebiyat", topics: ["Şiir bilgisi", "Edebi sanatlar", "İslamiyet öncesi ve Divan edebiyatı", "Halk edebiyatı", "Tanzimat edebiyatı", "Servet-i Fünun ve Fecr-i Ati", "Milli edebiyat", "Cumhuriyet dönemi şiir", "Cumhuriyet dönemi roman ve hikâye", "Tiyatro ve edebi akımlar"] }
    ],
    KPSS: [
      { subject: "Türkçe", topics: ["Sözcükte anlam", "Cümlede anlam", "Paragraf", "Ses bilgisi", "Yapı bilgisi", "Sözcük türleri", "Cümle bilgisi", "Yazım ve noktalama", "Anlatım bozuklukları", "Sözel mantık"] },
      { subject: "Matematik", topics: ["Temel kavramlar", "Sayılar", "Bölme ve bölünebilme", "EBOB-EKOK", "Rasyonel ve ondalıklı sayılar", "Üslü ve köklü sayılar", "Oran-orantı", "Yüzde, kâr-zarar, faiz", "Denklemler ve problemler", "Hız-iş-karışım problemleri", "Kümeler ve fonksiyonlar", "Permütasyon-kombinasyon-olasılık", "Tablo ve grafikler", "Geometri"] },
      { subject: "Tarih", topics: ["İslamiyet öncesi Türk devletleri", "İlk Türk-İslam devletleri", "Anadolu Selçuklu ve beylikler", "Osmanlı kuruluş ve yükselme", "Osmanlı duraklama, gerileme, dağılma", "Osmanlı kültür ve medeniyeti", "XX. yüzyıl başında Osmanlı", "Milli Mücadele hazırlık ve savaşlar", "Atatürk dönemi iç ve dış politika", "Atatürk ilke ve inkılapları", "Çağdaş Türk ve dünya tarihi"] },
      { subject: "Coğrafya", topics: ["Türkiye'nin coğrafi konumu", "Yer şekilleri", "İklim ve bitki örtüsü", "Nüfus ve yerleşme", "Tarım, hayvancılık, ormancılık", "Madenler ve enerji", "Sanayi, ticaret, ulaşım", "Turizm", "Bölgeler coğrafyası"] },
      { subject: "Vatandaşlık", topics: ["Hukukun temel kavramları", "Devlet biçimleri ve demokrasi", "Anayasa hukuku ve 1982 Anayasası", "Temel hak ve ödevler", "Yasama", "Yürütme", "Yargı", "İdare hukuku", "Uluslararası kuruluşlar"] },
      { subject: "Güncel Bilgiler", topics: ["Ulusal ve uluslararası gelişmeler", "Kültür ve sanat", "Spor ve bilim", "Kurum ve kuruluşlar", "Türkiye ekonomisi güncel"] },
      { subject: "Eğitim Bilimleri", topics: ["Gelişim psikolojisi", "Öğrenme psikolojisi", "Program geliştirme", "Ölçme ve değerlendirme", "Rehberlik", "Öğretim yöntem ve teknikleri", "Sınıf yönetimi"] }
    ],
    YDS: [
      { subject: "Grammar", topics: ["Tenses", "Modals", "Passive voice", "Conditionals", "Noun clauses", "Relative clauses", "Adverbial clauses", "Gerunds and infinitives", "Participles", "Conjunctions and linking words", "Prepositions", "Inversion and emphasis"] },
      { subject: "Vocabulary", topics: ["Academic words", "Phrasal verbs", "Collocations", "Idioms", "Synonyms and antonyms", "Word formation"] },
      { subject: "Reading", topics: ["Main idea", "Detail and inference", "Reference questions", "Vocabulary in context", "Cloze test", "Paragraph completion", "Sentence completion", "Irrelevant sentence", "Dialogue completion"] },
      { subject: "Translation", topics: ["English to Turkish", "Turkish to English", "Restatement", "Sentence structure analysis"] }
    ],
    ALES: [
      { subject: "Sayısal", topics: ["Temel kavramlar ve sayılar", "Bölünebilme, EBOB-EKOK", "Rasyonel sayılar, üslü ve köklü sayılar", "Oran-orantı, yüzde", "Problemler", "Denklemler ve eşitsizlikler", "Mutlak değer", "Kümeler, fonksiyonlar", "Permütasyon, kombinasyon, olasılık", "Sayısal mantık", "Geometri", "Tablo ve grafik yorumlama"] },
      { subject: "Sözel", topics: ["Sözcükte anlam", "Cümlede anlam", "Paragraf", "Sözel mantık", "Anlatım bozuklukları", "Yazım ve noktalama", "Cümle tamamlama"] }
    ]
  };

  /** Parts of a full mock exam (hint = typical question count, only a hint). */
  var MOCK_PARTS = {
    YKS: [{ name: "TYT Türkçe", hint: 40 }, { name: "TYT Sosyal", hint: 20 }, { name: "TYT Matematik", hint: 40 }, { name: "TYT Fen", hint: 20 }, { name: "AYT Matematik", hint: 40 }, { name: "AYT Fen", hint: 40 }, { name: "AYT Edebiyat-Sosyal", hint: 40 }],
    KPSS: [{ name: "Türkçe", hint: 30 }, { name: "Matematik", hint: 30 }, { name: "Tarih", hint: 27 }, { name: "Coğrafya", hint: 18 }, { name: "Vatandaşlık", hint: 9 }, { name: "Güncel", hint: 6 }],
    YDS: [{ name: "Tüm test", hint: 80 }],
    ALES: [{ name: "Sayısal", hint: 50 }, { name: "Sözel", hint: 50 }]
  };

  function exams() { return Object.keys(S); }
  function subjectsOf(exam) { return (S[exam] || []).map(function (g) { return g.subject; }); }
  function topicsOf(exam, subject) {
    var g = (S[exam] || []).filter(function (x) { return x.subject === subject; })[0];
    return g ? g.topics.slice() : [];
  }
  function topicKey(exam, subject, topic) { return exam + "|" + subject + "|" + topic; }
  function allTopics(exam) {
    var out = [];
    (S[exam] || []).forEach(function (g) {
      g.topics.forEach(function (t) { out.push({ key: topicKey(exam, g.subject, t), exam: exam, subject: g.subject, topic: t }); });
    });
    return out;
  }

  return { DATA: S, MOCK_PARTS: MOCK_PARTS, exams: exams, subjectsOf: subjectsOf, topicsOf: topicsOf, topicKey: topicKey, allTopics: allTopics };
});
