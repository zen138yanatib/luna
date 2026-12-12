/* =====================================================================
   astroData.js — ตารางความหมายโหราศาสตร์ (คัดเขียนเอง 4 ภาษา) ใช้ประกอบคำทำนายในหมวด "ดวงดาว"
   ---------------------------------------------------------------------
   ข้อมูลรายชิ้นรูป { th, en, zh, ja } → อ่านด้วย tr(item, lang) (lib/i18n.js)
   แม่แบบประโยคที่ต้องเติมคำ (เช่น "ดาว X อยู่ราศีของคุณ…") อยู่ใน lib/astroText.js
   ลำดับราศี: 0 เมษ … 11 มีน (ตรงกับ lib/astro/chart.js → SIGN_IDS)
   ===================================================================== */

const note = (th, en, zh, ja) => ({ th, en, zh, ja });

// สัญลักษณ์ (ต่อท้ายด้วย U+FE0E = แสดงเป็นตัวอักษร ไม่ใช่อีโมจิบน iPhone)
export const SIGN_GLYPHS = ["♈︎", "♉︎", "♊︎", "♋︎", "♌︎", "♍︎", "♎︎", "♏︎", "♐︎", "♑︎", "♒︎", "♓︎"];
export const PLANET_GLYPHS = {
  sun: "☉︎",
  moon: "☽︎",
  mercury: "☿︎",
  venus: "♀︎",
  mars: "♂︎",
  jupiter: "♃︎",
  saturn: "♄︎",
  uranus: "♅︎",
  neptune: "♆︎",
  pluto: "♇︎",
  node: "☊︎",
  asc: "AC",
  mc: "MC",
};
export const ASPECT_GLYPHS = { conjunction: "☌︎", sextile: "⚹︎", square: "□︎", trine: "△︎", opposition: "☍︎" };

