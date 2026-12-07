// UI languages for the LOCALKIT shell (top bar, sidebar, homepage, category pages, common buttons).
// Tool names, descriptions and the tools' own screens stay in English for now.
// t(key, {n, q, w}) → string. Choice is kept in localStorage ("lk:lang"); first visit follows the browser language.

export const LANGS = [
  ["en", "English"], ["hi", "हिन्दी"], ["zh", "中文"], ["es", "Español"], ["ar", "العربية"],
  ["fr", "Français"], ["bn", "বাংলা"], ["ja", "日本語"], ["te", "తెలుగు"], ["ta", "தமிழ்"],
];

const D = {
  en: {
    search: "Search {n} tools…", localOnly: "Local only", follow: "Follow", visitors: "visitors", language: "Language",
    allTools: "All tools", favorites: "Favorites", sponsors: "Sponsors", categories: "Categories",
    coffee: "Buy me a coffee", coffeeNote: "LOCALKIT is free and has no ads that track you. A coffee keeps it that way.",
    popTitle: "Your files never leave this device", pop1: "Every tool runs inside this browser tab. Text you paste and files you drop are processed here and are never uploaded: no server, no account, no tracking.", pop2: "The internet is only used to load LOCALKIT's own code and to count visits (nothing about you or your files). After your first visit the code is saved on this device, so the tools keep working offline.",
    badge: "100% in your browser · zero uploads", headline: "Private tools for {w}<br>that never leave your device.", words: ["PDFs", "images", "data", "code", "text", "audio", "files"],
    sub: "{n} tools for PDFs, images, data, code, text and more. Fast, offline-ready, and nothing is ever sent to a server.",
    contact: "Contact", heroSearch: "Try “merge pdf”, “resize image” or “json”", open: "Open",
    statTools: "tools", statCats: "categories", statUploads: "uploads", statSignups: "sign-ups",
    dropTitle: "Not sure which tool? Drop any file or paste something here.", dropSub: "We'll suggest the right tools. Your file is checked on this device and never uploaded.", chooseFile: "Choose file",
    s1: "1. Open a tool", s1d: "Code loads once, then works offline.", s2: "2. Drop a file or paste text", s2d: "It stays in this browser tab.", s3: "3. Get the result", s3d: "Copy or save it. Nothing is sent anywhere.",
    recent: "Recently used", popular: "Popular tools", seeAll: "See all {n} tools", browse: "Browse by category", nTools: "{n} tools",
    sponsoredBy: "Sponsored by", sponsorSlots: "Sponsor slots", wantSlot: "Want one of these slots?", dmX: "DM me on X",
    footTag: "{n} private tools. Nothing you open here is uploaded.", followX: "Follow LOCALKIT on X", followGo: "Follow →",
    catSub: "{n} tools, all running on this device.", allSub: "{n} tools, every one running on this device.",
    favSub: "Tools you starred, kept in this browser only.", favEmpty: "Star a tool with ☆ to keep it here.",
    addFav: "☆ Add to favorites", isFav: "★ Favorite", runsHere: "Runs on this device", related: "Related tools",
    results: "{n} results", oneResult: "1 result", noMatch: "No matches", resultsFor: "for “{q}”. Press Enter to open the first one.",
    cat: { pdf: "PDF", image: "Image", data: "Data", developer: "Developer", design: "Design", media: "Media", security: "Security", social: "Social", text: "Text", business: "Business", file: "File", everyday: "Everyday", money: "Money", math: "Math & Science" },
  },
  hi: {
    search: "{n} टूल खोजें…", localOnly: "सिर्फ़ लोकल", follow: "फ़ॉलो करें", visitors: "विज़िटर", language: "भाषा",
    allTools: "सभी टूल", favorites: "पसंदीदा", sponsors: "प्रायोजक", categories: "श्रेणियाँ",
    coffee: "मुझे एक कॉफ़ी पिलाएँ", coffeeNote: "LOCALKIT मुफ़्त है और इसमें ट्रैक करने वाले विज्ञापन नहीं हैं। एक कॉफ़ी इसे ऐसा ही बनाए रखती है।",
    popTitle: "आपकी फ़ाइलें इस डिवाइस से बाहर नहीं जातीं", pop1: "हर टूल इसी ब्राउज़र टैब में चलता है। आप जो टेक्स्ट पेस्ट करते हैं और जो फ़ाइलें डालते हैं, वे यहीं प्रोसेस होती हैं और कभी अपलोड नहीं होतीं: न सर्वर, न अकाउंट, न ट्रैकिंग।", pop2: "इंटरनेट का उपयोग सिर्फ़ LOCALKIT का कोड लोड करने और विज़िट गिनने के लिए होता है (आपके या आपकी फ़ाइलों के बारे में कुछ नहीं)। पहली विज़िट के बाद कोड इस डिवाइस पर सेव हो जाता है, इसलिए टूल ऑफ़लाइन भी चलते हैं।",
    badge: "100% आपके ब्राउज़र में · कोई अपलोड नहीं", headline: "{w} के लिए प्राइवेट टूल<br>जो आपके डिवाइस से बाहर नहीं जाते।", words: ["PDF", "इमेज", "डेटा", "कोड", "टेक्स्ट", "ऑडियो", "फ़ाइलों"],
    sub: "PDF, इमेज, डेटा, कोड, टेक्स्ट और बहुत कुछ के लिए {n} टूल। तेज़, ऑफ़लाइन भी, और कुछ भी सर्वर पर नहीं भेजा जाता।",
    contact: "संपर्क", heroSearch: "आज़माएँ: “merge pdf”, “resize image” या “json”", open: "खोलें",
    statTools: "टूल", statCats: "श्रेणियाँ", statUploads: "अपलोड", statSignups: "साइन-अप",
    dropTitle: "कौन-सा टूल? कोई भी फ़ाइल यहाँ डालें या कुछ पेस्ट करें।", dropSub: "हम सही टूल सुझाएँगे। आपकी फ़ाइल इसी डिवाइस पर जाँची जाती है, कभी अपलोड नहीं होती।", chooseFile: "फ़ाइल चुनें",
    s1: "1. टूल खोलें", s1d: "कोड एक बार लोड होता है, फिर ऑफ़लाइन चलता है।", s2: "2. फ़ाइल डालें या टेक्स्ट पेस्ट करें", s2d: "यह इसी ब्राउज़र टैब में रहता है।", s3: "3. नतीजा पाएँ", s3d: "कॉपी या सेव करें। कुछ भी कहीं नहीं भेजा जाता।",
    recent: "हाल में इस्तेमाल किए", popular: "लोकप्रिय टूल", seeAll: "सभी {n} टूल देखें", browse: "श्रेणी के अनुसार देखें", nTools: "{n} टूल",
    sponsoredBy: "प्रायोजक", sponsorSlots: "प्रायोजक स्लॉट", wantSlot: "इनमें से कोई स्लॉट चाहिए?", dmX: "X पर DM करें",
    footTag: "{n} प्राइवेट टूल। यहाँ खोली गई कोई चीज़ अपलोड नहीं होती।", followX: "X पर LOCALKIT को फ़ॉलो करें", followGo: "फ़ॉलो करें →",
    catSub: "{n} टूल, सभी इसी डिवाइस पर चलते हैं।", allSub: "{n} टूल, हर एक इसी डिवाइस पर चलता है।",
    favSub: "आपके स्टार किए टूल, सिर्फ़ इसी ब्राउज़र में सेव।", favEmpty: "किसी टूल को ☆ से स्टार करें ताकि वह यहाँ रहे।",
    addFav: "☆ पसंदीदा में जोड़ें", isFav: "★ पसंदीदा", runsHere: "इसी डिवाइस पर चलता है", related: "मिलते-जुलते टूल",
    results: "{n} नतीजे", oneResult: "1 नतीजा", noMatch: "कोई नतीजा नहीं", resultsFor: "“{q}” के लिए। पहला खोलने के लिए Enter दबाएँ।",
    cat: { pdf: "PDF", image: "इमेज", data: "डेटा", developer: "डेवलपर", design: "डिज़ाइन", media: "मीडिया", security: "सुरक्षा", social: "सोशल", text: "टेक्स्ट", business: "बिज़नेस", file: "फ़ाइल", everyday: "रोज़मर्रा", money: "पैसा", math: "गणित और विज्ञान" },
  },
  zh: {
    search: "搜索 {n} 个工具…", localOnly: "仅本地", follow: "关注", visitors: "位访客", language: "语言",
    allTools: "全部工具", favorites: "收藏", sponsors: "赞助商", categories: "分类",
    coffee: "请我喝杯咖啡", coffeeNote: "LOCALKIT 免费且没有追踪广告。一杯咖啡让它保持这样。",
    popTitle: "你的文件不会离开此设备", pop1: "每个工具都在这个浏览器标签页中运行。你粘贴的文本和拖入的文件都在这里处理，绝不会上传：没有服务器、没有账号、没有追踪。", pop2: "联网只用于加载 LOCALKIT 自己的代码和统计访问次数（不涉及你本人或你的文件）。首次访问后代码会保存在本设备上，因此工具可以离线使用。",
    badge: "100% 在浏览器中运行 · 零上传", headline: "处理{w}的私密工具<br>文件绝不离开你的设备。", words: ["PDF", "图片", "数据", "代码", "文本", "音频", "文件"],
    sub: "{n} 个工具，涵盖 PDF、图片、数据、代码、文本等。快速、可离线使用，不会向服务器发送任何内容。",
    contact: "联系", heroSearch: "试试 “merge pdf”、“resize image” 或 “json”", open: "打开",
    statTools: "个工具", statCats: "个分类", statUploads: "次上传", statSignups: "次注册",
    dropTitle: "不知道用哪个工具？在这里拖入任意文件或粘贴内容。", dropSub: "我们会推荐合适的工具。文件只在本设备上检查，绝不上传。", chooseFile: "选择文件",
    s1: "1. 打开工具", s1d: "代码只加载一次，之后可离线使用。", s2: "2. 拖入文件或粘贴文本", s2d: "内容只留在这个浏览器标签页中。", s3: "3. 获取结果", s3d: "复制或保存。不会发送到任何地方。",
    recent: "最近使用", popular: "热门工具", seeAll: "查看全部 {n} 个工具", browse: "按分类浏览", nTools: "{n} 个工具",
    sponsoredBy: "赞助商", sponsorSlots: "赞助位", wantSlot: "想要一个赞助位？", dmX: "在 X 上私信我",
    footTag: "{n} 个私密工具。在这里打开的任何内容都不会上传。", followX: "在 X 上关注 LOCALKIT", followGo: "关注 →",
    catSub: "{n} 个工具，全部在本设备上运行。", allSub: "{n} 个工具，每一个都在本设备上运行。",
    favSub: "你收藏的工具，仅保存在此浏览器中。", favEmpty: "用 ☆ 收藏工具，它就会出现在这里。",
    addFav: "☆ 加入收藏", isFav: "★ 已收藏", runsHere: "在本设备上运行", related: "相关工具",
    results: "{n} 个结果", oneResult: "1 个结果", noMatch: "没有匹配项", resultsFor: "搜索 “{q}”。按 Enter 打开第一个。",
    cat: { pdf: "PDF", image: "图片", data: "数据", developer: "开发", design: "设计", media: "媒体", security: "安全", social: "社交", text: "文本", business: "商务", file: "文件", everyday: "日常", money: "理财", math: "数学与科学" },
  },
  es: {
    search: "Buscar entre {n} herramientas…", localOnly: "Solo local", follow: "Seguir", visitors: "visitantes", language: "Idioma",
    allTools: "Todas las herramientas", favorites: "Favoritos", sponsors: "Patrocinadores", categories: "Categorías",
    coffee: "Invítame a un café", coffeeNote: "LOCALKIT es gratis y no tiene anuncios que te rastreen. Un café ayuda a que siga así.",
    popTitle: "Tus archivos nunca salen de este dispositivo", pop1: "Cada herramienta funciona dentro de esta pestaña. El texto que pegas y los archivos que sueltas se procesan aquí y nunca se suben: sin servidor, sin cuenta, sin rastreo.", pop2: "Internet solo se usa para cargar el código de LOCALKIT y contar visitas (nada sobre ti ni tus archivos). Tras la primera visita el código queda guardado en este dispositivo, así que las herramientas funcionan sin conexión.",
    badge: "100 % en tu navegador · cero subidas", headline: "Herramientas privadas para {w}<br>que nunca salen de tu dispositivo.", words: ["PDF", "imágenes", "datos", "código", "texto", "audio", "archivos"],
    sub: "{n} herramientas para PDF, imágenes, datos, código, texto y más. Rápidas, funcionan sin conexión y nada se envía a un servidor.",
    contact: "Contacto", heroSearch: "Prueba “merge pdf”, “resize image” o “json”", open: "Abrir",
    statTools: "herramientas", statCats: "categorías", statUploads: "subidas", statSignups: "registros",
    dropTitle: "¿No sabes qué herramienta usar? Suelta cualquier archivo o pega algo aquí.", dropSub: "Te sugeriremos las adecuadas. Tu archivo se revisa en este dispositivo y nunca se sube.", chooseFile: "Elegir archivo",
    s1: "1. Abre una herramienta", s1d: "El código se carga una vez y luego funciona sin conexión.", s2: "2. Suelta un archivo o pega texto", s2d: "Se queda en esta pestaña.", s3: "3. Obtén el resultado", s3d: "Cópialo o guárdalo. No se envía nada a ningún sitio.",
    recent: "Usadas recientemente", popular: "Herramientas populares", seeAll: "Ver las {n} herramientas", browse: "Explorar por categoría", nTools: "{n} herramientas",
    sponsoredBy: "Patrocinado por", sponsorSlots: "Espacios de patrocinio", wantSlot: "¿Quieres uno de estos espacios?", dmX: "Escríbeme en X",
    footTag: "{n} herramientas privadas. Nada de lo que abres aquí se sube.", followX: "Sigue a LOCALKIT en X", followGo: "Seguir →",
    catSub: "{n} herramientas, todas funcionan en este dispositivo.", allSub: "{n} herramientas, todas funcionan en este dispositivo.",
    favSub: "Herramientas que marcaste, guardadas solo en este navegador.", favEmpty: "Marca una herramienta con ☆ para tenerla aquí.",
    addFav: "☆ Añadir a favoritos", isFav: "★ Favorito", runsHere: "Funciona en este dispositivo", related: "Herramientas relacionadas",
    results: "{n} resultados", oneResult: "1 resultado", noMatch: "Sin resultados", resultsFor: "para “{q}”. Pulsa Enter para abrir el primero.",
    cat: { pdf: "PDF", image: "Imagen", data: "Datos", developer: "Desarrollo", design: "Diseño", media: "Multimedia", security: "Seguridad", social: "Redes sociales", text: "Texto", business: "Negocios", file: "Archivos", everyday: "Día a día", money: "Dinero", math: "Matemáticas y ciencia" },
  },
  ar: {
    search: "ابحث في {n} أداة…", localOnly: "محلي فقط", follow: "تابِع", visitors: "زائر", language: "اللغة",
    allTools: "كل الأدوات", favorites: "المفضلة", sponsors: "الرعاة", categories: "الفئات",
    coffee: "اشترِ لي قهوة", coffeeNote: "LOCALKIT مجاني وبلا إعلانات تتتبعك. فنجان قهوة يبقيه كذلك.",
    popTitle: "ملفاتك لا تغادر هذا الجهاز أبدًا", pop1: "تعمل كل أداة داخل علامة التبويب هذه. النص الذي تلصقه والملفات التي تُسقطها تُعالَج هنا ولا تُرفع أبدًا: لا خادم، لا حساب، لا تتبع.", pop2: "يُستخدم الإنترنت فقط لتحميل شيفرة LOCALKIT ولعدّ الزيارات (لا شيء عنك أو عن ملفاتك). بعد زيارتك الأولى تُحفظ الشيفرة على هذا الجهاز، فتعمل الأدوات دون اتصال.",
    badge: "100% داخل متصفحك · بلا أي رفع", headline: "أدوات خاصة لـ{w}<br>لا تغادر جهازك أبدًا.", words: ["ملفات PDF", "الصور", "البيانات", "الشيفرة", "النصوص", "الصوت", "الملفات"],
    sub: "{n} أداة لملفات PDF والصور والبيانات والشيفرة والنصوص وغيرها. سريعة وتعمل دون اتصال، ولا يُرسل أي شيء إلى خادم.",
    contact: "تواصل", heroSearch: "جرّب “merge pdf” أو “resize image” أو “json”", open: "فتح",
    statTools: "أداة", statCats: "فئة", statUploads: "رفع", statSignups: "تسجيل",
    dropTitle: "لست متأكدًا من الأداة؟ أسقط أي ملف أو الصق شيئًا هنا.", dropSub: "سنقترح الأدوات المناسبة. يُفحص ملفك على هذا الجهاز ولا يُرفع أبدًا.", chooseFile: "اختر ملفًا",
    s1: "1. افتح أداة", s1d: "تُحمَّل الشيفرة مرة واحدة ثم تعمل دون اتصال.", s2: "2. أسقط ملفًا أو الصق نصًا", s2d: "يبقى داخل علامة التبويب هذه.", s3: "3. احصل على النتيجة", s3d: "انسخها أو احفظها. لا يُرسل شيء إلى أي مكان.",
    recent: "المستخدمة مؤخرًا", popular: "الأدوات الشائعة", seeAll: "عرض كل الأدوات ({n})", browse: "تصفّح حسب الفئة", nTools: "{n} أداة",
    sponsoredBy: "برعاية", sponsorSlots: "مساحات الرعاية", wantSlot: "تريد إحدى هذه المساحات؟", dmX: "راسلني على X",
    footTag: "{n} أداة خاصة. لا يُرفع أي شيء تفتحه هنا.", followX: "تابِع LOCALKIT على X", followGo: "تابِع ←",
    catSub: "{n} أداة، كلها تعمل على هذا الجهاز.", allSub: "{n} أداة، كل واحدة تعمل على هذا الجهاز.",
    favSub: "الأدوات التي ميّزتها، محفوظة في هذا المتصفح فقط.", favEmpty: "ميّز أداة بـ ☆ لتبقى هنا.",
    addFav: "☆ أضف إلى المفضلة", isFav: "★ في المفضلة", runsHere: "تعمل على هذا الجهاز", related: "أدوات ذات صلة",
    results: "{n} نتيجة", oneResult: "نتيجة واحدة", noMatch: "لا نتائج", resultsFor: "لـ “{q}”. اضغط Enter لفتح الأولى.",
    cat: { pdf: "PDF", image: "الصور", data: "البيانات", developer: "المطورون", design: "التصميم", media: "الوسائط", security: "الأمان", social: "التواصل", text: "النصوص", business: "الأعمال", file: "الملفات", everyday: "يومية", money: "المال", math: "الرياضيات والعلوم" },
  },
  fr: {
    search: "Rechercher parmi {n} outils…", localOnly: "Local uniquement", follow: "Suivre", visitors: "visiteurs", language: "Langue",
    allTools: "Tous les outils", favorites: "Favoris", sponsors: "Sponsors", categories: "Catégories",
    coffee: "Offrez-moi un café", coffeeNote: "LOCALKIT est gratuit et sans publicité qui vous piste. Un café l'aide à le rester.",
    popTitle: "Vos fichiers ne quittent jamais cet appareil", pop1: "Chaque outil fonctionne dans cet onglet. Le texte collé et les fichiers déposés sont traités ici et jamais envoyés : pas de serveur, pas de compte, pas de pistage.", pop2: "Internet sert seulement à charger le code de LOCALKIT et à compter les visites (rien sur vous ni vos fichiers). Après la première visite, le code est enregistré sur cet appareil : les outils marchent hors ligne.",
    badge: "100 % dans votre navigateur · aucun envoi", headline: "Des outils privés pour {w}<br>qui ne quittent jamais votre appareil.", words: ["vos PDF", "vos images", "vos données", "votre code", "vos textes", "l'audio", "vos fichiers"],
    sub: "{n} outils pour PDF, images, données, code, texte et plus. Rapides, utilisables hors ligne, et rien n'est envoyé à un serveur.",
    contact: "Contact", heroSearch: "Essayez « merge pdf », « resize image » ou « json »", open: "Ouvrir",
    statTools: "outils", statCats: "catégories", statUploads: "envois", statSignups: "inscriptions",
    dropTitle: "Quel outil choisir ? Déposez un fichier ou collez quelque chose ici.", dropSub: "Nous vous proposerons les bons outils. Le fichier est analysé sur cet appareil et jamais envoyé.", chooseFile: "Choisir un fichier",
    s1: "1. Ouvrez un outil", s1d: "Le code se charge une fois, puis fonctionne hors ligne.", s2: "2. Déposez un fichier ou collez du texte", s2d: "Il reste dans cet onglet.", s3: "3. Récupérez le résultat", s3d: "Copiez-le ou enregistrez-le. Rien n'est envoyé.",
    recent: "Utilisés récemment", popular: "Outils populaires", seeAll: "Voir les {n} outils", browse: "Parcourir par catégorie", nTools: "{n} outils",
    sponsoredBy: "Sponsorisé par", sponsorSlots: "Emplacements sponsor", wantSlot: "Envie d'un de ces emplacements ?", dmX: "Écrivez-moi sur X",
    footTag: "{n} outils privés. Rien de ce que vous ouvrez ici n'est envoyé.", followX: "Suivre LOCALKIT sur X", followGo: "Suivre →",
    catSub: "{n} outils, tous exécutés sur cet appareil.", allSub: "{n} outils, chacun exécuté sur cet appareil.",
    favSub: "Les outils marqués d'une étoile, gardés dans ce navigateur uniquement.", favEmpty: "Marquez un outil avec ☆ pour le retrouver ici.",
    addFav: "☆ Ajouter aux favoris", isFav: "★ Favori", runsHere: "Fonctionne sur cet appareil", related: "Outils similaires",
    results: "{n} résultats", oneResult: "1 résultat", noMatch: "Aucun résultat", resultsFor: "pour « {q} ». Appuyez sur Entrée pour ouvrir le premier.",
    cat: { pdf: "PDF", image: "Image", data: "Données", developer: "Développeur", design: "Design", media: "Médias", security: "Sécurité", social: "Réseaux sociaux", text: "Texte", business: "Business", file: "Fichiers", everyday: "Quotidien", money: "Argent", math: "Maths et sciences" },
  },
  bn: {
    search: "{n}টি টুল খুঁজুন…", localOnly: "শুধু লোকাল", follow: "ফলো করুন", visitors: "ভিজিটর", language: "ভাষা",
    allTools: "সব টুল", favorites: "প্রিয়", sponsors: "স্পনসর", categories: "বিভাগ",
    coffee: "আমাকে একটা কফি খাওয়ান", coffeeNote: "LOCALKIT বিনামূল্যে, আর এতে ট্র্যাক করা বিজ্ঞাপন নেই। একটা কফি এটাকে এমনই রাখে।",
    popTitle: "আপনার ফাইল এই ডিভাইস ছেড়ে যায় না", pop1: "প্রতিটি টুল এই ব্রাউজার ট্যাবেই চলে। আপনি যে টেক্সট পেস্ট করেন আর যে ফাইল দেন, সব এখানেই প্রসেস হয়, কখনও আপলোড হয় না: সার্ভার নেই, অ্যাকাউন্ট নেই, ট্র্যাকিং নেই।", pop2: "ইন্টারনেট শুধু LOCALKIT-এর কোড লোড করতে আর ভিজিট গুনতে ব্যবহার হয় (আপনার বা আপনার ফাইলের কোনো তথ্য নয়)। প্রথম ভিজিটের পর কোড এই ডিভাইসে সেভ থাকে, তাই টুল অফলাইনেও চলে।",
    badge: "১০০% আপনার ব্রাউজারে · কোনো আপলোড নেই", headline: "{w}-এর জন্য প্রাইভেট টুল<br>যা আপনার ডিভাইস ছেড়ে যায় না।", words: ["PDF", "ছবি", "ডেটা", "কোড", "টেক্সট", "অডিও", "ফাইল"],
    sub: "PDF, ছবি, ডেটা, কোড, টেক্সট আর আরও অনেক কিছুর জন্য {n}টি টুল। দ্রুত, অফলাইনেও চলে, আর কিছুই সার্ভারে পাঠানো হয় না।",
    contact: "যোগাযোগ", heroSearch: "চেষ্টা করুন “merge pdf”, “resize image” বা “json”", open: "খুলুন",
    statTools: "টুল", statCats: "বিভাগ", statUploads: "আপলোড", statSignups: "সাইন-আপ",
    dropTitle: "কোন টুল লাগবে জানেন না? যেকোনো ফাইল এখানে দিন বা কিছু পেস্ট করুন।", dropSub: "আমরা সঠিক টুল সাজেস্ট করব। আপনার ফাইল এই ডিভাইসেই দেখা হয়, কখনও আপলোড হয় না।", chooseFile: "ফাইল বাছুন",
    s1: "১. একটি টুল খুলুন", s1d: "কোড একবার লোড হয়, তারপর অফলাইনে চলে।", s2: "২. ফাইল দিন বা টেক্সট পেস্ট করুন", s2d: "এটি এই ব্রাউজার ট্যাবেই থাকে।", s3: "৩. ফলাফল নিন", s3d: "কপি বা সেভ করুন। কিছুই কোথাও পাঠানো হয় না।",
    recent: "সম্প্রতি ব্যবহৃত", popular: "জনপ্রিয় টুল", seeAll: "সব {n}টি টুল দেখুন", browse: "বিভাগ অনুযায়ী দেখুন", nTools: "{n}টি টুল",
    sponsoredBy: "স্পনসর করেছে", sponsorSlots: "স্পনসর স্লট", wantSlot: "এর একটি স্লট চান?", dmX: "X-এ আমাকে DM করুন",
    footTag: "{n}টি প্রাইভেট টুল। এখানে খোলা কিছুই আপলোড হয় না।", followX: "X-এ LOCALKIT ফলো করুন", followGo: "ফলো করুন →",
    catSub: "{n}টি টুল, সবই এই ডিভাইসে চলে।", allSub: "{n}টি টুল, প্রতিটিই এই ডিভাইসে চলে।",
    favSub: "আপনার স্টার দেওয়া টুল, শুধু এই ব্রাউজারে রাখা।", favEmpty: "কোনো টুলে ☆ দিন, সেটি এখানে থাকবে।",
    addFav: "☆ প্রিয়তে যোগ করুন", isFav: "★ প্রিয়", runsHere: "এই ডিভাইসে চলে", related: "সম্পর্কিত টুল",
    results: "{n}টি ফলাফল", oneResult: "১টি ফলাফল", noMatch: "কিছু পাওয়া যায়নি", resultsFor: "“{q}”-এর জন্য। প্রথমটি খুলতে Enter চাপুন।",
    cat: { pdf: "PDF", image: "ছবি", data: "ডেটা", developer: "ডেভেলপার", design: "ডিজাইন", media: "মিডিয়া", security: "নিরাপত্তা", social: "সোশ্যাল", text: "টেক্সট", business: "ব্যবসা", file: "ফাইল", everyday: "দৈনন্দিন", money: "টাকা", math: "গণিত ও বিজ্ঞান" },
  },
  ja: {
    search: "{n} 個のツールを検索…", localOnly: "ローカルのみ", follow: "フォロー", visitors: "人の訪問者", language: "言語",
    allTools: "すべてのツール", favorites: "お気に入り", sponsors: "スポンサー", categories: "カテゴリ",
    coffee: "コーヒーをおごる", coffeeNote: "LOCALKIT は無料で、追跡する広告もありません。コーヒー一杯がそれを支えます。",
    popTitle: "ファイルがこのデバイスの外に出ることはありません", pop1: "すべてのツールはこのブラウザのタブ内で動きます。貼り付けたテキストやドロップしたファイルはここで処理され、アップロードされることはありません。サーバーもアカウントも追跡もなしです。", pop2: "インターネットは LOCALKIT のコードの読み込みと訪問数のカウントにだけ使います（あなたやファイルの情報は送りません）。初回訪問後はコードがこのデバイスに保存されるので、オフラインでも使えます。",
    badge: "100% ブラウザ内で処理 · アップロードなし", headline: "{w}のためのプライベートなツール。<br>データは端末から出ません。", words: ["PDF", "画像", "データ", "コード", "テキスト", "音声", "ファイル"],
    sub: "PDF、画像、データ、コード、テキストなどに使える {n} 個のツール。高速でオフラインでも使え、サーバーには何も送りません。",
    contact: "お問い合わせ", heroSearch: "「merge pdf」「resize image」「json」などで検索", open: "開く",
    statTools: "ツール", statCats: "カテゴリ", statUploads: "アップロード", statSignups: "登録",
    dropTitle: "どのツールか迷ったら？ファイルをドロップするか、ここに貼り付けてください。", dropSub: "最適なツールを提案します。ファイルはこのデバイス上で確認され、アップロードされません。", chooseFile: "ファイルを選択",
    s1: "1. ツールを開く", s1d: "コードは一度読み込めば、あとはオフラインで動きます。", s2: "2. ファイルをドロップ、またはテキストを貼り付け", s2d: "このタブの中だけに留まります。", s3: "3. 結果を受け取る", s3d: "コピーまたは保存。どこにも送信されません。",
    recent: "最近使ったツール", popular: "人気のツール", seeAll: "全 {n} ツールを見る", browse: "カテゴリから探す", nTools: "{n} ツール",
    sponsoredBy: "スポンサー", sponsorSlots: "スポンサー枠", wantSlot: "この枠に興味がありますか？", dmX: "X で DM してください",
    footTag: "{n} 個のプライベートなツール。ここで開いたものは何もアップロードされません。", followX: "X で LOCALKIT をフォロー", followGo: "フォロー →",
    catSub: "{n} ツール、すべてこのデバイス上で動作します。", allSub: "{n} ツール、どれもこのデバイス上で動作します。",
    favSub: "星を付けたツール。このブラウザにだけ保存されます。", favEmpty: "☆ を付けるとここに表示されます。",
    addFav: "☆ お気に入りに追加", isFav: "★ お気に入り", runsHere: "このデバイスで動作", related: "関連ツール",
    results: "{n} 件", oneResult: "1 件", noMatch: "見つかりません", resultsFor: "「{q}」の検索結果。Enter で最初のツールを開きます。",
    cat: { pdf: "PDF", image: "画像", data: "データ", developer: "開発者", design: "デザイン", media: "メディア", security: "セキュリティ", social: "SNS", text: "テキスト", business: "ビジネス", file: "ファイル", everyday: "日常", money: "お金", math: "数学・科学" },
  },
  te: {
    search: "{n} టూల్స్‌లో వెతకండి…", localOnly: "లోకల్ మాత్రమే", follow: "ఫాలో చేయండి", visitors: "సందర్శకులు", language: "భాష",
    allTools: "అన్ని టూల్స్", favorites: "ఇష్టమైనవి", sponsors: "స్పాన్సర్లు", categories: "విభాగాలు",
    coffee: "నాకు ఒక కాఫీ ఇప్పించండి", coffeeNote: "LOCALKIT ఉచితం, ట్రాక్ చేసే ప్రకటనలు లేవు. ఒక కాఫీ దీన్ని అలాగే ఉంచుతుంది.",
    popTitle: "మీ ఫైళ్లు ఈ డివైస్ దాటి వెళ్లవు", pop1: "ప్రతి టూల్ ఈ బ్రౌజర్ ట్యాబ్‌లోనే నడుస్తుంది. మీరు పేస్ట్ చేసే టెక్స్ట్, వేసే ఫైళ్లు ఇక్కడే ప్రాసెస్ అవుతాయి, ఎప్పుడూ అప్‌లోడ్ కావు: సర్వర్ లేదు, అకౌంట్ లేదు, ట్రాకింగ్ లేదు.", pop2: "ఇంటర్నెట్ కేవలం LOCALKIT కోడ్ లోడ్ చేయడానికి, సందర్శనలు లెక్కించడానికి మాత్రమే (మీ గురించి లేదా మీ ఫైళ్ల గురించి ఏమీ కాదు). మొదటి సందర్శన తర్వాత కోడ్ ఈ డివైస్‌లో సేవ్ అవుతుంది, కాబట్టి టూల్స్ ఆఫ్‌లైన్‌లోనూ పనిచేస్తాయి.",
    badge: "100% మీ బ్రౌజర్‌లోనే · అప్‌లోడ్‌లు లేవు", headline: "{w} కోసం ప్రైవేట్ టూల్స్<br>మీ డివైస్ దాటి వెళ్లవు.", words: ["PDFల", "చిత్రాల", "డేటా", "కోడ్", "టెక్స్ట్", "ఆడియో", "ఫైళ్ల"],
    sub: "PDFలు, చిత్రాలు, డేటా, కోడ్, టెక్స్ట్ ఇంకా మరెన్నో కోసం {n} టూల్స్. వేగంగా, ఆఫ్‌లైన్‌లోనూ పనిచేస్తాయి, సర్వర్‌కు ఏమీ పంపవు.",
    contact: "సంప్రదించండి", heroSearch: "“merge pdf”, “resize image” లేదా “json” ప్రయత్నించండి", open: "తెరవండి",
    statTools: "టూల్స్", statCats: "విభాగాలు", statUploads: "అప్‌లోడ్‌లు", statSignups: "సైన్-అప్‌లు",
    dropTitle: "ఏ టూల్ కావాలో తెలియదా? ఏదైనా ఫైల్ ఇక్కడ వేయండి లేదా పేస్ట్ చేయండి.", dropSub: "సరైన టూల్స్ సూచిస్తాం. మీ ఫైల్ ఈ డివైస్‌లోనే చెక్ అవుతుంది, అప్‌లోడ్ కాదు.", chooseFile: "ఫైల్ ఎంచుకోండి",
    s1: "1. ఒక టూల్ తెరవండి", s1d: "కోడ్ ఒకసారి లోడ్ అవుతుంది, తర్వాత ఆఫ్‌లైన్‌లో పనిచేస్తుంది.", s2: "2. ఫైల్ వేయండి లేదా టెక్స్ట్ పేస్ట్ చేయండి", s2d: "ఇది ఈ బ్రౌజర్ ట్యాబ్‌లోనే ఉంటుంది.", s3: "3. ఫలితం పొందండి", s3d: "కాపీ లేదా సేవ్ చేయండి. ఏమీ ఎక్కడికీ పంపబడదు.",
    recent: "ఇటీవల వాడినవి", popular: "ప్రసిద్ధ టూల్స్", seeAll: "మొత్తం {n} టూల్స్ చూడండి", browse: "విభాగం వారీగా చూడండి", nTools: "{n} టూల్స్",
    sponsoredBy: "స్పాన్సర్లు", sponsorSlots: "స్పాన్సర్ స్లాట్లు", wantSlot: "వీటిలో ఒక స్లాట్ కావాలా?", dmX: "Xలో నాకు DM చేయండి",
    footTag: "{n} ప్రైవేట్ టూల్స్. ఇక్కడ తెరిచినది ఏదీ అప్‌లోడ్ కాదు.", followX: "Xలో LOCALKITని ఫాలో చేయండి", followGo: "ఫాలో →",
    catSub: "{n} టూల్స్, అన్నీ ఈ డివైస్‌లోనే నడుస్తాయి.", allSub: "{n} టూల్స్, ప్రతి ఒక్కటీ ఈ డివైస్‌లోనే నడుస్తుంది.",
    favSub: "మీరు స్టార్ చేసిన టూల్స్, ఈ బ్రౌజర్‌లో మాత్రమే.", favEmpty: "ఏదైనా టూల్‌కి ☆ ఇవ్వండి, అది ఇక్కడ ఉంటుంది.",
    addFav: "☆ ఇష్టమైనవాటికి జోడించండి", isFav: "★ ఇష్టమైనది", runsHere: "ఈ డివైస్‌లో నడుస్తుంది", related: "సంబంధిత టూల్స్",
    results: "{n} ఫలితాలు", oneResult: "1 ఫలితం", noMatch: "ఏమీ దొరకలేదు", resultsFor: "“{q}” కోసం. మొదటిది తెరవడానికి Enter నొక్కండి.",
    cat: { pdf: "PDF", image: "చిత్రాలు", data: "డేటా", developer: "డెవలపర్", design: "డిజైన్", media: "మీడియా", security: "భద్రత", social: "సోషల్", text: "టెక్స్ట్", business: "వ్యాపారం", file: "ఫైల్", everyday: "రోజువారీ", money: "డబ్బు", math: "గణితం & సైన్స్" },
  },
  ta: {
    search: "{n} கருவிகளில் தேடுங்கள்…", localOnly: "உள்ளூர் மட்டும்", follow: "பின்தொடர்", visitors: "பார்வையாளர்கள்", language: "மொழி",
    allTools: "அனைத்து கருவிகள்", favorites: "பிடித்தவை", sponsors: "ஸ்பான்சர்கள்", categories: "வகைகள்",
    coffee: "எனக்கு ஒரு காபி வாங்குங்கள்", coffeeNote: "LOCALKIT இலவசம், உங்களைக் கண்காணிக்கும் விளம்பரங்கள் இல்லை. ஒரு காபி அதை அப்படியே வைத்திருக்கும்.",
    popTitle: "உங்கள் கோப்புகள் இந்தச் சாதனத்தை விட்டு வெளியேறாது", pop1: "ஒவ்வொரு கருவியும் இந்த உலாவித் தாவலிலேயே இயங்குகிறது. நீங்கள் ஒட்டும் உரையும் இடும் கோப்புகளும் இங்கேயே செயலாக்கப்படுகின்றன, ஒருபோதும் பதிவேற்றப்படாது: சர்வர் இல்லை, கணக்கு இல்லை, கண்காணிப்பு இல்லை.", pop2: "இணையம் LOCALKIT குறியீட்டை ஏற்றவும் வருகைகளை எண்ணவும் மட்டுமே பயன்படுகிறது (உங்களைப் பற்றியோ உங்கள் கோப்புகளைப் பற்றியோ எதுவும் இல்லை). முதல் வருகைக்குப் பின் குறியீடு இந்தச் சாதனத்தில் சேமிக்கப்படும், எனவே கருவிகள் இணையமின்றியும் இயங்கும்.",
    badge: "100% உங்கள் உலாவியில் · பதிவேற்றம் இல்லை", headline: "{w}க்கான தனிப்பட்ட கருவிகள்<br>உங்கள் சாதனத்தை விட்டு வெளியேறாது.", words: ["PDF", "படங்கள்", "தரவு", "குறியீடு", "உரை", "ஆடியோ", "கோப்புகள்"],
    sub: "PDF, படங்கள், தரவு, குறியீடு, உரை மற்றும் பலவற்றுக்கான {n} கருவிகள். வேகமானவை, இணையமின்றியும் இயங்கும், எதுவும் சர்வருக்கு அனுப்பப்படாது.",
    contact: "தொடர்பு", heroSearch: "“merge pdf”, “resize image” அல்லது “json” என முயலுங்கள்", open: "திற",
    statTools: "கருவிகள்", statCats: "வகைகள்", statUploads: "பதிவேற்றங்கள்", statSignups: "பதிவுகள்",
    dropTitle: "எந்தக் கருவி என்று தெரியவில்லையா? எந்தக் கோப்பையும் இங்கே இடுங்கள் அல்லது ஒட்டுங்கள்.", dropSub: "சரியான கருவிகளைப் பரிந்துரைப்போம். உங்கள் கோப்பு இந்தச் சாதனத்திலேயே சரிபார்க்கப்படும், பதிவேற்றப்படாது.", chooseFile: "கோப்பைத் தேர்வுசெய்",
    s1: "1. ஒரு கருவியைத் திறக்கவும்", s1d: "குறியீடு ஒருமுறை ஏறும், பின் இணையமின்றி இயங்கும்.", s2: "2. கோப்பை இடுங்கள் அல்லது உரையை ஒட்டுங்கள்", s2d: "அது இந்த உலாவித் தாவலிலேயே இருக்கும்.", s3: "3. முடிவைப் பெறுங்கள்", s3d: "நகலெடுக்கவும் அல்லது சேமிக்கவும். எதுவும் எங்கும் அனுப்பப்படாது.",
    recent: "சமீபத்தில் பயன்படுத்தியவை", popular: "பிரபலமான கருவிகள்", seeAll: "அனைத்து {n} கருவிகளையும் பார்", browse: "வகை வாரியாகப் பார்", nTools: "{n} கருவிகள்",
    sponsoredBy: "ஸ்பான்சர்கள்", sponsorSlots: "ஸ்பான்சர் இடங்கள்", wantSlot: "இதில் ஒரு இடம் வேண்டுமா?", dmX: "X-ல் எனக்கு DM செய்யுங்கள்",
    footTag: "{n} தனிப்பட்ட கருவிகள். இங்கே திறப்பது எதுவும் பதிவேற்றப்படாது.", followX: "X-ல் LOCALKIT-ஐப் பின்தொடருங்கள்", followGo: "பின்தொடர் →",
    catSub: "{n} கருவிகள், அனைத்தும் இந்தச் சாதனத்தில் இயங்கும்.", allSub: "{n} கருவிகள், ஒவ்வொன்றும் இந்தச் சாதனத்தில் இயங்கும்.",
    favSub: "நீங்கள் நட்சத்திரமிட்ட கருவிகள், இந்த உலாவியில் மட்டும்.", favEmpty: "ஒரு கருவிக்கு ☆ இடுங்கள், அது இங்கே இருக்கும்.",
    addFav: "☆ பிடித்தவையில் சேர்", isFav: "★ பிடித்தது", runsHere: "இந்தச் சாதனத்தில் இயங்கும்", related: "தொடர்புடைய கருவிகள்",
    results: "{n} முடிவுகள்", oneResult: "1 முடிவு", noMatch: "எதுவும் கிடைக்கவில்லை", resultsFor: "“{q}”க்கு. முதலாவதைத் திறக்க Enter அழுத்தவும்.",
    cat: { pdf: "PDF", image: "படம்", data: "தரவு", developer: "டெவலப்பர்", design: "வடிவமைப்பு", media: "மீடியா", security: "பாதுகாப்பு", social: "சமூக ஊடகம்", text: "உரை", business: "வணிகம்", file: "கோப்பு", everyday: "அன்றாடம்", money: "பணம்", math: "கணிதம் & அறிவியல்" },
  },
};

