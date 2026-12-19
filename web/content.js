/* Sarmalix built-in content: shadowing sentences, vocabulary pool, reading passages, subjects. */
window.SarmalixContent = {
  QUEST_LABELS: {
    mins: "25 dakika odaklan", cards: "10 kart tekrar et", shadow: "1 gölgeleme cümlesi söyle", match: "1 kelime eşleştirme turu bitir",
    topic: "1 konuyu tamamla", optic: "1 optik formu hesapla", mistake: "Yanlış defterine 1 soru ekle", drill: "1 konu testi çöz (AI)"
  },
  BADGES: {
    first_focus: { icon: "⏱️", title: "İlk Adım", desc: "İlk odak dakikası" },
    focus_10h: { icon: "🔥", title: "10 Saat", desc: "Toplam 10 saat odak" },
    focus_50h: { icon: "🏔️", title: "50 Saat", desc: "Toplam 50 saat odak" },
    streak_3: { icon: "📅", title: "3 Gün Seri", desc: "3 gün üst üste" },
    streak_7: { icon: "🗓️", title: "Haftalık Seri", desc: "7 gün üst üste" },
    streak_30: { icon: "👑", title: "Aylık Seri", desc: "30 gün üst üste" },
    cards_100: { icon: "🃏", title: "100 Tekrar", desc: "100 kart tekrarı" },
    cards_1000: { icon: "🧠", title: "1000 Tekrar", desc: "1000 kart tekrarı" },
    deck_50: { icon: "📚", title: "Büyük Deste", desc: "Destede 50 kart" },
    topics_10: { icon: "✅", title: "10 Konu", desc: "10 konu tamamla" },
    topics_50: { icon: "🎓", title: "50 Konu", desc: "50 konu tamamla" },
    mock_1: { icon: "📊", title: "İlk Deneme", desc: "İlk denemeni kaydet" },
    mock_5: { icon: "🏁", title: "Deneme Ustası", desc: "5 deneme kaydet" },
    mistakes_10: { icon: "📒", title: "Hatalardan Öğren", desc: "Deftere 10 yanlış ekle" },
    level_5: { icon: "⭐", title: "Seviye 5", desc: "5. seviyeye ulaş" },
    level_10: { icon: "🌟", title: "Seviye 10", desc: "10. seviyeye ulaş" },
    drills_5: { icon: "🧪", title: "Test Ustası", desc: "5 konu testi bitir" },
    drill_perfect: { icon: "🎯", title: "Tam İsabet", desc: "Bir testi hatasız bitir" },
    perfect_day: { icon: "💯", title: "Kusursuz Gün", desc: "Günün tüm görevleri" }
  },
  SUBJECTS: ["TYT", "AYT Mat-Fizik", "AYT Kimya", "AYT Biyoloji", "KPSS", "YDS / ALES", "Dil", "Diğer"],

  SHADOW: [
    { en: "Although the experiment was challenging, the team achieved remarkable results.", tr: "Deney zorlu olmasına rağmen ekip dikkate değer sonuçlar elde etti." },
    { en: "Consistent daily practice is the most effective way to master a language.", tr: "Düzenli günlük pratik, bir dilde ustalaşmanın en etkili yoludur." },
    { en: "Could you explain how this algorithm improves energy efficiency?", tr: "Bu algoritmanın enerji verimliliğini nasıl artırdığını açıklayabilir misiniz?" },
    { en: "The committee will postpone the decision until further evidence is available.", tr: "Komite, daha fazla kanıt elde edilene kadar kararı erteleyecek." },
    { en: "She managed to overcome every obstacle on her way to the top.", tr: "Zirveye giden yolda her engeli aşmayı başardı." },
    { en: "If I had known about the deadline, I would have started earlier.", tr: "Son tarihi bilseydim daha erken başlardım." },
    { en: "Public awareness of climate change has increased significantly over the past decade.", tr: "İklim değişikliği farkındalığı son on yılda belirgin şekilde arttı." },
    { en: "The results were consistent with what the researchers had predicted.", tr: "Sonuçlar, araştırmacıların öngördükleriyle tutarlıydı." },
    { en: "Rather than giving up, he decided to try a completely different approach.", tr: "Vazgeçmek yerine tamamen farklı bir yaklaşım denemeye karar verdi." },
    { en: "Reading widely is essential for building a rich vocabulary.", tr: "Geniş çaplı okumak, zengin bir kelime hazinesi oluşturmak için şarttır." }
  ],

  VOCAB: [
    { en: "mitigate", tr: "hafifletmek, azaltmak" },
    { en: "ubiquitous", tr: "her yerde bulunan" },
    { en: "corroborate", tr: "doğrulamak, desteklemek" },
    { en: "pragmatic", tr: "faydacı, pratik" },
    { en: "deteriorate", tr: "kötüleşmek" },
    { en: "ambiguous", tr: "belirsiz, çift anlamlı" },
    { en: "substantial", tr: "önemli ölçüde, kayda değer" },
    { en: "inevitable", tr: "kaçınılmaz" },
    { en: "comprehensive", tr: "kapsamlı" },
    { en: "reluctant", tr: "isteksiz" },
    { en: "alleviate", tr: "hafifletmek (acı, sorun)" },
    { en: "thrive", tr: "gelişmek, serpilmek" },
    { en: "scarce", tr: "kıt, az bulunan" },
    { en: "diminish", tr: "azalmak, küçülmek" },
    { en: "advocate", tr: "savunmak, savunucu" },
    { en: "implement", tr: "uygulamak" },
    { en: "obsolete", tr: "modası geçmiş, eskimiş" },
    { en: "profound", tr: "derin, köklü" },
    { en: "undermine", tr: "temelini sarsmak, zayıflatmak" },
    { en: "versatile", tr: "çok yönlü" },
    { en: "coherent", tr: "tutarlı, anlaşılır" },
    { en: "hinder", tr: "engellemek, geciktirmek" },
    { en: "prevalent", tr: "yaygın" },
    { en: "feasible", tr: "uygulanabilir, mümkün" }
  ],

  /* The [[word|meaning]] format is highlighted; tapping it adds the word to the deck. */
  READINGS: [
    "Modern science increasingly looks for ways to [[mitigate|hafifletmek, azaltmak]] climate risks. Researchers argue that [[ubiquitous|her yerde bulunan]] sensors help cities [[corroborate|doğrulamak, desteklemek]] environmental data in real time.",
    "Many students are [[reluctant|isteksiz]] to review old notes, yet a [[comprehensive|kapsamlı]] revision plan makes the exam far more [[feasible|uygulanabilir, mümkün]]. Without it, even strong knowledge may [[deteriorate|kötüleşmek]] quickly.",
    "Experts [[advocate|savunmak]] a [[pragmatic|faydacı, pratik]] approach to learning: short daily sessions help students [[thrive|gelişmek, serpilmek]], whereas last-minute cramming tends to [[undermine|temelini sarsmak, zayıflatmak]] long-term memory."
  ]
};