export const SIGNS = [
  {
    name: note("เมษ", "Aries", "白羊座", "牡羊座"),
    dates: note("21 มี.ค. – 19 เม.ย.", "Mar 21 – Apr 19", "3月21日–4月19日", "3月21日〜4月19日"),
    keywords: note("กล้าหาญ · ริเริ่ม · มีพลัง", "Courage · Initiative · Passion", "勇气 · 开创 · 热情", "勇気・行動力・情熱"),
    style: note("กล้าหาญ ตรงไปตรงมา และพร้อมเป็นผู้นำ", "is bold, direct and quick to take the lead", "大胆直率，敢为人先", "大胆でまっすぐ、先頭に立つのが得意です"),
  },
  {
    name: note("พฤษภ", "Taurus", "金牛座", "牡牛座"),
    dates: note("20 เม.ย. – 20 พ.ค.", "Apr 20 – May 20", "4月20日–5月20日", "4月20日〜5月20日"),
    keywords: note("มั่นคง · อดทน · รักความงาม", "Stability · Patience · Pleasure", "稳定 · 耐心 · 享受", "安定・忍耐・心地よさ"),
    style: note("มั่นคง หนักแน่น รักความสบาย และสร้างสิ่งที่ยั่งยืน", "is steady, sensual and loyal, building things that last", "沉稳踏实，重视享受，善于打造长久之物", "落ち着いて着実、心地よさを大切にし、長く続くものを築きます"),
  },
  {
    name: note("เมถุน", "Gemini", "双子座", "双子座"),
    dates: note("21 พ.ค. – 20 มิ.ย.", "May 21 – Jun 20", "5月21日–6月20日", "5月21日〜6月20日"),
    keywords: note("ช่างคิด · สื่อสารเก่ง · ปรับตัวไว", "Curiosity · Wit · Versatility", "好奇 · 机智 · 多变", "好奇心・機知・多才"),
    style: note("ช่างสงสัย คล่องแคล่ว และกระหายเรื่องใหม่ ๆ", "is curious, witty and restless, hungry for new ideas", "好奇机敏，渴望新知", "好奇心旺盛で機転が利き、新しい情報を求め続けます"),
  },
  {
    name: note("กรกฎ", "Cancer", "巨蟹座", "蟹座"),
    dates: note("21 มิ.ย. – 22 ก.ค.", "Jun 21 – Jul 22", "6月21日–7月22日", "6月21日〜7月22日"),
    keywords: note("ห่วงใย · อ่อนโยน · รักครอบครัว", "Care · Intuition · Belonging", "关怀 · 直觉 · 归属", "思いやり・直感・家族愛"),
    style: note("อ่อนโยน ห่วงใย และนำทางด้วยความรู้สึกลึกซึ้ง", "is tender, protective and guided by deep feeling", "温柔体贴，善于守护，以深厚情感为指引", "やさしく面倒見がよく、深い感情に導かれます"),
  },
  {
    name: note("สิงห์", "Leo", "狮子座", "獅子座"),
    dates: note("23 ก.ค. – 22 ส.ค.", "Jul 23 – Aug 22", "7月23日–8月22日", "7月23日〜8月22日"),
    keywords: note("มั่นใจ · ใจกว้าง · เปล่งประกาย", "Confidence · Generosity · Radiance", "自信 · 慷慨 · 光彩", "自信・寛大さ・輝き"),
    style: note("อบอุ่น ใจกว้าง และโดดเด่นเปล่งประกาย", "is warm, generous and made to shine", "热情慷慨，天生耀眼", "温かく気前がよく、自然と輝きます"),
  },
  {
    name: note("กันย์", "Virgo", "处女座", "乙女座"),
    dates: note("23 ส.ค. – 22 ก.ย.", "Aug 23 – Sep 22", "8月23日–9月22日", "8月23日〜9月22日"),
    keywords: note("ละเอียด · ช่างวิเคราะห์ · ใส่ใจ", "Precision · Service · Insight", "细致 · 服务 · 洞察", "緻密さ・奉仕・分析力"),
    style: note("ละเอียดรอบคอบ ใช้งานได้จริง และใส่ใจทุกรายละเอียด", "is careful, practical and devoted to getting things right", "细致务实，追求尽善尽美", "丁寧で実用的、細部まで心を配ります"),
  },
  {
    name: note("ตุลย์", "Libra", "天秤座", "天秤座"),
    dates: note("23 ก.ย. – 22 ต.ค.", "Sep 23 – Oct 22", "9月23日–10月22日", "9月23日〜10月22日"),
    keywords: note("สมดุล · มีเสน่ห์ · ยุติธรรม", "Balance · Charm · Fairness", "平衡 · 魅力 · 公正", "調和・魅力・公平さ"),
    style: note("สง่างาม ยุติธรรม และแสวงหาความสมดุลกับผู้อื่น", "is graceful and fair, always seeking harmony and partnership", "优雅公正，追求和谐与伙伴关系", "優雅で公平、人との調和を求めます"),
  },
  {
    name: note("พิจิก", "Scorpio", "天蝎座", "蠍座"),
    dates: note("23 ต.ค. – 21 พ.ย.", "Oct 23 – Nov 21", "10月23日–11月21日", "10月23日〜11月21日"),
    keywords: note("ลึกซึ้ง · มุ่งมั่น · ทรงพลัง", "Depth · Passion · Resilience", "深沉 · 专注 · 韧性", "深さ・情熱・不屈"),
    style: note("เข้มข้น ลึกลับ และไม่กลัวที่จะดำดิ่งสู่ความจริง", "is intense, private and fearless about the depths", "深沉专注，敢于探究真相", "情熱的で秘密主義、真実の奥まで恐れず踏み込みます"),
  },
  {
    name: note("ธนู", "Sagittarius", "射手座", "射手座"),
    dates: note("22 พ.ย. – 21 ธ.ค.", "Nov 22 – Dec 21", "11月22日–12月21日", "11月22日〜12月21日"),
    keywords: note("อิสระ · มองโลกแง่ดี · ผจญภัย", "Freedom · Optimism · Adventure", "自由 · 乐观 · 冒险", "自由・楽観・冒険"),
    style: note("มองโลกแง่ดี รักการผจญภัย และแสวงหาความหมาย", "is optimistic, adventurous and searching for meaning", "乐观爱冒险，不断追寻意义", "楽観的で冒険好き、人生の意味を探し続けます"),
  },
  {
    name: note("มังกร", "Capricorn", "摩羯座", "山羊座"),
    dates: note("22 ธ.ค. – 19 ม.ค.", "Dec 22 – Jan 19", "12月22日–1月19日", "12月22日〜1月19日"),
    keywords: note("ทะเยอทะยาน · มีวินัย · อดทน", "Ambition · Discipline · Patience", "抱负 · 自律 · 坚韧", "野心・規律・忍耐"),
    style: note("มุ่งมั่น อดทน และไต่สู่เป้าหมายอย่างเงียบ ๆ", "is ambitious, patient and quietly determined", "志向远大，耐心而坚定", "野心的で忍耐強く、静かに目標へ登っていきます"),
  },
  {
    name: note("กุมภ์", "Aquarius", "水瓶座", "水瓶座"),
    dates: note("20 ม.ค. – 18 ก.พ.", "Jan 20 – Feb 18", "1月20日–2月18日", "1月20日〜2月18日"),
    keywords: note("แปลกใหม่ · อิสระ · มีอุดมการณ์", "Originality · Freedom · Vision", "创新 · 独立 · 远见", "独創性・自由・ビジョン"),
    style: note("แปลกใหม่ เป็นตัวของตัวเอง และล้ำหน้าเสมอ", "is original, independent and ahead of its time", "独立创新，走在时代前面", "独創的で自立しており、時代の先を行きます"),
  },
  {
    name: note("มีน", "Pisces", "双鱼座", "魚座"),
    dates: note("19 ก.พ. – 20 มี.ค.", "Feb 19 – Mar 20", "2月19日–3月20日", "2月19日〜3月20日"),
    keywords: note("เมตตา · ช่างฝัน · มีศิลปะ", "Compassion · Imagination · Intuition", "慈悲 · 想象 · 直觉", "慈愛・想像力・直感"),
    style: note("ช่างฝัน เมตตา และมีสัญชาตญาณลึกซึ้ง", "is dreamy, compassionate and deeply intuitive", "富于幻想，慈悲而直觉敏锐", "夢見がちで思いやり深く、直感に優れています"),
  },
];