const pick = () => {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem("lk:lang")); } catch {}
  if (saved && D[saved]) return saved;
  for (const l of navigator.languages || [navigator.language || "en"]) { const k = String(l).slice(0, 2).toLowerCase(); if (D[k]) return k; }
  return "en";
};
export const LANG = pick();
export const RTL = LANG === "ar";
const FONTS = { hi: "Noto Sans Devanagari", bn: "Noto Sans Bengali", te: "Noto Sans Telugu", ta: "Noto Sans Tamil", ar: "Noto Sans Arabic", ja: "Noto Sans JP", zh: "Noto Sans SC" };
const dict = D[LANG];
export const DICT = dict;

export function t(key, vars = {}) {
  let s = dict[key] ?? D.en[key] ?? key;
  if (typeof s !== "string") return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k === "n" && typeof vars.n === "number" ? vars.n.toLocaleString(LANG === "ar" ? "ar-u-nu-latn" : LANG) : vars[k] ?? `{${k}}`));
}
export const catName = (id, fallback) => dict.cat?.[id] || fallback;

export function setLang(code) {
  try { localStorage.setItem("lk:lang", JSON.stringify(code)); } catch {}
  location.reload();
}

/** Apply lang/dir and translate static [data-i18n] / [data-i18n-ph] elements in index.html. */
export function applyStatic(n) {
  document.documentElement.lang = LANG;
  document.documentElement.dir = RTL ? "rtl" : "ltr";
  const font = FONTS[LANG];
  if (font) { // load a matching Noto font so the script renders well everywhere
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${font.replace(/ /g, "+")}:wght@400;500;600;700&display=swap`;
    document.head.appendChild(l);
    const r = document.documentElement.style;
    r.setProperty("--f-display", `"Fraunces", "${font}", Georgia, serif`);
    r.setProperty("--f-head", `"IBM Plex Sans", "${font}", system-ui, sans-serif`);
    r.setProperty("--f-body", `"IBM Plex Sans", "${font}", system-ui, sans-serif`);
    r.setProperty("--f-mono", `"IBM Plex Mono", "${font}", ui-monospace, monospace`);
  }
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n, { n });
  for (const el of document.querySelectorAll("[data-i18n-ph]")) el.placeholder = t(el.dataset.i18nPh, { n });
  const sel = document.getElementById("lang");
  if (sel) {
    sel.innerHTML = LANGS.map(([c, name]) => `<option value="${c}" ${c === LANG ? "selected" : ""}>${name}</option>`).join("");
    sel.onchange = () => setLang(sel.value);
  }
}
