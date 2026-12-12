// สำรับไพ่ป๊อกสำหรับดูดวง — ตัดเลข 2–6 ออก เหลือ A, 7–K (32 ใบ) + โจ๊กเกอร์ 2 ใบ = 34 ใบ
// ความหมายภาษาไทยเป็นตำราของเจ้าของแอป (คัดลอกตามต้นฉบับ แก้เฉพาะคำสะกดผิด)
// ภาษาอังกฤษแปลตามเนื้อความ — AiSection ส่งความหมาย .en ไปให้ AI ทำนาย

const SUITS = [
  { key: "hearts",   symbol: "♥", color: "red",   th: "โพแดง",       en: "Hearts", zh: "红心", ja: "ハート" },
  { key: "diamonds", symbol: "♦", color: "red",   th: "ข้าวหลามตัด", en: "Diamonds", zh: "方块", ja: "ダイヤ" },
  { key: "clubs",    symbol: "♣", color: "black", th: "ดอกจิก",      en: "Clubs", zh: "梅花", ja: "クラブ" },
  { key: "spades",   symbol: "♠", color: "black", th: "โพดำ",        en: "Spades", zh: "黑桃", ja: "スペード" },
];

// ความหมายของแต่ละใบ: th / en = คำทำนายเต็ม, kw = คำสำคัญสั้น ๆ ใต้ไพ่
const POKER_MEANINGS = {
  diamonds: {
    "7":  { th: "การเดินทาง โอกาส มีคนชวนเดินทางชวนไปเที่ยวมีโอกาสไปแบบไม่คาดคิดมีเกณฑ์ได้รถ หรือมีเรื่องให้ตัดสินใจภายใน7วัน",
            en: "Travel and opportunity. Someone invites you on a trip or an outing, and you may go somewhere unexpectedly. There are signs of getting a car, or of a decision you must make within 7 days.", zh: "出行与机会。有人邀请你去旅行或出游，你可能会意外地去到某个地方。有得到车子的迹象，或是在 7 天内需要做出某个决定。", ja: "旅とチャンスです。誰かから旅行やお出かけに誘われ、思いがけない場所へ行くことになるかもしれません。車を手に入れる兆し、または 7 日以内に決断すべきことがある兆しがあります。",
            kw: { th: "การเดินทาง • โอกาส", en: "Travel • Opportunity", zh: "出行 • 机会", ja: "旅 • チャンス" } },
    "8":  { th: "จะได้รับข่าวหรือโอกาส มีโอกาสมีคนติดต่อ",
            en: "News or an opportunity is coming — someone is likely to get in touch with you.", zh: "消息或机会即将到来——很可能有人会联系你。", ja: "知らせやチャンスがやって来ます。誰かから連絡がありそうです。",
            kw: { th: "ข่าว • มีคนติดต่อ", en: "News • Contact", zh: "消息 • 有人联系", ja: "知らせ • 連絡" } },
    "9":  { th: "การงาน มีโอกาสโปรโมต เลื่อนตำแหน่ง เจ้านายรักแต่ลูกน้องจะไม่ชอบ เลือกได้ฝั่งเดียว ถ้าลูกน้องดี เจ้านายไม่ชอบ (ตรงกลางระหว่างมีเจ้านายของตนเองและมีลูกน้องของตนเอง) แต่ถ้าจะเปิดบริษัทใหม่หรือทำอะไรเพิ่มเติมให้อ่านเอกสารให้รอบคอบแล้วค่อยเซ็น",
            en: "Work. A chance of promotion or a higher position. Your boss favours you but your subordinates won't — you can only please one side; if your team likes you, your boss won't (you stand in the middle, with a boss above and a team below). If you plan to open a new company or take on something more, read every document carefully before signing.", zh: "工作。有升职或晋升的机会。上司赏识你，但下属不会喜欢——你只能讨好一方；若团队喜欢你，上司就不会满意（你处在中间，上有上司、下有下属）。如果打算开新公司或承接更多事务，签字前务必仔细阅读每一份文件。", ja: "仕事です。昇進や地位が上がるチャンスがあります。上司には気に入られますが、部下には好かれません。どちらか一方しか選べず、部下に好かれれば上司が不満を抱きます（上に上司、下に部下を持つ中間の立場です）。新しい会社を始める、または何かを増やす予定なら、署名の前にすべての書類をよく読んでください。",
            kw: { th: "การงาน • เลื่อนตำแหน่ง", en: "Career • Promotion", zh: "事业 • 晋升", ja: "仕事 • 昇進" } },
    "10": { th: "การเงิน อยากได้เงินกำลังติดต่อเรื่องเงินแล้วมีเกณฑ์ได้ในระยะอันใกล้",
            en: "Money. You want money and are already arranging it — signs say it will come in the near future.", zh: "财运。你想要钱，并且已经在着手安排——迹象显示不久的将来就会到手。", ja: "お金です。お金を求めてすでに動き出しています。近いうちに手に入る兆しがあります。",
            kw: { th: "การเงิน • ได้เร็ว ๆ นี้", en: "Money • Coming soon", zh: "财运 • 即将到手", ja: "お金 • まもなく" } },
    "A":  { th: "คนขาวบาง มีโอกาสมีคนมาอุปถัมภ์ ช่วงนี้ถ้าเจรจาคุยกับใครก็จะมีคนให้ความสำคัญ ถ้าคิดจะเปิดบริษัทเปิดได้ไพ่ใบนี้เปิดได้เลยมีโอกาสรวย อาชีพเสริม ถ้าจะซื้อบ้านซื้อที่ไพ่ใบนี้บอกให้ใจเย็นๆอย่ารีบค่อยๆต่อรอง",
            en: "A fair-skinned, slim person. Someone may become your patron, and whoever you negotiate with now will take you seriously. If you're thinking of opening a company, this card says go ahead — there's a chance to get rich; also a side business. If you're buying a house or land, stay calm, don't rush, and negotiate slowly.", zh: "皮肤白皙、身材纤瘦的人。可能有人成为你的贵人，此时无论与谁谈判，对方都会重视你。如果想开公司，这张牌说放手去做——有致富的机会；也代表副业。如果要买房或买地，请保持冷静，不要急，慢慢议价。", ja: "色白でほっそりした人です。誰かがあなたの後ろ盾になってくれるかもしれません。今は誰と交渉しても重んじてもらえます。会社を始めようと考えているなら、このカードは「進んでよい」と告げています。お金持ちになるチャンスがあり、副業の意味もあります。家や土地を買うなら、落ち着いて急がず、ゆっくり交渉してください。",
            kw: { th: "ผู้อุปถัมภ์ • เปิดกิจการ", en: "Patron • New business", zh: "贵人 • 开创事业", ja: "後ろ盾 • 新事業" } },
    "J":  { th: "เด็กหนุ่ม ลูกน้อง มีโอกาสได้เดินทางไปต่างประเทศ เช่น จีน ญี่ปุ่น มาเลเซีย แล้วก็ความหมายเป็นผู้ชายผิวขาวบาง ถ้าเจรจาต่อรองช่วงนี้แจ็คแปลว่าเป็นเซลส์ติดต่อค้าขายหรือเป็นเซลส์กินเงินเดือนจะได้ค่าคอมมิชชั่น",
            en: "A young man or a subordinate. A chance to travel abroad, e.g. China, Japan or Malaysia. It also means a fair-skinned, slim man. In negotiations now, the Jack is a salesperson doing trade, or a salaried salesperson who will earn a commission.", zh: "年轻男子或下属。有出国旅行的机会，例如中国、日本或马来西亚。也代表皮肤白皙、身材纤瘦的男性。若此时在谈判，J 代表做买卖的销售人员，或拿薪水、能赚到佣金的销售员。", ja: "若い男性、または部下です。中国、日本、マレーシアなど海外へ行くチャンスがあります。色白でほっそりした男性も意味します。今交渉中なら、ジャックは商売をする営業マン、あるいは歩合を得る給与制の営業マンを表します。",
            kw: { th: "เด็กหนุ่ม • ต่างประเทศ", en: "Young man • Abroad", zh: "年轻男子 • 出国", ja: "若い男性 • 海外" } },
    "Q":  { th: "เป็นผู้หญิงขาวบาง มีผู้หญิงแอบชอบหรือเข้ามาในชีวิต ถ้าในนามเทพก็จะเป็นเทพที่สวยเช่น พระแม่ลักษมีหรือพระแม่อุมาหรือเจ้าแม่กวนอิม ถ้าเกี่ยวกับการเงินจะมีโอกาสได้โชคลาภจากผู้หญิงหรือมีโอกาสได้เงินจากการขายทรัพย์",
            en: "A fair-skinned, slim woman. A woman secretly likes you or enters your life. As a deity, a beautiful goddess such as Lakshmi, Uma or Guan Yin. In money matters, luck may come through a woman, or money from selling property.", zh: "皮肤白皙、身材纤瘦的女性。有女性暗恋你，或走进你的生活。若指神明，则是美丽的女神，例如吉祥天女、乌玛女神或观音菩萨。在财运方面，可能因女性而得到好运，或通过出售财产获得钱财。", ja: "色白でほっそりした女性です。ある女性があなたに密かに好意を寄せているか、あなたの人生に現れます。神様で言えば、ラクシュミー、ウマー、観音様のような美しい女神です。金運では、女性を通じて幸運が訪れるか、財産を売ってお金を得るチャンスがあります。",
            kw: { th: "หญิงขาวบาง • โชคจากผู้หญิง", en: "Fair woman • Luck via a woman", zh: "白皙女性 • 因女性得福", ja: "色白の女性 • 女性からの幸運" } },
    "K":  { th: "ผู้ชายขาวบางตัวเล็ก เถ้าแก่ มีเงิน ขี้เหนียว",
            en: "A fair-skinned, slim, small-built man — a wealthy business owner, but stingy.", zh: "皮肤白皙、身材纤瘦矮小的男性——有钱的老板，但很吝啬。", ja: "色白でほっそりした小柄な男性。お金持ちの経営者ですが、けちです。",
            kw: { th: "เถ้าแก่ • มีเงิน", en: "Boss • Wealthy", zh: "老板 • 富有", ja: "経営者 • 裕福" } },
  },

  clubs: {
    "7":  { th: "การเดินทางจะสะดุดระวังของมีค่าตก หรือจะเจ็บขา เกี่ยวกับเดินทางข้อเท้า วิธีทำบุญเลข 7 คือไม้กวาด หรือน้ำยาล้างห้องน้ำ ถ้าเป็นสุขภาพก็หลอดคอ ท้อง กระเพาะ",
            en: "Travel will hit a snag — beware of dropping valuables, or of hurting your leg or ankle while travelling. The merit-making remedy for 7 is donating a broom or toilet cleaner. For health: the throat, belly and stomach.", zh: "出行会遇到阻碍——小心贵重物品掉落，或在旅途中伤到腿或脚踝。化解 7 的行善方法是捐赠扫帚或厕所清洁剂。健康方面：注意喉咙、腹部和胃。", ja: "旅に支障が出そうです。貴重品を落とさないよう、また移動中に足や足首を痛めないよう気をつけてください。7 の開運のための功徳は、ほうきやトイレ用洗剤を寄付することです。健康面では、喉・お腹・胃に注意しましょう。",
            kw: { th: "เดินทางสะดุด • ระวังขา", en: "Travel snag • Mind your legs", zh: "出行受阻 • 注意腿脚", ja: "旅の支障 • 足に注意" } },
    "8":  { th: "มีโอกาสเจ็บท้อง กรดไหลย้อน หรือโรคกระเพาะ ถ้าเป็นผู้หญิงแปลว่าเกี่ยวกับรังไข่ ช่องท้อง ผู้ชายเกี่ยวกับปอด เอ็นมือเอ็นเท้า",
            en: "Possible stomach pain, acid reflux or gastritis. For a woman it concerns the ovaries and abdomen; for a man, the lungs and the tendons of the hands and feet.", zh: "可能出现腹痛、胃酸反流或胃病。女性需注意卵巢和腹腔；男性需注意肺部以及手脚的筋腱。", ja: "腹痛、逆流性食道炎、胃炎の可能性があります。女性なら卵巣やお腹、男性なら肺や手足の腱に関わります。",
            kw: { th: "สุขภาพ • ช่องท้อง", en: "Health • Stomach", zh: "健康 • 腹部", ja: "健康 • お腹" } },
    "9":  { th: "มีโรคประจำตัว เป็นไพ่ที่แย่ที่สุดในบรรดาไพ่ มีคนที่มีความทุกข์ มีโรคซ่อนอยู่",
            en: "A chronic illness. The worst card in the deck — someone is suffering, or an illness is hidden.", zh: "慢性病。这是整副牌中最不好的一张——有人正在受苦，或有隐藏的疾病。", ja: "持病です。デッキの中で最も悪いカードで、誰かが苦しんでいるか、病気が隠れています。",
            kw: { th: "โรคประจำตัว • ทุกข์", en: "Chronic illness • Suffering", zh: "慢性病 • 痛苦", ja: "持病 • 苦しみ" } },
    "10": { th: "หนี้สิน มีโอกาสสร้างหนี้เป็นหนี้หรือมีคนติดหนี้ไม่คืน ถ้าไปคู่กับโจ๊กเกอร์ได้คืนช้า",
            en: "Debt. You may take on debt, or someone owes you and won't pay back. Paired with a Joker, you'll be repaid — but late.", zh: "债务。你可能会欠债，或有人欠你钱不还。若与小丑牌同时出现，钱会还回来——只是比较晚。", ja: "借金です。借金を抱えるか、誰かにお金を貸して返してもらえないかもしれません。ジョーカーと一緒に出れば、遅れてでも返ってきます。",
            kw: { th: "หนี้สิน", en: "Debt", zh: "债务", ja: "借金" } },
    "J":  { th: "ผู้ชายดำผอม น้องชาย พี่ชาย ถ้าดีลงานไพ่นี้จะสำเร็จช้า ต้องมีคนช่วยเพิ่ม",
            en: "A dark-skinned, thin man — a younger or older brother. In a work deal this card means slow success; you'll need more people to help.", zh: "皮肤黝黑、身材瘦削的男性——弟弟或哥哥。在工作交易中，这张牌意味着成功来得较慢；需要更多人帮忙。", ja: "色黒でやせた男性。弟または兄です。仕事の取引では成功が遅いことを意味し、もっと人の助けが必要です。",
            kw: { th: "พี่น้องชาย • สำเร็จช้า", en: "Brother • Slow success", zh: "兄弟 • 成功较慢", ja: "兄弟 • 遅い成功" } },
    "Q":  { th: "ผู้หญิงผิวดำแดงผอม ผู้หญิงที่มีพลังอำนาจ ถ้าเป็นการเจรจาต่อรองจะมีสิ่งศักดิ์สิทธิ์คุ้มครอง และความหมายคือประเทศอังกฤษ หรืออเมริกา ถ้าถามว่ามีโชคลาภมั้ยถ้ามีแหม่มดอกจิกแปลว่ามีโชคลาภแต่ว่าก็จะมีคนมาแทรกแซงทำให้ได้ไม่เต็มที่",
            en: "A thin woman with dark, reddish skin — a woman of power. In negotiations, the sacred protects you. It also means England or America. Asked about luck, the Queen of Clubs says luck is coming, but someone will interfere so you won't get all of it.", zh: "皮肤黝黑泛红、身材瘦削的女性——有权势的女性。谈判时，有神圣力量庇护你。也代表英国或美国。若问是否有好运，梅花 Q 表示好运将至，但会有人插手，让你无法全部得到。", ja: "赤黒い肌のやせた女性。力を持つ女性です。交渉では神聖な力があなたを守ってくれます。イギリスやアメリカも意味します。幸運について尋ねたなら、クラブのクイーンは幸運が来ると告げますが、誰かが割り込んできて、すべては得られません。",
            kw: { th: "หญิงมีอำนาจ • มีคนแทรกแซง", en: "Powerful woman • Interference", zh: "有权势的女性 • 有人插手", ja: "力ある女性 • 横やり" } },
    "K":  { th: "เจ้านาย ญาติผู้ใหญ่ คนต่างประเทศ",
            en: "A boss, an elder relative, or a foreigner.", zh: "上司、长辈亲属或外国人。", ja: "上司、年長の親族、または外国人です。",
            kw: { th: "เจ้านาย • ผู้ใหญ่", en: "Boss • Elder", zh: "上司 • 长辈", ja: "上司 • 年長者" } },
    "A":  { th: "ก็คือความทุกข์ใจ อึดอัดใจ กลืนไม่เข้าคายไม่ออกถ้าสมมุติมีคนถามว่าจะประสบความสำเร็จมั้ย จะสำเร็จแต่ช้าหน่อย แต่ว่าตอนนี้ขาดบารมี ต้องทำบุญเสริมดวง",
            en: "Heartache and unease — stuck between a rock and a hard place. If asked whether you'll succeed: yes, but a little slowly, because right now you lack merit — make merit to strengthen your fortune.", zh: "内心痛苦、烦闷不安——进退两难。若问能否成功：可以，但会慢一些，因为你现在功德不足——多行善积德来增强运势吧。", ja: "心の痛みと息苦しさ。にっちもさっちもいかない状態です。成功するかと問われれば、少し遅れますが成功します。ただ今は徳が足りないので、功徳を積んで運気を高めましょう。",
            kw: { th: "ทุกข์ใจ • ทำบุญเสริมดวง", en: "Distress • Make merit", zh: "忧心 • 行善转运", ja: "苦悩 • 功徳を積む" } },
  },

  spades: {
    "7":  { th: "การเดินทางหรือคิดว่าจะมีเกณฑ์อยากเดินทางโยกย้ายหรือแปลว่าล่าช้าหรือมีการเปลี่ยนแปลง",
            en: "Travel, or thoughts of travelling or relocating. It can also mean delays or change.", zh: "出行，或有出行、搬迁的念头。也可能意味着延误或变化。", ja: "旅、または旅や引っ越しを考えていることです。遅れや変化を意味することもあります。",
            kw: { th: "โยกย้าย • ล่าช้า", en: "Relocation • Delay", zh: "迁移 • 延误", ja: "移動 • 遅れ" } },
    "8":  { th: "ข่าวสารที่รับมาจะทำให้ทุกข์ใจ หรือได้รับข่าวร้าย",
            en: "News you receive will trouble you, or you'll get bad news.", zh: "收到的消息会让你烦恼，或者会收到坏消息。", ja: "受け取る知らせに心を悩ませるか、悪い知らせが届きます。",
            kw: { th: "ข่าวร้าย", en: "Bad news", zh: "坏消息", ja: "悪い知らせ" } },
    "9":  { th: "มีเรื่องกลุ้มใจกับคนหรือคนที่รัก ถ้าช่วงนี้จะมีเรื่องเซนซิทีฟน้อยใจถ้าเป็นผัวเมียแฟนก็มีโอกาสทะเลาะกันหรือพูดจาไม่ฟังกันอีโก้ทำให้แยกจากกันหรือไม่เข้าใจกัน สุขภาพจะเกี่ยวกับศีรษะ เข่า ความดันโลหิต",
            en: "Worries with people or a loved one. A sensitive time — feelings get hurt easily. Couples or partners may quarrel or stop listening to each other; ego could drive you apart or cause misunderstanding. For health: the head, knees and blood pressure.", zh: "与他人或所爱之人之间有烦心事。这是敏感的时期——感情容易受伤。夫妻或伴侣可能争吵，或互不倾听；自尊心可能让你们分开或产生误会。健康方面：注意头部、膝盖和血压。", ja: "人や愛する人との悩みがあります。傷つきやすいデリケートな時期です。夫婦や恋人同士は口論したり、互いに耳を傾けなくなったりしがちで、エゴが二人を引き離したり誤解を生んだりするかもしれません。健康面では、頭・膝・血圧に注意しましょう。",
            kw: { th: "กลุ้มใจ • ทะเลาะ", en: "Worry • Quarrel", zh: "烦恼 • 争吵", ja: "悩み • 口論" } },
    "10": { th: "การเงิน ช่วงนี้มีเกณฑ์มีปัญหาเรื่องเงินการเงินติดขัดหรือเงินเข้าไม่เต็มที่อาจจะมีรายจ่ายมากกว่ารายรับถ้าจะขายทรัพย์หรือขายที่มีโอกาสได้ขายแต่จะขายได้ไม่ตามเป้า (ไพ่นี้มีเรื่องให้เสียเงิน)",
            en: "Money. Signs of money problems — cash is tight or doesn't come in fully, and spending may exceed income. If selling property or land, it may sell, but below your target. (This card brings expenses.)", zh: "财运。有财务问题的迹象——资金紧张或收入不足，支出可能超过收入。若要出售房产或土地，可能卖得出去，但达不到预期价格。（这张牌意味着破财。）", ja: "お金です。金銭トラブルの兆しがあり、資金繰りが苦しい、または収入が十分に入らず、支出が収入を上回るかもしれません。財産や土地を売るなら売れはしますが、目標額には届きません。（このカードは出費をもたらします。）",
            kw: { th: "การเงินติดขัด • เสียเงิน", en: "Tight money • Expenses", zh: "资金紧张 • 破财", ja: "金欠 • 出費" } },
    "J":  { th: "หมายถึงผู้ชายดำแดง ตัวใหญ่ ข้าราชการ ตำรวจ หรือคนเป็นสีเทานิดนึง ถ้าเป็นลูกน้อง ก็เป็นลูกน้องที่รักเจ้านาย แต่ว่าจะไม่ถูกกับเพื่อนร่วมงาน ถ้าติดต่องานต่างประเทศได้เป็นผู้ชายดำแดงก็แปลว่าเค้าต้องได้ผลประโยชน์",
            en: "A big man with dark, reddish skin — a civil servant, a police officer, or someone a little 'grey'. As a subordinate, loyal to the boss but at odds with co-workers. If dealing with work abroad and this man appears, he expects something in return.", zh: "皮肤黝黑泛红、身材高大的男性——公务员、警察，或有点“灰色”的人。若是下属，则忠于上司，但与同事不和。若在处理海外工作时出现此人，他期待得到回报。", ja: "赤黒い肌の大柄な男性。公務員、警察官、あるいは少し「グレー」な人です。部下なら上司には忠実ですが、同僚とは折り合いが悪いでしょう。海外との仕事でこの男性が現れたら、見返りを期待しています。",
            kw: { th: "ข้าราชการ • ผลประโยชน์", en: "Official • Self-interest", zh: "公职人员 • 图利", ja: "役人 • 見返り" } },
    "A":  { th: "เป้าหมาย แจ็คพอต สมใจ แต่ก็มีเกณฑ์ได้เนื้อคู่ถ้าใครถามความรักแล้วเปิดได้ก็มีโอกาสเจอในระยะอันใกล้นี้",
            en: "Your goal — a jackpot, wishes fulfilled. There are also signs of meeting your soulmate: if you asked about love and drew this card, you may meet them very soon.", zh: "你的目标——中大奖、心想事成。也有遇见命中注定之人的迹象：若你问的是爱情并抽到这张牌，很快就可能与对方相遇。", ja: "あなたの目標。大当たり、願いが叶うことです。運命の人に出会う兆しもあり、恋愛について尋ねてこのカードを引いたなら、ごく近いうちに出会えるかもしれません。",
            kw: { th: "แจ็คพอต • เนื้อคู่", en: "Jackpot • Soulmate", zh: "大奖 • 命中注定之人", ja: "大当たり • 運命の人" } },
    "Q":  { th: "แม่ เทพผู้หญิง เจรจาต่อรองช่วงนี้จะมีผู้ใหญ่ช่วยเหลือ แต่ก็จะมีศัตรูเป็นผู้หญิงผิวสองสีหรือผิวดำ ถ้าใครได้ใบนี้ถามว่าจะมีศัตรูมั้ย ก็จะมีศัตรูที่ไม่ชอบเราถ้าทำบุญให้ทำบุญกับผู้หญิงมีอายุหรือคนชราหรือแม่",
            en: "Mother, or a goddess. Elders will help you in negotiations now, but there is an enemy — a woman with tan or dark skin. Asked whether you have enemies: yes, someone dislikes you. To make merit, give to an older woman, an elderly person, or your mother.", zh: "母亲或女神。此时谈判会有长辈相助，但也有敌人——一位肤色小麦色或黝黑的女性。若问是否有敌人：有，有人不喜欢你。行善时，可以布施给年长的女性、老人或你的母亲。", ja: "母、または女神です。今の交渉では目上の人が助けてくれますが、小麦色か色黒の女性という敵もいます。敵がいるかと尋ねたなら、はい、あなたを嫌う人がいます。功徳を積むなら、年配の女性、お年寄り、またはお母さんに施しましょう。",
            kw: { th: "แม่ • ผู้ใหญ่ช่วย • ศัตรู", en: "Mother • Elder's help • Enemy", zh: "母亲 • 长辈相助 • 敌人", ja: "母 • 目上の助け • 敵" } },
    "K":  { th: "เป็นเจ้าของกิจการ เจ้านาย มียศศักดิ์ มีดาวบนบ่า",
            en: "A business owner or boss — a person of rank, with stars on the shoulder.", zh: "企业主或上司——有地位、肩上有星的人。", ja: "事業主または上司。肩に星を戴く、地位のある人です。",
            kw: { th: "เจ้าของกิจการ • ยศศักดิ์", en: "Owner • Rank", zh: "企业主 • 地位", ja: "事業主 • 地位" } },
  },

  hearts: {
    "7":  { th: "มีคนเดินทางมาหา จากที่เราจะไปจะมีคนมาหา หรือเราจะได้พบเจอคนจากทางไกลถ้าด้านความรักแล้วยังไม่มีจะมีโอกาสได้เจอคนที่ทำให้ใจหวั่นไหว ถ้ามีแฟนอยู่แล้วได้เลขใบนี้ช่วงนี้แฟนจะมีโอกาสคุยกับคนอื่นหรือมีบุคคลที่สามคุยกับเค้าทำให้ใจอ่อนหรือไขว้เขวแล้วมีเกณฑ์โยกย้ายที่อยู่ ถ้ามีคนถามย้ายที่อยู่ดีมั้ยได้ไพ่นี้ ย้ายได้เลย",
            en: "Someone travels to see you — instead of you going, they come to you — or you'll meet someone from far away. In love, if single, you may meet someone who stirs your heart; if already taken, your partner may talk with someone else, or a third person may talk to them and make them waver. There are also signs of moving house — if asked whether to move, this card says go ahead.", zh: "有人远道而来看你——不是你去找对方，而是对方来找你——或者你会遇见来自远方的人。感情方面，若单身，可能会遇见让你心动的人；若已有伴侣，对方可能与别人聊天，或有第三者接近而使其动摇。也有搬家的迹象——若问是否该搬家，这张牌说放心去搬。", ja: "誰かがあなたに会いにやって来ます。あなたが出向くのではなく、相手が来てくれるか、遠くから来た人に出会うでしょう。恋愛では、独身なら心をときめかせる人に出会うかもしれません。恋人がいるなら、相手が他の誰かと話したり、第三者が近づいて相手の心を揺らしたりするかもしれません。引っ越しの兆しもあり、引っ越すべきか尋ねたなら、このカードは「進んでよい」と告げています。",
            kw: { th: "มีคนมาหา • ย้ายที่อยู่", en: "A visitor • Moving", zh: "有人来访 • 搬家", ja: "来訪者 • 引っ越し" } },
    "8":  { th: "อยากทำอาชีพใหม่ อยากได้รายได้เพิ่มแต่การเจรจาต่อรองมีเสน่ห์ในการพูดต้องพูดเพราะๆใจเย็นๆถ้าได้ลาภจะได้ลาภเป็นของฝากหรือของสวยงาม",
            en: "You want a new career and more income. Your words are charming in negotiation — speak sweetly and stay calm. Any luck will come as a gift or something beautiful.", zh: "你想要新的职业和更多收入。谈判时你的言辞很有魅力——说话要温和动听、保持冷静。若有好运，会以礼物或美丽的东西的形式到来。", ja: "新しい仕事やもっと多くの収入を望んでいます。交渉ではあなたの言葉に魅力があります。優しく、落ち着いて話しましょう。幸運は贈り物や美しいものという形で訪れます。",
            kw: { th: "อาชีพใหม่ • เสน่ห์การพูด", en: "New career • Charm", zh: "新职业 • 口才魅力", ja: "新しい仕事 • 話の魅力" } },
    "9":  { th: "มีคนอุปถัมภ์หรือจะได้เจอคนรู้จักหรืออาจได้รับของขวัญเป็นของฝากเป็นของใช้",
            en: "A patron, or meeting someone you know — you may receive a gift, a souvenir, or something useful.", zh: "贵人相助，或遇见熟人——你可能会收到礼物、纪念品或实用的东西。", ja: "後ろ盾となる人、または知り合いとの再会です。贈り物やお土産、役に立つ品を受け取るかもしれません。",
            kw: { th: "ผู้อุปถัมภ์ • ของขวัญ", en: "Patron • Gift", zh: "贵人 • 礼物", ja: "後ろ盾 • 贈り物" } },
    "10": { th: "การเงินได้มากกว่าเสีย",
            en: "Money: you gain more than you lose.", zh: "财运：得大于失。", ja: "お金：失うより得るものの方が多いです。",
            kw: { th: "ได้มากกว่าเสีย", en: "Gain over loss", zh: "得大于失", ja: "損より得" } },
    "A":  { th: "เป้าหมายหรือความตั้งใจแปลว่าสิ่งที่คิดไว้ถ้าไม่เปลี่ยนใจจะมีโอกาสได้ช้าหน่อยแต่ได้แต่ถ้ามีเสน่ห์มั้ยถ้าได้ไพ่ใบนี้มีเสน่ห์ถ้าวันไหนจะไปเจรจาให้ไปวันที่ถูกกับวันเกิดตัวเอง",
            en: "A goal or intention — what you have in mind will come true if you don't change your mind; a little slow, but it will. Asked about charm: yes, you're charming. On a day you go to negotiate, pick a day that suits your birth day.", zh: "目标或心愿——只要不改变心意，你心中所想终会实现；虽然慢一些，但一定会成。若问是否有魅力：有，你很有魅力。去谈判的那天，请选择与你出生星期相合的日子。", ja: "目標や意志です。心変わりしなければ、思い描いていることは少し遅れても必ず叶います。魅力について尋ねたなら、はい、あなたは魅力的です。交渉に出かける日は、自分の生まれた曜日と相性のよい日を選びましょう。",
            kw: { th: "ความตั้งใจ • เสน่ห์", en: "Intention • Charm", zh: "心愿 • 魅力", ja: "意志 • 魅力" } },
    "Q":  { th: "ผู้หญิงขาวอวบ แปลว่าเถ้าแก่เนี้ย เจ้านายหรือแม่แปลว่าช่วงนี้ถ้าถามสุขภาพญาติผู้ใหญ่ก็แปลว่าสุขภาพแข็งแรงอยู่แต่ก็จะมีโรคประจำตัวนิดนึงถ้าดีลงานกับลูกค้าถ้าเจอผู้หญิงขาวให้ดีลกับคนนี้ได้เลยเค้าจะช่วยเหลือซัพพอร์ตงาน",
            en: "A fair-skinned, plump woman — a business owner's wife, a boss, or your mother. Asked about an elder relative's health: still strong, with a minor chronic condition. In a client deal, if you meet a fair-skinned woman, deal with her — she'll help and support your work.", zh: "皮肤白皙、身材丰腴的女性——老板娘、上司或你的母亲。若问长辈亲属的健康：身体仍然硬朗，但有一点小慢性病。与客户洽谈时，若遇到一位皮肤白皙的女性，就和她合作吧——她会帮助并支持你的工作。", ja: "色白でふくよかな女性。経営者の奥さん、上司、またはお母さんです。年長の親族の健康について尋ねたなら、まだ元気ですが軽い持病があります。顧客との取引で色白の女性に出会ったら、その人と取引しましょう。あなたの仕事を助け、支えてくれます。",
            kw: { th: "เถ้าแก่เนี้ย • ช่วยซัพพอร์ต", en: "Lady boss • Support", zh: "老板娘 • 支持", ja: "女将 • サポート" } },
    "J":  { th: "ศาสนาอื่น ผู้ชายขาวอวบตัวใหญ่สันทัด การเดินทาง มีโอกาสได้ร่วมงานกับคนต่างชาติต่างถิ่นต่างศาสนา",
            en: "Another religion; a fair-skinned, plump, sturdily built man; travel. A chance to work with people of other nationalities, regions or faiths.", zh: "其他宗教；皮肤白皙、体态丰腴健壮的男性；出行。有机会与不同国籍、地区或信仰的人共事。", ja: "別の宗教。色白でふくよかな、がっしりした体格の男性。旅。異なる国籍・地域・信仰の人々と一緒に働くチャンスがあります。",
            kw: { th: "ต่างชาติ • การเดินทาง", en: "Foreigners • Travel", zh: "外国人 • 出行", ja: "外国人 • 旅" } },
    "K":  { th: "เถ้าแก่ เจ้านาย พี่ชาย มีญาติผู้ใหญ่ผิวขาวสันทัดไม่สบาย หรือให้ลาภ",
            en: "A business owner, a boss, or an older brother. A fair-skinned, medium-built elder relative is unwell — or will bring you good fortune.", zh: "老板、上司或哥哥。一位皮肤白皙、中等身材的长辈亲属身体不适——或会为你带来好运。", ja: "経営者、上司、または兄です。色白で中肉中背の年長の親族が体調を崩しているか、あるいはあなたに幸運をもたらしてくれます。",
            kw: { th: "เถ้าแก่ • ญาติผู้ใหญ่", en: "Boss • Elder relative", zh: "老板 • 长辈亲属", ja: "経営者 • 年長の親族" } },
  },
};