// ดาว: name = ชื่อ · self = สิ่งที่ดาวนี้แทนในดวงเกิด (ใช้กับแม่แบบ placement) · topic = เรื่องที่ดาวจรกระทบ (ดวงรายวัน)
export const PLANET_INFO = {
  sun: {
    name: note("อาทิตย์", "Sun", "太阳", "太陽"),
    self: note("ตัวตนและพลังชีวิต", "core self", "核心自我", "本質と生命力"),
    topic: note("เป้าหมายและพลังชีวิต", "your goals and vitality", "目标与活力", "目標と活力"),
  },
  moon: {
    name: note("จันทร์", "Moon", "月亮", "月"),
    self: note("อารมณ์และจิตใจ", "emotional nature", "情感世界", "感情と心"),
    topic: note("อารมณ์และความรู้สึก", "your mood", "情绪", "気分"),
  },
  mercury: {
    name: note("พุธ", "Mercury", "水星", "水星"),
    self: note("วิธีคิดและการสื่อสาร", "way of thinking and speaking", "思维与表达", "考え方と伝え方"),
    topic: note("การพูดคุย แผนงาน และเอกสาร", "conversations, plans and paperwork", "沟通、计划与文书", "会話・計画・書類"),
  },
  venus: {
    name: note("ศุกร์", "Venus", "金星", "金星"),
    self: note("ความรักและรสนิยม", "way of loving", "爱情与审美", "愛と美意識"),
    topic: note("ความรัก ความสุข และการเงิน", "love, pleasure and money", "爱情、享乐与金钱", "恋愛・楽しみ・お金"),
  },
  mars: {
    name: note("อังคาร", "Mars", "火星", "火星"),
    self: note("แรงขับและความกล้า", "drive", "行动力", "行動力"),
    topic: note("แรงขับ ความทะเยอทะยาน และพลังกาย", "drive, ambition and energy", "干劲、抱负与精力", "意欲・野心・エネルギー"),
  },
  jupiter: {
    name: note("พฤหัสบดี", "Jupiter", "木星", "木星"),
    self: note("โชคและการเติบโต", "path of growth", "幸运与成长", "幸運と成長"),
    topic: note("โชค การเติบโต และโอกาส", "luck, growth and opportunity", "幸运、成长与机会", "幸運・成長・チャンス"),
  },
  saturn: {
    name: note("เสาร์", "Saturn", "土星", "土星"),
    self: note("ความรับผิดชอบและบทเรียนชีวิต", "sense of duty", "责任感与人生课题", "責任感と人生の課題"),
    topic: note("หน้าที่ วินัย และแผนระยะยาว", "duty, discipline and long-term plans", "责任、自律与长远计划", "責任・規律・長期計画"),
  },
  uranus: {
    name: note("มฤตยู", "Uranus", "天王星", "天王星"),
    self: note("ความต้องการอิสระ", "urge for freedom", "对自由的渴望", "自由への願い"),
    topic: note("ความเปลี่ยนแปลงและเรื่องไม่คาดฝัน", "change and surprises", "变化与意外", "変化と驚き"),
  },
  neptune: {
    name: note("เนปจูน", "Neptune", "海王星", "海王星"),
    self: note("ความฝันและแรงบันดาลใจ", "dream life", "梦想与灵感", "夢とインスピレーション"),
    topic: note("ความฝันและสัญชาตญาณ", "dreams and intuition", "梦想与直觉", "夢と直感"),
  },
  pluto: {
    name: note("พลูโต", "Pluto", "冥王星", "冥王星"),
    self: note("พลังแห่งการเปลี่ยนแปลง", "power to transform", "蜕变的力量", "変容の力"),
    topic: note("การเปลี่ยนแปลงครั้งใหญ่", "deep transformation", "深刻的蜕变", "根本的な変容"),
  },
  node: {
    name: note("ราหู (โหนดเหนือ)", "North Node", "北交点", "ドラゴンヘッド"),
    self: note("เส้นทางที่ดวงชะตาชี้นำ", "soul's direction", "命运指引的方向", "運命が示す道"),
    topic: note("เส้นทางชีวิต", "your life path", "人生方向", "人生の方向"),
  },
  asc: {
    name: note("ลัคนา", "Ascendant", "上升点", "アセンダント"),
    self: note("ภาพลักษณ์แรกพบ", "first impression", "给人的第一印象", "第一印象"),
    topic: note("ภาพลักษณ์", "your image", "形象", "イメージ"),
  },
  mc: {
    name: note("กลางฟ้า (MC)", "Midheaven (MC)", "天顶（MC）", "天頂（MC）"),
    self: note("เส้นทางการงานและชื่อเสียง", "public path", "事业与名望之路", "仕事と名声への道"),
    topic: note("การงานและชื่อเสียง", "career and reputation", "事业与名声", "仕事と評判"),
  },
};

// เรือนชะตา 12 เรือน — เรื่องที่แต่ละเรือนดูแล
export const HOUSES = [
  note("ตัวตน ภาพลักษณ์ และการเริ่มต้นใหม่", "self, image and new beginnings", "自我、形象与新开始", "自分自身・イメージ・新しい始まり"),
  note("การเงิน ทรัพย์สิน และคุณค่าในตัวเอง", "money, possessions and self-worth", "金钱、财物与自我价值", "お金・持ち物・自己価値"),
  note("การสื่อสาร พี่น้อง และการเดินทางใกล้ ๆ", "communication, siblings and short trips", "沟通、兄弟姐妹与短途出行", "コミュニケーション・きょうだい・小旅行"),
  note("บ้าน ครอบครัว และรากเหง้า", "home, family and roots", "家庭、家人与根基", "家・家族・ルーツ"),
  note("ความรัก ความคิดสร้างสรรค์ และความสนุก", "romance, creativity and fun", "恋爱、创意与娱乐", "恋愛・創造性・楽しみ"),
  note("งานประจำ สุขภาพ และการบริการ", "daily work, health and service", "日常工作、健康与服务", "日々の仕事・健康・奉仕"),
  note("คู่ครอง หุ้นส่วน และความสัมพันธ์ใกล้ชิด", "partnerships and close relationships", "伴侣、合作与亲密关系", "パートナーシップと親しい関係"),
  note("ทรัพย์ร่วม ความลึกซึ้ง และการเปลี่ยนแปลง", "shared resources, intimacy and transformation", "共同资源、亲密与蜕变", "共有財産・深い絆・変容"),
  note("การเดินทางไกล การศึกษา และความเชื่อ", "travel, study and beliefs", "远行、学习与信念", "旅・学び・信念"),
  note("การงาน สถานะ และเป้าหมาย", "career, status and ambitions", "事业、地位与抱负", "仕事・地位・目標"),
  note("เพื่อนฝูง เครือข่าย และความหวัง", "friends, networks and hopes", "朋友、人脉与愿望", "友人・人脈・願い"),
  note("การพักผ่อน จิตใต้สำนึก และโลกภายใน", "rest, the subconscious and your inner world", "休息、潜意识与心灵世界", "休息・潜在意識・内なる世界"),
];

