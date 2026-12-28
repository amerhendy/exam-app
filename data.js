/* data.js — المحتوى المضمّن في التطبيق وقت البناء.
 * لا يوجد أي طلب شبكة: هذه البيانات تُحمّل مع الملف وتُزرع في قاعدة البيانات أول تشغيل.
 * البنية: window.EXAM_DATA = { subjects: [{ id, name, sourceFile, pdfUrl, note,
 *   questions: [{ text, type: mcq|tf|short|comp, options[], correctIndex,
 *                 correctText, acceptedAnswers[], explanation,
 *                 difficulty: easy|medium|hard, skill: recall|understand|apply|infer, sourcePage }] }] }
 * بيانات هذا الملف تجريبية إلى أن تُستبدل ببنك المادة الحقيقي.
 */
window.EXAM_DATA = {
  version: 1,
  subjects: [
    {
      id: 'sub-net-101',
      name: 'مقدمة في الشبكات',
      sourceFile: 'شبكات-محاضرة-1.pdf',
      pdfUrl: '',
      note: 'مادة تجريبية للتجربة: أساسيات الشبكات والبروتوكولات. تُستبدل ببنك المادة الفعلي.',
      questions: [
        { text: 'ما البروتوكول المسؤول عن ترجمة أسماء النطاقات إلى عناوين IP؟', type: 'mcq', options: ['HTTP', 'DNS', 'FTP', 'SMTP'], correctIndex: 1, correctText: 'DNS', explanation: 'DNS هو نظام أسماء النطاقات، ومهمته تحويل الاسم المقروء إلى عنوان IP.', difficulty: 'easy', skill: 'recall', sourcePage: '4' },
        { text: 'أي طبقة في نموذج TCP/IP تتعامل مع التوجيه بين الشبكات؟', type: 'mcq', options: ['طبقة التطبيقات', 'طبقة النقل', 'طبقة الإنترنت', 'طبقة الوصول للشبكة'], correctIndex: 2, correctText: 'طبقة الإنترنت', explanation: 'طبقة الإنترنت (IP) هي المسؤولة عن العنونة والتوجيه بين الشبكات.', difficulty: 'medium', skill: 'understand', sourcePage: '7' },
        { text: 'أي أداة تُستخدم لمعرفة المسار الذي تسلكه الحزم حتى وجهتها؟', type: 'mcq', options: ['ping', 'traceroute', 'ipconfig', 'nslookup'], correctIndex: 1, correctText: 'traceroute', explanation: 'traceroute يعرض كل قفزة (hop) تمر بها الحزمة حتى الوجهة.', difficulty: 'medium', skill: 'apply', sourcePage: '12' },
        { text: 'بروتوكول UDP يضمن وصول الحزم بترتيبها الصحيح.', type: 'tf', correctText: 'خطأ', explanation: 'UDP لا يضمن الترتيب ولا إعادة الإرسال، وهذه ميزة TCP.', difficulty: 'easy', skill: 'recall', sourcePage: '9' },
        { text: 'العنوان 192.168.0.1 يُعد عنوانًا خاصًا (Private).', type: 'tf', correctText: 'صح', explanation: 'النطاق 192.168.0.0/16 مخصص للعناوين الخاصة داخل الشبكات المحلية.', difficulty: 'easy', skill: 'recall', sourcePage: '6' },
        { text: 'يُستخدم بروتوكول DHCP لتوزيع عناوين IP تلقائيًا على الأجهزة.', type: 'tf', correctText: 'صح', explanation: 'DHCP يمنح الأجهزة عناوين IP وإعدادات الشبكة دون ضبط يدوي.', difficulty: 'easy', skill: 'recall', sourcePage: '5' },
        { text: 'اكتب اسم البروتوكول الذي يستخدمه المتصفح لتحميل صفحات الويب بشكل مشفر.', type: 'short', correctText: 'HTTPS', acceptedAnswers: ['HTTPS', 'https', 'بروتوكول HTTPS'], explanation: 'HTTPS هو HTTP داخل قناة TLS مشفرة.', difficulty: 'easy', skill: 'recall', sourcePage: '11' },
        { text: 'ما اسم الجهاز الذي يربط شبكتين مختلفتين ويوجه الحزم بينهما؟', type: 'short', correctText: 'الموجّه', acceptedAnswers: ['الموجه', 'الموجّه', 'الراوتر', 'router'], explanation: 'الموجّه (Router) يعمل في طبقة الشبكة ويوجه الحزم بين الشبكات.', difficulty: 'medium', skill: 'recall', sourcePage: '8' },
        { text: 'اكتب اختصار البروتوكول الذي يمنح الأجهزة عناوين IP تلقائيًا.', type: 'short', correctText: 'DHCP', acceptedAnswers: ['DHCP', 'dhcp'], explanation: 'DHCP = Dynamic Host Configuration Protocol.', difficulty: 'easy', skill: 'recall', sourcePage: '5' },
        { text: 'اقرأ: «عندما يرسل الخادم ملفًا كبيرًا يقسّمه إلى حزم صغيرة، وقد تصل هذه الحزم بترتيب مختلف عبر الشبكة. يتولى بروتوكول TCP إعادة ترتيبها والتأكد من وصولها كاملة.» — أي بروتوكول يعيد ترتيب الحزم؟', type: 'comp', options: ['UDP', 'TCP', 'ICMP', 'ARP'], correctIndex: 1, correctText: 'TCP', explanation: 'النص ينسب إعادة الترتيب والتأكد من الوصول إلى TCP.', difficulty: 'medium', skill: 'understand', sourcePage: '10' },
        { text: 'اقرأ: «يحدد قناع الشبكة (subnet mask) أي جزء من عنوان IP يمثل الشبكة وأي جزء يمثل الجهاز.» — ما وظيفة قناع الشبكة؟', type: 'comp', options: ['تشفير البيانات', 'تحديد حدود الشبكة والجهاز داخل العنوان', 'زيادة سرعة النقل', 'ترجمة الأسماء'], correctIndex: 1, correctText: 'تحديد حدود الشبكة والجهاز داخل العنوان', explanation: 'القناع يفصل بتات الشبكة عن بتات الجهاز في عنوان IP.', difficulty: 'medium', skill: 'understand', sourcePage: '6' },
        { text: 'اقرأ: «يوزّع المبدّل (switch) الإطارات على المنفذ المحدد للجهاز المقصود فقط، بينما يعيد الموزّع (hub) بثّها إلى كل المنافذ.» — ما الفرق بينهما؟', type: 'comp', options: ['المبدّل يبثّ للجميع والموزّع يحدد المنفذ', 'المبدّل يرسل للمنفذ المقصود والموزّع يبثّ للجميع', 'لا فرق بينهما', 'الموزّع أسرع دائمًا'], correctIndex: 1, correctText: 'المبدّل يرسل للمنفذ المقصود والموزّع يبثّ للجميع', explanation: 'المبدّل يتعلم عناوين MAC ويرسل الإطار للمنفذ الصحيح، أما الموزّع فيكرر الإشارة على كل المنافذ.', difficulty: 'medium', skill: 'understand', sourcePage: '9' }
      ]
    }
  ]
};