const RANK_TH = { "A": "เอซ", "7": "7", "8": "8", "9": "9", "10": "10", "J": "แจ็ค", "Q": "แหม่ม", "K": "คิง" };
const RANK_EN = { "A": "Ace", "7": "7", "8": "8", "9": "9", "10": "10", "J": "Jack", "Q": "Queen", "K": "King" };
const RANK_ZH = { "A": "A", "7": "7", "8": "8", "9": "9", "10": "10", "J": "J", "Q": "Q", "K": "K" };
const RANK_JA = { "A": "エース", "7": "7", "8": "8", "9": "9", "10": "10", "J": "ジャック", "Q": "クイーン", "K": "キング" };
const KEPT_RANKS = ["A", "7", "8", "9", "10", "J", "Q", "K"];

// ตัวอักษรดอกไพ่สำหรับชื่อไฟล์รูป (10 ใช้รหัส "0")
const SUIT_LETTER = { hearts: "H", diamonds: "D", clubs: "C", spades: "S" };

// สร้างสำรับ 32 ใบจากดอก × แต้ม
export const POKER_DECK = [];
SUITS.forEach((s) => {
  KEPT_RANKS.forEach((r) => {
    const m = POKER_MEANINGS[s.key][r];
    const code = (r === "10" ? "0" : r) + SUIT_LETTER[s.key];
    POKER_DECK.push({
      type: "poker",
      suit: s.key,
      rank: r,
      symbol: s.symbol,
      color: s.color,
      img: `/assets/poker/${code}.png`,   // รูปไพ่จริง
      name: { en: `${RANK_EN[r]} of ${s.en}`, th: `${RANK_TH[r]}${s.th}`, zh: `${s.zh}${RANK_ZH[r]}`, ja: `${s.ja}の${RANK_JA[r]}` },
      up: { th: m.th, en: m.en, zh: m.zh, ja: m.ja },         // ความหมาย (ไพ่ป๊อกไม่มีกลับหัว)
      kw: m.kw,
    });
  });
});