// มุมสัมพันธ์ในดวงเกิด — ความหมายโดยรวมของมุมแต่ละชนิด
export const ASPECT_INFO = {
  conjunction: {
    name: note("กุม (0°)", "Conjunction (0°)", "合相（0°）", "コンジャンクション（0°）"),
    meaning: note("พลังของดาวสองดวงหลอมรวมกันเป็นหนึ่ง — เด่นชัดและทรงพลัง", "The two energies fuse into one — strong and impossible to ignore.", "两股能量融为一体——强烈而鲜明。", "二つの力が一つに溶け合い、強く際立ちます。"),
  },
  sextile: {
    name: note("โยค (60°)", "Sextile (60°)", "六分相（60°）", "セクスタイル（60°）"),
    meaning: note("โอกาสที่เป็นมิตร — ดาวทั้งสองช่วยเสริมกันเมื่อคุณลงมือ", "A friendly opportunity — the two support each other when you take action.", "友好的机会——只要行动，两者便相互助力。", "友好的なチャンス。行動すれば二つの力が助け合います。"),
  },
  square: {
    name: note("จตุโกณ (90°)", "Square (90°)", "四分相（90°）", "スクエア（90°）"),
    meaning: note("แรงเสียดทานที่ผลักให้เติบโต — ท้าทาย แต่สร้างความแข็งแกร่ง", "Tension that pushes growth — challenging, but it builds strength.", "推动成长的张力——有挑战，却能锻造力量。", "成長を促す緊張。難しくても、強さを育てます。"),
  },
  trine: {
    name: note("ตรีโกณ (120°)", "Trine (120°)", "三分相（120°）", "トライン（120°）"),
    meaning: note("ไหลลื่นกลมกลืน — พรสวรรค์ที่มาอย่างเป็นธรรมชาติ", "Easy, harmonious flow — a natural talent.", "和谐顺畅——与生俱来的天赋。", "なめらかな調和。生まれ持った才能です。"),
  },
  opposition: {
    name: note("เล็ง (180°)", "Opposition (180°)", "对分相（180°）", "オポジション（180°）"),
    meaning: note("สองขั้วที่ต้องหาจุดสมดุล — มักสะท้อนผ่านความสัมพันธ์กับผู้อื่น", "Two poles seeking balance — often played out through relationships.", "两极寻求平衡——常在人际关系中显现。", "二つの極がバランスを求めます。人間関係を通して表れがちです。"),
  },
};

// ดวงรายวัน: ดวงจันทร์โคจรผ่านเรือนที่ n นับจากราศีของคุณ
export const MOON_HOUSE = [
  note(
    "ดวงจันทร์โคจรเข้าราศีของคุณ อารมณ์ความรู้สึกเด่นชัด วันนี้ให้ความสำคัญกับตัวเองและเริ่มสิ่งที่มีความหมายกับคุณ",
    "The Moon is in your sign — feelings run close to the surface. Put yourself first today and start something that matters to you.",
    "月亮进入你的星座，情绪格外鲜明。今天把自己放在首位，开始做一件对你有意义的事。",
    "月があなたの星座に入り、気持ちが表に出やすい日。自分を優先し、大切なことを始めましょう。"
  ),
  note(
    "ดวงจันทร์เน้นเรื่องเงินและความสบาย เหมาะทบทวนรายจ่าย ให้รางวัลตัวเองพอประมาณ และเห็นคุณค่าของสิ่งที่มีอยู่",
    "The Moon highlights money and comfort. A good day to review spending, treat yourself modestly and value what you already have.",
    "月亮聚焦金钱与舒适。适合检查开支、适度犒赏自己，珍惜已拥有的一切。",
    "お金と心地よさに光が当たる日。出費を見直し、ほどよく自分をいたわり、今あるものに感謝を。"
  ),
  note(
    "ความคิดแล่นเร็วและอยากพูดคุย ส่งข้อความที่ค้างไว้ โทรหาคนที่คิดถึง หรือออกไปเดินเล่นใกล้ ๆ ให้หัวโล่ง",
    "Your mind is busy and chatty. Send the message, make the call, and take a short walk or trip to clear your head.",
    "思绪活跃、乐于交流。发出那条消息、打那通电话，出去走走让头脑清醒。",
    "頭がよく回り、話したい気分。連絡を入れたり、近場に出かけたりして気分転換を。"
  ),
  note(
    "บ้านและครอบครัวเรียกหา ชะลอจังหวะ จัดบ้านให้น่าอยู่ และใช้เวลากับคนที่ทำให้รู้สึกอบอุ่นใจ",
    "Home and family call. Slow down, tidy your space and spend time with people who feel like home.",
    "家与家人在召唤。放慢脚步，整理居所，陪伴让你安心的人。",
    "家と家族がテーマ。ペースを落とし、部屋を整え、安心できる人と過ごしましょう。"
  ),
  note(
    "พลังแห่งความสนุกพุ่งสูง ออกไปจีบ สร้างสรรค์ หรือทำงานอดิเรก ความสุขคือสิ่งที่มีค่าที่สุดในวันนี้",
    "Playful energy rises. Flirt, create, enjoy a hobby — joy is productive today.",
    "玩乐的能量上升。去约会、去创作、享受爱好——今天的快乐就是收获。",
    "遊び心が高まる日。恋や創作、趣味を楽しんで。喜びこそが今日の成果です。"
  ),
  note(
    "โฟกัสกิจวัตรและสุขภาพ เคลียร์งานที่ค้าง กินอาหารดี ๆ แล้วงานเล็ก ๆ จะให้ความพอใจอย่างเงียบ ๆ",
    "Focus on routines and health. Clear your to-do list, eat well and let small tasks bring quiet satisfaction.",
    "专注于日常与健康。清空待办事项、好好吃饭，小事也能带来踏实的满足。",
    "日課と健康に集中を。やることリストを片づけ、食事を整えれば小さな満足が得られます。"
  ),
  note(
    "ผู้อื่นเป็นจุดสนใจ ร่วมมือ ฟังให้มาก และพบกันครึ่งทาง ความสัมพันธ์ราบรื่นขึ้น",
    "Others take centre stage. Cooperate, listen closely and meet people halfway.",
    "他人成为焦点。多合作、多倾听，彼此各让一步。",
    "主役は周りの人。協力し、よく耳を傾け、歩み寄りを大切に。"
  ),
  note(
    "อารมณ์ลึกซึ้ง เหมาะกับการคุยกันอย่างจริงใจ จัดการเงินร่วม และปล่อยวางสิ่งที่ไม่ใช่ของเราแล้ว",
    "Emotions run deep. A good day for honest talks, shared finances and letting go of what no longer serves you.",
    "情感深沉。适合坦诚交谈、处理共同财务，放下不再适合你的东西。",
    "感情が深まる日。本音の話し合い、共有のお金の整理、不要なものを手放すのに向いています。"
  ),
  note(
    "ขอบฟ้ากว้างขึ้น เรียนรู้สิ่งใหม่ วางแผนเดินทาง หรือมองเรื่องเดิมจากมุมใหม่",
    "Your horizons widen. Learn something new, plan a trip or seek a fresh perspective.",
    "视野变得开阔。学点新东西、计划一次旅行，或换个角度看问题。",
    "視野が広がる日。新しい学び、旅の計画、物事を別の角度から見ることを。"
  ),
  note(
    "ความทะเยอทะยานโดดเด่น แสดงฝีมือให้เห็น ผู้ใหญ่และหัวหน้ากำลังจับตามองคุณ",
    "Ambition is in focus. Show your skills — people in charge are paying attention.",
    "抱负成为焦点。展现你的能力——上级正在关注你。",
    "野心に光が当たる日。実力を見せて。目上の人が注目しています。"
  ),
  note(
    "เพื่อนและกลุ่มคนนำโชค ติดต่อผู้คน สร้างเครือข่าย และแบ่งปันความหวังในอนาคต",
    "Friends and groups bring luck. Reach out, network and share your hopes for the future.",
    "朋友与团体带来好运。主动联系、拓展人脉，分享你对未来的期望。",
    "友人や仲間が幸運を運びます。連絡を取り、人脈を広げ、未来の夢を語り合って。"
  ),
  note(
    "ชาร์จพลังอย่างเงียบ ๆ พักผ่อน ทบทวนใจ ทำสมาธิ และเชื่อสัญชาตญาณก่อนลงมือ",
    "Recharge quietly. Rest, reflect, meditate and trust your intuition before acting.",
    "安静地充电。休息、反思、冥想，行动前相信你的直觉。",
    "静かに充電を。休み、振り返り、瞑想して、動く前に直感を信じましょう。"
  ),
];