(function (D) {
  var academic = [
    ["analyze","analiz etmek"],["assess","değerlendirmek"],["assume","varsaymak"],["attribute","-e atfetmek; özellik"],
    ["consequence","sonuç, netice"],["constitute","oluşturmak"],["contradict","çelişmek"],["criteria","ölçütler"],
    ["derive","türetmek, kaynaklanmak"],["distinguish","ayırt etmek"],["emphasize","vurgulamak"],["enhance","artırmak, geliştirmek"],
    ["establish","kurmak, tesis etmek"],["estimate","tahmin etmek"],["evaluate","değerlendirmek"],["exceed","aşmak"],
    ["exhibit","sergilemek"],["facilitate","kolaylaştırmak"],["fluctuate","dalgalanmak"],["hypothesis","hipotez, varsayım"],
    ["illustrate","örneklemek, açıklamak"],["imply","ima etmek, gerektirmek"],["incorporate","içermek, bünyesine katmak"],
    ["indicate","göstermek, belirtmek"],["infer","çıkarım yapmak"],["integrate","bütünleştirmek"],["interpret","yorumlamak"],
    ["maintain","sürdürmek, korumak"],["modify","değiştirmek, uyarlamak"],["neglect","ihmal etmek"],["obtain","elde etmek"],
    ["overcome","üstesinden gelmek"],["perceive","algılamak"],["predominantly","ağırlıklı olarak"],["reinforce","pekiştirmek"],
    ["reveal","ortaya çıkarmak"],["significant","önemli, anlamlı"],["sustain","sürdürmek"],["trigger","tetiklemek"],
    ["vulnerable","savunmasız, hassas"]
  ];
  var phrasal = [
    ["give up","vazgeçmek"],["look up","(sözlükte) aramak"],["carry out","gerçekleştirmek"],["come up with","(fikir) bulmak"],
    ["figure out","çözmek, anlamak"],["put off","ertelemek"],["turn down","reddetmek"],["run out of","tükenmek"],
    ["take over","devralmak"],["set up","kurmak"],["bring up","gündeme getirmek; büyütmek"],["call off","iptal etmek"],
    ["catch up with","yetişmek"],["cut down on","azaltmak"],["deal with","ele almak, başa çıkmak"],["end up","sonunda ... olmak"],
    ["find out","öğrenmek, keşfetmek"],["get along with","iyi geçinmek"],["go on","devam etmek"],["hold on","beklemek"],
    ["keep up with","ayak uydurmak"],["look forward to","sabırsızlıkla beklemek"],["make up for","telafi etmek"],["point out","belirtmek"],
    ["put up with","katlanmak"],["rely on","güvenmek, bağlı olmak"],["take after","(aileye) benzemek"],["turn out","sonuçlanmak"],
    ["work out","çözmek; spor yapmak"],["break down","bozulmak; yıkılmak"],["It's up to you","sana kalmış"],["by the way","bu arada"],
    ["as far as I know","bildiğim kadarıyla"],["on the other hand","diğer yandan"],["in the long run","uzun vadede"],["sooner or later","er ya da geç"]
  ];
  function pack(id, name, desc, list) { return { id: id, name: name, desc: desc, words: list.map(function (w) { return { en: w[0], tr: w[1] }; }) }; }
  D.PACKS = [
    { id: "starter", name: "Başlangıç", desc: "Sık geçen sınav kelimeleri", words: D.VOCAB.slice() },
    pack("academic", "YDS Akademik", "Akademik metinlerde sık geçen fiiller ve sıfatlar", academic),
    pack("phrasal", "Fiil Kalıpları", "Phrasal verb ve günlük kalıplar", phrasal)
  ];
  var seen = {}; D.VOCAB = [];
  D.PACKS.forEach(function (pk) { pk.words.forEach(function (w) { if (!seen[w.en]) { seen[w.en] = 1; D.VOCAB.push(w); } }); });
})(window.SarmalixContent);