// โจ๊กเกอร์ 2 ใบ — X1.png ตัวอักษรสีดำ / X2.png ตัวอักษรสีแดง
POKER_DECK.push({
  type: "poker", rank: "★", symbol: "🃏", color: "joker",
  img: "/assets/poker/X1.png",
  name: { en: "Black Joker", th: "โจ๊กเกอร์ดำ", zh: "黑小丑", ja: "ブラックジョーカー" },
  up: { th: "วิญญาณ โรงศพ สถานที่อัปมงคล ใครได้ไพ่ใบนี้จะมีเรื่องทุกข์ใจมีญาติผู้ใหญ่ป่วยหรือมีโรคประจำตัวที่ร้ายแรงถ้าเป็นก็ทำบุญโลงศพ ไม่ควรไปงานศพ",
        en: "Spirits, a funeral hall, an inauspicious place. Whoever draws this card will have sorrow — an elder relative falls ill, or there is a serious chronic illness. If so, make merit by donating a coffin, and avoid attending funerals.", zh: "灵魂、灵堂、不吉利的地方。抽到这张牌的人会有伤心事——长辈亲属生病，或有严重的慢性病。若是如此，可捐赠棺木行善积德，并避免参加葬礼。", ja: "霊、葬儀場、縁起の悪い場所。このカードを引いた人には心痛む出来事があり、年長の親族が病に倒れるか、重い持病があります。その場合は棺を寄進して功徳を積み、葬儀への参列は控えましょう。" },
  kw: { th: "อัปมงคล • ญาติผู้ใหญ่ป่วย", en: "Ill omen • Elder unwell", zh: "不祥 • 长辈生病", ja: "凶兆 • 年長者の病" },
});
POKER_DECK.push({
  type: "poker", rank: "☆", symbol: "🃏", color: "joker",
  img: "/assets/poker/X2.png",
  name: { en: "Red Joker", th: "โจ๊กเกอร์แดง", zh: "红小丑", ja: "レッドジョーカー" },
  up: { th: "แจ็คพอต อาคาร โรงงาน มีโอกาสได้เงิน2ทางหรือว่ามีบ้าน2หลังในบริเวณเดียวกัน การเงินช่วงนี้จะมีคนมาช่วยเหลือ แต่ห้ามเซ็นค้ำให้ใครไม่งั้นได้ใช้หนี้แทนเค้า",
        en: "A jackpot, buildings, a factory. A chance of income from two sources, or two houses on the same plot. Someone will help you with money now — but never co-sign a loan for anyone, or you'll end up paying their debt.", zh: "大奖、建筑、工厂。有两份收入来源的机会，或在同一块地上拥有两栋房子。此时会有人在钱财上帮助你——但千万不要为任何人做贷款担保，否则你将替对方还债。", ja: "大当たり、建物、工場。二つの収入源を得るチャンス、または同じ敷地に二軒の家を持つことを意味します。今はお金の面で助けてくれる人が現れますが、誰の保証人にも決してならないでください。さもないと、その人の借金を肩代わりすることになります。" },
  kw: { th: "แจ็คพอต • เงิน 2 ทาง", en: "Jackpot • Two incomes", zh: "大奖 • 两份收入", ja: "大当たり • 二つの収入" },
});