// ดาวถอยหลัง (พักร์) — คำแนะนำ
export const RETRO_INFO = {
  mercury: note(
    "พุธพักร์: ตรวจข้อความให้ดีก่อนส่ง สำรองไฟล์ และเผื่อเวลาให้ความล่าช้า เหมาะกับการทบทวนแผนเก่า",
    "Mercury is retrograde: double-check messages, back up files and allow for delays. Great for revisiting old plans.",
    "水星逆行：发送前仔细检查信息、备份文件、预留延误时间。适合重新审视旧计划。",
    "水星逆行中：送信前の確認、ファイルのバックアップ、遅れへの備えを。古い計画の見直しに最適です。"
  ),
  venus: note(
    "ศุกร์พักร์: ทบทวนสิ่งที่ให้คุณค่าในความรักและการเงิน เลี่ยงการช้อปตามอารมณ์หรือเปลี่ยนลุคแบบหักมุม",
    "Venus is retrograde: rethink what you value in love and money; avoid impulsive splurges or drastic makeovers.",
    "金星逆行：重新思考你在爱情与金钱上的价值观，避免冲动消费或大幅改变形象。",
    "金星逆行中：恋愛とお金で大切にしたいものを見直して。衝動買いや大胆なイメチェンは控えめに。"
  ),
  mars: note(
    "อังคารพักร์: พลังหันเข้าด้านใน ทบทวนเป้าหมายก่อนบุกต่อ และเลี่ยงความขัดแย้งที่ไม่จำเป็น",
    "Mars is retrograde: energy turns inward. Review your goals before pushing forward and avoid needless conflict.",
    "火星逆行：能量转向内在。冲刺前先检视目标，避免不必要的冲突。",
    "火星逆行中：エネルギーは内向きに。前進する前に目標を見直し、無用な争いは避けましょう。"
  ),
  jupiter: note(
    "พฤหัสพักร์: การเติบโตเกิดขึ้นภายใน ทบทวนความเชื่อและแผนการมากกว่าการขยายออกไปข้างนอก",
    "Jupiter is retrograde: growth happens on the inside. Reflect on beliefs and plans rather than expanding outward.",
    "木星逆行：成长发生在内在。多反思信念与计划，而非向外扩张。",
    "木星逆行中：成長は内側で起こります。外へ広げるより、信念や計画を見つめ直して。"
  ),
  saturn: note(
    "เสาร์พักร์: ย้อนดูความรับผิดชอบ และซ่อมรากฐานที่ยังไม่แข็งแรง",
    "Saturn is retrograde: revisit your responsibilities and repair weak foundations.",
    "土星逆行：重新审视责任，修补不牢固的根基。",
    "土星逆行中：責任を見直し、弱い土台を補強するときです。"
  ),
  uranus: note(
    "มฤตยูพักร์: ความเปลี่ยนแปลงก่อตัวอยู่ภายใน เตรียมตัวสู่อิสระอย่างเงียบ ๆ",
    "Uranus is retrograde: change is brewing within — quietly prepare for more freedom.",
    "天王星逆行：变化在内心酝酿——悄悄为更多自由做准备。",
    "天王星逆行中：変化は内側で育っています。静かに自由への準備を。"
  ),
  neptune: note(
    "เนปจูนพักร์: ภาพลวงค่อย ๆ จางลง คุณจะมองสถานการณ์ได้ชัดเจนขึ้น",
    "Neptune is retrograde: illusions fade and you see situations more clearly.",
    "海王星逆行：幻象褪去，你会更清楚地看清局势。",
    "海王星逆行中：幻想が薄れ、状況がよりはっきり見えてきます。"
  ),
  pluto: note(
    "พลูโตพักร์: เวลาแห่งการชำระใจ ปล่อยรูปแบบเก่า ๆ ที่ไม่เป็นประโยชน์",
    "Pluto is retrograde: a time for inner work and releasing old patterns.",
    "冥王星逆行：适合内在功课，释放旧有模式。",
    "冥王星逆行中：内面と向き合い、古いパターンを手放す時期です。"
  ),
};

// สีมงคลประจำดาว (ตามสีประจำวันแบบไทย) — ใช้กับเลข/สีนำโชคของวัน
export const LUCKY_COLOR = {
  sun: { hex: "#e5484d", name: note("แดง", "Red", "红色", "赤") },
  moon: { hex: "#eab308", name: note("เหลือง", "Yellow", "黄色", "黄色") },
  mars: { hex: "#ec4899", name: note("ชมพู", "Pink", "粉色", "ピンク") },
  mercury: { hex: "#16a34a", name: note("เขียว", "Green", "绿色", "緑") },
  jupiter: { hex: "#f97316", name: note("ส้ม", "Orange", "橙色", "オレンジ") },
  venus: { hex: "#38bdf8", name: note("ฟ้า", "Sky blue", "天蓝色", "水色") },
  saturn: { hex: "#8b5cf6", name: note("ม่วง", "Purple", "紫色", "紫") },
};

// ---------------------------------------------------------------------
// ดวงคู่
// ---------------------------------------------------------------------
export const TIERS = {
  soulmates: {
    title: note("คู่ที่ฟ้ากำหนด", "Written in the stars", "天作之合", "運命の二人"),
    body: note(
      "ความกลมกลืนที่หาได้ยาก เข้าใจกันได้อย่างเป็นธรรมชาติ หมั่นดูแลความสัมพันธ์ด้วยความขอบคุณกันและกัน",
      "A rare, natural harmony. You understand each other easily — keep nurturing it with gratitude.",
      "难得的天然默契，彼此一点就通——用感恩继续呵护这段关系。",
      "めったにない自然な調和。言葉が少なくても通じ合えます。感謝の気持ちで育て続けて。"
    ),
  },
  great: {
    title: note("คู่ที่เข้ากันดีมาก", "A wonderful match", "非常般配", "とても相性が良い"),
    body: note(
      "เข้ากันได้ดีและมีจังหวะชีวิตคล้ายกัน ความต่างเล็ก ๆ น้อย ๆ กลับเพิ่มสีสันมากกว่าสร้างปัญหา",
      "Strong compatibility with plenty of shared rhythm. Small differences add spice rather than strain.",
      "契合度高，生活节奏相近。小小的差异反而增添情趣。",
      "相性が良く、リズムも合います。小さな違いはむしろ良いスパイスに。"
    ),
  },
  good: {
    title: note("คู่ที่ไปด้วยกันได้ดี", "A good match", "不错的一对", "良い相性"),
    body: note(
      "พื้นฐานดี แต่มีสไตล์ต่างกันบ้าง พูดคุยกันอย่างเปิดใจแล้วความสัมพันธ์จะเติบโตขึ้นเรื่อย ๆ",
      "A solid base with some different styles. Talk openly and the connection keeps growing.",
      "基础稳固，但风格有些不同。坦诚沟通，感情会不断成长。",
      "土台はしっかり、スタイルは少し違います。率直に話し合えば関係は育ち続けます。"
    ),
  },
  effort: {
    title: note("คู่ที่ต้องใช้ความพยายาม", "Worth the effort", "值得用心经营", "努力が実る相性"),
    body: note(
      "มีทั้งแรงดึงดูดและบทเรียนพอ ๆ กัน ความอดทนและการสื่อสารที่ชัดเจนจะทำให้ไปรอด",
      "Attraction and lessons in equal measure. Patience and clear communication make it work.",
      "吸引与课题并存。耐心与清晰的沟通能让关系走下去。",
      "惹かれ合う力と学びが半々。忍耐と分かりやすい対話がうまくいく鍵です。"
    ),
  },
  challenging: {
    title: note("คู่ที่ช่วยกันเติบโต", "A growth match", "共同成长的一对", "成長し合う二人"),
    body: note(
      "พลังของทั้งสองดึงไปคนละทาง ความสัมพันธ์นี้สอนเรื่องการประนีประนอม ค่อยเป็นค่อยไปและเคารพพื้นที่ของกันและกัน",
      "Your energies pull in different directions. This pairing teaches compromise — go slowly and respect each other's space.",
      "你们的能量方向不同。这段关系教会你们妥协——慢慢来，尊重彼此的空间。",
      "二人のエネルギーは別の方向へ。歩み寄りを学ぶ関係です。ゆっくり進み、互いの領域を尊重して。"
    ),
  },
};

// ระยะห่างของราศีดวงอาทิตย์ (0 = ราศีเดียวกัน … 6 = ตรงข้าม)
export const SUN_DIST = [
  note("ราศีเดียวกัน: เหมือนส่องกระจก เข้าใจกันง่าย แต่อาจมีจุดบอดเดียวกัน", "Same sign: you mirror each other — familiar, though you may share the same blind spots.", "同一星座：像照镜子般熟悉，但可能有相同的盲点。", "同じ星座：鏡のように分かり合えますが、同じ弱点を抱えがちです。"),
  note("ราศีติดกัน: สไตล์ต่างกันมาก แต่เรียนรู้จากกันได้เยอะ", "Neighbouring signs: very different styles that can learn a lot from each other.", "相邻星座：风格迥异，却能互相学到很多。", "隣り合う星座：スタイルは大きく違っても、学び合えることが多い二人。"),
  note("มุมโยค: เป็นมิตร สบาย ๆ และเกื้อหนุนกัน", "Sextile: friendly, easy-going and mutually supportive.", "六分相：友好、轻松、相互支持。", "セクスタイル：友好的で気楽、支え合える関係。"),
  note("มุมจตุโกณ: มีประกายไฟและแรงเสียดทาน ตื่นเต้นแต่ต้องรู้จักยอม", "Square: sparks and friction — exciting, but it takes compromise.", "四分相：火花与摩擦并存——刺激，但需要妥协。", "スクエア：火花も摩擦もある刺激的な関係。歩み寄りが必要です。"),
  note("มุมตรีโกณ: กลมกลืนเป็นธรรมชาติ เพราะอยู่ธาตุเดียวกัน", "Trine: natural harmony — you share the same element.", "三分相：同一元素，天然和谐。", "トライン：同じエレメント同士、自然に調和します。"),
  note("มุมคลาดกัน: ความต้องการต่างกัน ต้องตั้งใจปรับเข้าหากัน", "Quincunx: different needs that take conscious adjustment.", "梅花相：需求不同，需要有意识地调整。", "クインカンクス：求めるものが違い、意識的な調整が必要です。"),
  note("ขั้วตรงข้าม: ดึงดูดกันแรง เติมเต็มกันได้เมื่อหาจุดสมดุลเจอ", "Opposites attract: you complete each other once you find balance.", "对宫相吸：找到平衡后便能彼此成全。", "正反対の星座：強く惹かれ合い、バランスが取れれば補い合えます。"),
];

// คู่ธาตุของราศีดวงอาทิตย์ (เรียงชื่อธาตุตามตัวอักษร)
export const ELEMENT_PAIRS = {
  "air-air": note("ลม + ลม: คุยกันไม่รู้จบ เป็นทั้งเพื่อนและคู่คิด", "Air + Air: endless conversation — best friends and thinking partners.", "风＋风：聊不完的话题，既是挚友也是知己。", "風＋風：会話が尽きない、親友であり考える仲間。"),
  "air-earth": note("ลม + ดิน: ไอเดียพบความจริงจัง ถ้ายอมรับจังหวะของกันได้จะสร้างสิ่งดี ๆ ร่วมกัน", "Air + Earth: ideas meet practicality — accept each other's pace and you build great things.", "风＋土：创意遇上务实——接纳彼此的节奏，就能共同成就美好。", "風＋地：アイデアと現実性の出会い。互いのペースを認めれば良いものを築けます。"),
  "air-fire": note("ลม + ไฟ: ลมช่วยโหมไฟ ตื่นเต้น สนุก และเติมพลังให้กัน", "Air + Fire: air fans the flame — exciting, fun and energising.", "风＋火：风助火势——刺激、有趣、彼此充电。", "風＋火：風が炎をあおる、刺激的で楽しい組み合わせ。"),
  "air-water": note("ลม + น้ำ: เหตุผลพบความรู้สึก ต้องฟังใจกันให้มาก", "Air + Water: logic meets feeling — listen with your heart.", "风＋水：理性遇上感性——要用心倾听。", "風＋水：理性と感情の出会い。心で耳を傾けて。"),
  "earth-earth": note("ดิน + ดิน: มั่นคง ไว้ใจได้ สร้างอนาคตร่วมกันอย่างเป็นรูปธรรม", "Earth + Earth: steady and reliable — you build a real future together.", "土＋土：稳定可靠，一起踏实地建设未来。", "地＋地：安定して信頼でき、現実的な未来を一緒に築けます。"),
  "earth-fire": note("ดิน + ไฟ: ไฟอยากไปเร็ว ดินอยากไปช้า ถ้าเคารพกันจะเติมเต็มกันได้", "Earth + Fire: fire wants speed, earth wants steadiness — respect makes it complementary.", "土＋火：火求快，土求稳——彼此尊重便能互补。", "地＋火：火は速さを、地は安定を求めます。尊重し合えば補い合えます。"),
  "earth-water": note("ดิน + น้ำ: น้ำหล่อเลี้ยงดิน อบอุ่น อ่อนโยน และดูแลกันดี", "Earth + Water: water nourishes earth — warm, gentle and caring.", "土＋水：水滋润土——温暖、温柔、彼此照顾。", "地＋水：水が大地を潤す、温かく思いやりのある組み合わせ。"),
  "fire-fire": note("ไฟ + ไฟ: ร้อนแรงและสนุก แต่ต้องระวังอีโก้ชนกัน", "Fire + Fire: passionate and fun — just watch for clashing egos.", "火＋火：热烈有趣——只是要小心自尊心碰撞。", "火＋火：情熱的で楽しい二人。ただし意地の張り合いに注意。"),
  "fire-water": note("ไฟ + น้ำ: ดึงดูดกันแรงแต่คนละจังหวะ ต้องใจเย็นกับความรู้สึกของกัน", "Fire + Water: strong attraction, different rhythms — be patient with each other's feelings.", "火＋水：吸引力强但节奏不同——要耐心对待彼此的感受。", "火＋水：強く惹かれ合うもリズムは別。互いの気持ちに寛容に。"),
  "water-water": note("น้ำ + น้ำ: เข้าใจความรู้สึกกันลึกซึ้ง แทบไม่ต้องพูดก็รู้ใจ", "Water + Water: deep emotional understanding — you sense each other without words.", "水＋水：情感上深刻理解，无需言语便心意相通。", "水＋水：深い感情の理解。言葉がなくても通じ合えます。"),
};

// ปีนักษัตร: ความสัมพันธ์ของสองปี
export const CHINESE_REL = {
  liuhe: note("คู่มิตรแท้ (ลิ่วเหอ 六合) — เกื้อหนุนกันอย่างลึกซึ้ง", "Secret friends (六合) — a deeply supportive pair.", "六合——彼此深深扶持的一对。", "六合 — 深く支え合う二人。"),
  sanhe: note("สามประสาน (ซานเหอ 三合) — พันธมิตรโดยธรรมชาติ เป้าหมายตรงกัน", "Triple harmony (三合) — natural allies with shared goals.", "三合——天生的盟友，目标一致。", "三合 — 目標を共有する生まれながらの仲間。"),
  same: note("ปีเดียวกัน — นิสัยคล้ายกัน ควรให้พื้นที่กันบ้าง", "Same animal — alike in temperament; give each other space.", "同一生肖——性情相似，要给彼此空间。", "同じ干支 — 気質が似ているので、互いに余白を。"),
  neutral: note("คู่กลาง ๆ — ความสัมพันธ์จะเป็นอย่างไรขึ้นอยู่กับทั้งสองคน", "A neutral pair — the relationship is what you make of it.", "中性组合——关系如何，全看你们经营。", "中立の組み合わせ — 関係は二人次第です。"),
  hai: note("คู่ขัดใจ (ไห่ 六害) — มักเข้าใจผิดเรื่องเล็ก ๆ ใช้คำพูดอย่างอ่อนโยน", "Harm pair (六害) — prone to small misunderstandings; choose gentle words.", "六害——容易因小事误会，说话要温和。", "六害 — 小さな誤解が起きやすいので、言葉は優しく。"),
  chong: note("คู่ปะทะ (ชง 六冲) — นิสัยตรงข้าม ดึงดูดกันแรงแต่กระทบกระทั่งบ่อย", "Clash pair (六冲) — opposite temperaments; strong pull but frequent friction.", "六冲——性格相反，吸引力强但常有摩擦。", "六冲 — 正反対の気質。強く惹かれ合うも衝突しがち。"),
};

// วันเกิดถูกโฉลก (ระดับจาก lib/dayMatch.js + "เกิดวันเดียวกัน")
export const DAY_LEVEL = {
  best: note("ถูกโฉลกที่สุด", "Best match", "最相合", "最高の相性"),
  good: note("ถูกโฉลก", "Good match", "相合", "相性が良い"),
  mixed: note("ถูกแบบมีเงื่อนไข", "Match with conditions", "有条件地相合", "条件つきで良い"),
  none: note("กลาง ๆ ไม่ส่งเสริมไม่ขัด", "Neutral", "中性", "可もなく不可もなく"),
  bad: note("ไม่ถูกโฉลก", "Traditional clash", "相冲", "相性が悪い"),
  same: note("เกิดวันเดียวกัน เข้าใจจังหวะกัน", "Same day — you share a rhythm", "同一天出生，节奏一致", "同じ曜日生まれ、リズムが合う"),
};

// คู่เลขผลรวมเบอร์โทร
export const PHONE_RATING = {
  good: note("คู่เลขมงคล ส่งเสริมกัน", "A lucky pair — the numbers lift each other.", "吉祥数对，互相助力。", "縁起の良い組み合わせ、互いを高めます。"),
  fair: note("คู่เลขพอใช้", "A fair pair.", "尚可的数对。", "まずまずの組み合わせ。"),
  neutral: note("คู่เลขกลาง ๆ", "A neutral pair.", "中性数对。", "中立の組み合わせ。"),
  bad: note("คู่เลขไม่ส่งเสริมกัน", "An unlucky pair — the numbers pull against each other.", "不吉数对，彼此拉扯。", "相性の悪い組み合わせ、数字が引っ張り合います。"),
};

// คำแนะนำตามศาสตร์ที่ได้คะแนนต่ำสุด / จุดเด่นตามศาสตร์ที่ได้คะแนนสูงสุด
export const ADVICE = {
  western: note(
    "เคารพนิสัยที่ต่างกัน สิ่งที่เป็นธรรมชาติของคนหนึ่ง อาจต้องอธิบายให้อีกคนเข้าใจ",
    "Respect your different temperaments — what feels natural to one of you may need explaining to the other.",
    "尊重彼此不同的性情——对一方自然的事，可能需要向另一方解释。",
    "気質の違いを尊重して。一方に自然なことも、もう一方には説明が必要かもしれません。"
  ),
  thai: note(
    "วันเกิดไม่ค่อยถูกโฉลก ลองทำบุญร่วมกันในวันเกิดของแต่ละคน และเลือกฤกษ์ดีสำหรับเรื่องสำคัญ",
    "Your birth days aren't a traditional match: make merit together on each other's birth day and pick auspicious days for big plans.",
    "出生星期不太相合：在彼此的出生星期一起行善，重要的事挑选吉日。",
    "生まれ曜日の相性はいまひとつ。互いの曜日に一緒に功徳を積み、大事なことは吉日を選んで。"
  ),
  chinese: note(
    "ปีนักษัตรไม่ค่อยเกื้อกัน ให้พื้นที่กันและเลี่ยงการดื้อดึงใส่กัน",
    "Your zodiac animals don't naturally support each other: give each other room and avoid stubborn standoffs.",
    "生肖不太相合：给彼此空间，避免僵持不下。",
    "干支の相性は控えめ。互いに余白を持ち、意地の張り合いは避けて。"
  ),
  phone: note(
    "คู่เลขเบอร์โทรไม่ค่อยส่งเสริมกัน ถ้ามีบัญชีหรือเบอร์ร่วมกัน ลองเลือกเลขที่ผลรวมดีกว่านี้",
    "Your phone numbers don't lift each other: for shared accounts or lines, consider numbers with a luckier sum.",
    "手机号码不太互补：共同账户或号码可考虑和数更吉祥的。",
    "電話番号の相性はいまひとつ。共有の口座や回線には、合計の良い番号を検討して。"
  ),
};
export const STRENGTH = {
  western: note("ราศีของทั้งคู่เข้ากันได้ดี", "Your star signs click.", "你们的星座很合拍。", "二人の星座はよく合います。"),
  thai: note("วันเกิดของทั้งคู่ถูกโฉลกกันตามตำรา", "Your birth days are a traditional lucky match.", "按传统，你们的出生星期很相合。", "伝統的に二人の生まれ曜日は相性抜群です。"),
  chinese: note("ปีนักษัตรเป็นพันธมิตรกันโดยธรรมชาติ", "Your zodiac animals are natural allies.", "你们的生肖是天生盟友。", "二人の干支は生まれながらの仲間です。"),
  phone: note("เบอร์โทรของทั้งคู่ส่งเสริมกัน", "Your phone numbers boost each other.", "你们的手机号码彼此加持。", "二人の電話番号は互いを後押しします。"),
};
