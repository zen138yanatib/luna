/* =====================================================================
   legalText.js — ข้อกำหนดการใช้งาน + นโยบายความเป็นส่วนตัว (Lab 13)
   ---------------------------------------------------------------------
   ⚠ เป็น "ร่างตั้งต้น" ให้ตรงกับสิ่งที่ระบบทำจริงในโค้ด — ก่อนเปิดใช้จริง
     ต้องให้ผู้เชี่ยวชาญกฎหมาย (PDPA / คุ้มครองผู้บริโภค / พาณิชย์อิเล็กทรอนิกส์) ตรวจ
     และใส่ชื่อ/ที่อยู่ผู้ประกอบการ ช่องทางติดต่อ DPO ให้ครบ
   เวอร์ชันต้องตรงกับ TERMS_VERSION / PRIVACY_VERSION ใน backend/src/routes/privacy.js
   ===================================================================== */

import { withLangs } from "./i18n";

export const LEGAL_VERSION = "2026-12-12";

export const LEGAL_TEXT = {
  th: {
    privacy: {
      title: "นโยบายความเป็นส่วนตัว",
      sections: [
        ["ข้อมูลที่เราเก็บ", "ชื่อ อีเมล รหัสผ่าน (เก็บแบบเข้ารหัสทางเดียว) ภาษาที่ใช้ ประวัติการดูดวง ยอดโทเคนและประวัติการเงิน คำสั่งซื้อ ที่อยู่จัดส่ง เบอร์โทร รีวิว คำขอคืนสินค้า ข้อพิพาท และสำหรับผู้ขาย: ข้อมูลร้านและบัญชีธนาคารที่ใช้รับเงิน"],
        ["เราใช้ข้อมูลเพื่อ", "ให้บริการดูดวงและตลาดตามสัญญา (ยืนยันตัวตน จัดส่งสินค้า ชำระเงิน คืนเงิน แก้ข้อพิพาท) ป้องกันการทุจริต ปฏิบัติตามกฎหมายบัญชีและภาษี และส่งข่าวสารการตลาด เฉพาะเมื่อคุณให้ความยินยอม"],
        ["การเปิดเผยข้อมูล", "ผู้ขายจะเห็นชื่อ เบอร์โทร และที่อยู่จัดส่งของคำสั่งซื้อที่ซื้อจากร้านนั้นเท่านั้น ข้อมูลการชำระเงินส่งให้ผู้ให้บริการรับชำระเงิน คำถามที่คุณส่งให้ผู้ช่วย AI ส่งไปประมวลผลที่ผู้ให้บริการ AI เราไม่ขายข้อมูลของคุณ"],
        ["ระยะเวลาเก็บ", "เก็บตลอดที่บัญชียังใช้งาน เมื่อคุณลบบัญชี เราลบชื่อ รหัสผ่าน ที่อยู่ และข้อมูลติดต่อทันที ส่วนประวัติการเงินและคำสั่งซื้อจะเก็บต่อในรูปแบบที่ระบุตัวตนไม่ได้ ตามระยะเวลาที่กฎหมายบัญชีและภาษีกำหนด"],
        ["สิทธิ์ของคุณ", "ขอดาวน์โหลดสำเนาข้อมูล แก้ไขข้อมูล ถอนความยินยอมการตลาด และขอลบบัญชีได้ด้วยตัวเองที่หน้าตั้งค่า หรือติดต่อเรา และมีสิทธิ์ร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล"],
        ["สถิติการใช้งาน", "เรานับการใช้งานแบบรวมยอดรายวันเท่านั้น (เช่น วันนี้มีการเปิดหมวดไพ่กี่ครั้ง) โดยเก็บแค่ชื่อการใช้งาน วัน ภาษา และชนิดอุปกรณ์ (มือถือ/แท็บเล็ต/คอมพิวเตอร์) ไม่เก็บชื่อ อีเมล IP หรือข้อมูลใดที่ระบุตัวคุณได้ หากเบราว์เซอร์ของคุณเปิด Do Not Track หรือ Global Privacy Control เราจะไม่นับเลย"],
        ["ความปลอดภัย", "รหัสผ่านถูกแฮช การเชื่อมต่อควรใช้ HTTPS ทุกการเคลื่อนไหวทางการเงินมีบันทึกตรวจสอบย้อนหลัง"],
        ["เข้าสู่ระบบด้วย LINE / Google / Facebook", "หากคุณเลือกเข้าสู่ระบบด้วยบัญชีเหล่านี้ เราได้รับรหัสผู้ใช้ของบริการนั้น ชื่อที่แสดง และอีเมล (ถ้าคุณอนุญาตและบริการยืนยันแล้ว) เพื่อใช้ยืนยันตัวตนเท่านั้น เราไม่ได้รับรหัสผ่านของบริการนั้น และคุณยกเลิกการเชื่อมได้ที่หน้าตั้งค่า"],
        ["ประวัติการดูดวงและบันทึก", "ผลการดูดวงที่คุณเปิด (ไพ่ที่ได้ วันเกิด เบอร์โทรที่วิเคราะห์ คำทำนาย AI) และบันทึกส่วนตัว จะเก็บไว้ในบัญชีของคุณเพื่อให้ย้อนดูได้ (สูงสุด 1,000 รายการ) คุณลบทีละรายการหรือทั้งหมดได้ตลอดเวลา"],
        ["แชทกับ Selene และความจำ", "ข้อความแชทถูกส่งไปประมวลผลที่ผู้ให้บริการ AI และเก็บในบัญชีของคุณ หากเปิด \"ความจำ\" ระบบจะสรุปเรื่องที่คุณเล่าไว้สั้น ๆ (เช่น ชื่อเล่น เป้าหมาย) เพื่อใช้ในบทสนทนาครั้งต่อไป โดยจะไม่เก็บข้อมูลสุขภาพ เลขประจำตัว หรือข้อมูลการเงิน คุณปิดความจำ ลบทีละเรื่อง หรือลบทั้งหมดได้เอง"],
        ["การแจ้งเตือน", "หากคุณเปิดการแจ้งเตือน เราเก็บที่อยู่สำหรับส่งแจ้งเตือนของเบราว์เซอร์ ภาษา เขตเวลา และการตั้งค่าที่คุณเลือก ปิดได้ที่หน้าตั้งค่า และจะถูกลบเมื่อคุณลบบัญชี"],
        ["สมาชิกและการชวนเพื่อน", "เราเก็บสถานะสมาชิกและประวัติการชำระเงิน สำหรับการชวนเพื่อน ผู้ชวนจะเห็นอีเมลของเพื่อนแบบปิดบางส่วนเท่านั้น และเพื่อกันการโกง เราตรวจว่าบัญชีมาจากเครือข่ายเดียวกันหรือไม่ด้วยค่าที่แปลงทางเดียว (ไม่เก็บ IP ใหม่)"],
        ["รีวิวสินค้า", "รีวิว คะแนน รูป และคำตอบของร้านจะแสดงต่อสาธารณะ โดยแสดงชื่อของคุณแบบปิดบางส่วนเท่านั้น และไม่แสดงอีเมล"],
      ],
    },
    terms: {
      title: "ข้อกำหนดการใช้งาน",
      sections: [
        ["บริการ", "การดูดวงและคำทำนายจาก AI มีไว้เพื่อความบันเทิงและเป็นแรงบันดาลใจเท่านั้น ไม่ใช่คำแนะนำทางการแพทย์ กฎหมาย หรือการเงิน"],
        ["โทเคน", "โทเคนใช้แลกบริการและซื้อสินค้าในระบบนี้เท่านั้น การเติมโทเคนที่ชำระเงินสำเร็จแล้วไม่สามารถขอคืนเป็นเงินสดได้ เว้นแต่กฎหมายกำหนด"],
        ["การซื้อขายในตลาด", "เงินของผู้ซื้อถูกพักไว้จนกว่าจะยืนยันรับสินค้า (หรือครบ 7 วันหลังร้านแจ้งส่งมอบ) ผู้ซื้อขอคืนสินค้า/คืนเงินได้ก่อนยืนยันรับ ร้านต้องตอบภายใน 3 วัน หากตกลงกันไม่ได้สามารถเปิดข้อพิพาทให้ทีมงานตัดสิน"],
        ["ผู้ขาย", "ผู้ขายต้องลงข้อมูลสินค้าตามจริง ห้ามอ้างผลลัพธ์ที่รับประกันไม่ได้ (เช่น รวยแน่ หายป่วยแน่) ห้ามขายของผิดกฎหมาย แพลตฟอร์มหักค่าธรรมเนียมจากยอดขายสินค้าที่สำเร็จ และมีสิทธิ์ระงับร้านที่ฝ่าฝืน"],
        ["บัญชีผู้ใช้", "คุณต้องรักษารหัสผ่านเป็นความลับ ห้ามใช้บัญชีของผู้อื่น เราอาจระงับบัญชีที่ใช้งานผิดวัตถุประสงค์"],
        ["สมาชิก Selene Plus", "สมาชิกมีอายุตามแพ็กเกจที่ซื้อ (30 หรือ 365 วัน) ไม่ต่ออายุอัตโนมัติ ต่ออายุแล้วเวลาจะต่อจากวันหมดอายุเดิม สิทธิพิเศษเป็นไปตามที่แสดงในแอป ณ เวลาที่ซื้อ"],
        ["การชวนเพื่อน", "รางวัลจะได้เมื่อเพื่อนยืนยันอีเมลและชำระเงินครั้งแรก จำกัดจำนวนต่อเดือน ห้ามสร้างบัญชีปลอมหรือชวนตัวเอง เราอาจเรียกคืนรางวัลที่ได้จากการทุจริต"],
        ["รีวิว", "รีวิวได้เฉพาะสินค้าที่ซื้อและได้รับแล้ว ต้องเป็นความจริง ห้ามใช้คำหยาบ ข้อมูลส่วนตัวของผู้อื่น หรือโฆษณา ทีมงานอาจซ่อนรีวิวที่ฝ่าฝืน"],
      ],
    },
    close: "ปิด",
    draftNote: "ร่างเพื่อการทดสอบ — ต้องให้ผู้เชี่ยวชาญกฎหมายตรวจก่อนเปิดใช้จริง",
    version: "ฉบับวันที่",
  },
  en: {
    privacy: {
      title: "Privacy Policy",
      sections: [
        ["What we collect", "Name, email, password (one-way hashed), language, reading history, token balance and financial history, orders, shipping addresses, phone number, reviews, returns, disputes — and for sellers: shop details and the bank account used for payouts."],
        ["Why we use it", "To provide readings and the marketplace (sign-in, shipping, payments, refunds, disputes), to prevent fraud, to meet accounting and tax law, and to send marketing only if you consent."],
        ["Who sees it", "Sellers see only the name, phone and shipping address of orders placed with their shop. Payment details go to our payment provider. Questions you send to the AI assistant are processed by our AI provider. We never sell your data."],
        ["How long we keep it", "While your account is active. When you delete your account we immediately remove your name, password, addresses and contact details; financial and order records are kept in de-identified form for the period required by accounting and tax law."],
        ["Your rights", "Download a copy of your data, correct it, withdraw marketing consent, and delete your account yourself in Settings — or contact us. You may also complain to the Personal Data Protection Committee."],
        ["Usage statistics", "We only count usage as daily totals (for example, how many times the tarot section was opened today). We keep just the event name, the day, the language and the device type (phone, tablet or computer) — never your name, email, IP address or anything that identifies you. If your browser sends Do Not Track or Global Privacy Control, we do not count anything."],
        ["Security", "Passwords are hashed, connections should use HTTPS, and every money movement is recorded in an audit trail."],
        ["Sign in with LINE / Google / Facebook", "If you sign in with one of these accounts, we receive that service's user ID, your display name and your email (if you allow it and the service has verified it), used only to identify you. We never receive your password for that service, and you can unlink it in Settings."],
        ["Reading history and notes", "Readings you open (cards drawn, birth date, phone number analysed, AI interpretations) and your private notes are kept in your account so you can look back (up to 1,000 entries). You can delete one or all at any time."],
        ["Chatting with Selene and memory", "Chat messages are processed by our AI provider and stored in your account. If \"memory\" is on, short notes about what you shared (such as a nickname or goals) are kept for future conversations. Health details, ID numbers and financial data are not kept. You can turn memory off, delete single items or forget everything."],
        ["Notifications", "If you turn on notifications, we store your browser's push address, language, time zone and your chosen settings. Turn them off in Settings; they are deleted with your account."],
        ["Membership and referrals", "We keep your membership status and payment history. For referrals, the inviter only sees a partly hidden email of the friend. To prevent abuse we check whether accounts come from the same network using a one-way hash (no new IP addresses are stored)."],
        ["Product reviews", "Reviews, ratings, photos and shop replies are public. Your name is shown partly hidden and your email is never shown."],
      ],
    },
    terms: {
      title: "Terms of Use",
      sections: [
        ["The service", "Readings and AI interpretations are for entertainment and inspiration only — not medical, legal or financial advice."],
        ["Tokens", "Tokens can only be used for services and products in this app. Completed top-ups are not refundable as cash unless required by law."],
        ["Marketplace", "Buyer payments are held until the buyer confirms receipt (or 7 days after the shop marks the order delivered). Buyers can request a return/refund before confirming; shops must respond within 3 days; unresolved cases can be escalated to a dispute decided by our team."],
        ["Sellers", "Sellers must describe items truthfully, must not promise guaranteed outcomes (wealth, healing…), and must not sell illegal goods. The platform takes a fee from completed sales and may suspend shops that break the rules."],
        ["Your account", "Keep your password secret and don't use someone else's account. We may suspend accounts that misuse the service."],
        ["Selene Plus membership", "Membership lasts for the period you bought (30 or 365 days) and does not renew automatically. Renewing adds time after the current expiry. Benefits are as shown in the app at the time of purchase."],
        ["Referrals", "Rewards are given after your friend verifies their email and makes a first purchase, with a monthly limit. Fake accounts and self-referrals are not allowed; rewards obtained by abuse may be taken back."],
        ["Reviews", "You can review only products you bought and received. Reviews must be truthful, with no abuse, other people's personal data or advertising. We may hide reviews that break these rules."],
      ],
    },
    close: "Close",
    draftNote: "Draft for testing — have it reviewed by a lawyer before going live",
    version: "Version",
  },
  zh: {
    privacy: {
      title: "隐私政策",
      sections: [
        ["我们收集的信息", "姓名、电子邮箱、密码（经单向哈希处理）、使用语言、占卜记录、代币余额及财务记录、订单、收货地址、电话号码、评价、退货、争议——对于卖家，还包括店铺信息及用于收款的银行账户。"],
        ["我们使用信息的目的", "为提供占卜服务及市场服务（登录、配送、支付、退款、争议处理）、防范欺诈、遵守会计与税务法律，以及仅在您同意的情况下发送营销信息。"],
        ["信息的披露对象", "卖家仅能查看在其店铺下单的订单所对应的姓名、电话及收货地址。支付信息将提供给我们的支付服务商。您向 AI 助手提交的问题由我们的 AI 服务商处理。我们绝不出售您的数据。"],
        ["信息的保存期限", "在您的账户有效期间内保存。您删除账户后，我们将立即删除您的姓名、密码、地址及联系方式；财务及订单记录将以去标识化形式，按会计与税务法律规定的期限继续保存。"],
        ["您的权利", "您可以在“设置”中自行下载数据副本、更正数据、撤回营销同意以及删除账户，或与我们联系。您亦有权向个人数据保护委员会提出投诉。"],
        ["使用统计", "我们只按天统计使用总量（例如今天塔罗板块被打开了多少次），仅记录事件名称、日期、语言和设备类型（手机、平板或电脑），绝不记录你的姓名、邮箱、IP 地址或任何可识别你身份的信息。如果你的浏览器开启了“请勿跟踪”或“全球隐私控制”，我们将完全不进行统计。"],
        ["安全", "密码经过哈希处理，连接应使用 HTTPS，每一笔资金变动均记录于审计日志中。"],
        ["使用 LINE / Google / Facebook 登录", "如果您使用这些账号登录，我们会收到该服务的用户 ID、显示名称和电子邮箱（在您允许且该服务已验证的情况下），仅用于识别您的身份。我们不会获得您在该服务的密码，您可以在设置中解除绑定。"],
        ["占卜记录与笔记", "您打开的占卜结果（抽到的牌、生日、分析的手机号码、AI 解读）和您的私人笔记会保存在您的账户中以便回顾（最多 1,000 条）。您可以随时删除单条或全部。"],
        ["与 Selene 聊天及记忆", "聊天消息会由我们的 AI 服务商处理并保存在您的账户中。若开启“记忆”，系统会简短记录您分享的内容（如昵称、目标），用于之后的对话。不会保存健康信息、证件号码或财务信息。您可以关闭记忆、逐条删除或全部清除。"],
        ["通知", "如果您开启通知，我们会保存浏览器的推送地址、语言、时区和您选择的设置。可在设置中关闭，删除账户时一并删除。"],
        ["会员与邀请好友", "我们保存您的会员状态和付款记录。邀请好友时，邀请人只能看到好友部分隐藏的邮箱。为防止作弊，我们使用单向哈希值检查账户是否来自同一网络（不保存新的 IP 地址）。"],
        ["商品评价", "评价、评分、图片和店铺回复会公开显示。您的名字仅部分显示，邮箱永远不会显示。"],
      ],
    },
    terms: {
      title: "使用条款",
      sections: [
        ["服务", "占卜及 AI 解读仅供娱乐和启发之用，不构成医疗、法律或财务建议。"],
        ["代币", "代币仅可用于本应用内的服务和商品。已完成的充值不可兑换为现金退款，法律另有规定的除外。"],
        ["市场交易", "买家的付款将被暂时保管，直至买家确认收货（或店铺标记已送达后满 7 天）。买家可在确认收货前申请退货/退款；店铺须在 3 天内回复；未能解决的情况可升级为争议，由我们的团队裁定。"],
        ["卖家", "卖家须如实描述商品，不得承诺无法保证的结果（如致富、治愈等），不得销售违法商品。平台将从已完成的销售中收取费用，并有权暂停违反规则的店铺。"],
        ["您的账户", "请妥善保管您的密码，不得使用他人的账户。对于滥用服务的账户，我们可能予以停用。"],
        ["Selene Plus 会员", "会员有效期为所购买的期限（30 或 365 天），不会自动续费。续费后时间从当前到期日起累加。会员权益以购买时应用内显示为准。"],
        ["邀请好友", "好友验证邮箱并完成首次付款后才会发放奖励，每月有上限。禁止注册虚假账户或邀请自己，以作弊方式获得的奖励可能会被收回。"],
        ["评价", "只能评价已购买并收到的商品。评价须真实，不得含有辱骂、他人个人信息或广告。违反规定的评价可能会被隐藏。"],
      ],
    },
    close: "关闭",
    draftNote: "测试用草案——正式上线前须经律师审核",
    version: "版本",
  },
  ja: {
    privacy: {
      title: "プライバシーポリシー",
      sections: [
        ["収集する情報", "氏名、メールアドレス、パスワード（一方向ハッシュ化）、使用言語、占い履歴、トークン残高および取引履歴、注文、配送先住所、電話番号、レビュー、返品、紛争に関する情報、ならびに出品者については店舗情報および売上の受取りに使用する銀行口座です。"],
        ["利用目的", "占いおよびマーケットプレイスの提供（ログイン、配送、決済、返金、紛争対応）、不正の防止、会計・税務法令の遵守、ならびにお客様の同意がある場合に限りマーケティング情報をお送りするために利用します。"],
        ["情報の開示先", "出品者が閲覧できるのは、その店舗で行われた注文の氏名、電話番号および配送先住所のみです。決済情報は当社の決済代行会社に提供されます。AI アシスタントに送信されたご質問は、当社の AI サービス提供者によって処理されます。当社がお客様のデータを販売することは一切ありません。"],
        ["保存期間", "アカウントが有効である間保存します。アカウントを削除された場合、氏名、パスワード、住所および連絡先情報を直ちに削除します。取引および注文の記録は、会計・税務法令で定められた期間、個人を識別できない形で保存します。"],
        ["お客様の権利", "設定画面から、ご自身でデータのコピーのダウンロード、データの訂正、マーケティングへの同意の撤回、およびアカウントの削除を行うことができます。また、当社へお問い合わせいただくことも可能です。個人データ保護委員会に苦情を申し立てることもできます。"],
        ["利用統計", "利用状況は日ごとの合計としてのみ集計します（例：今日タロットのセクションが何回開かれたか）。記録するのはイベント名、日付、言語、端末の種類（スマートフォン・タブレット・パソコン）だけで、お名前、メールアドレス、IP アドレスなど個人を特定できる情報は一切記録しません。ブラウザで Do Not Track またはグローバル・プライバシー・コントロールが有効な場合は、まったく集計しません。"],
        ["セキュリティ", "パスワードはハッシュ化され、通信には HTTPS を使用すべきものとし、すべての資金の移動は監査ログに記録されます。"],
        ["LINE / Google / Facebook でのログイン", "これらのアカウントでログインすると、そのサービスのユーザー ID、表示名、メールアドレス（許可され、サービス側で確認済みの場合）を受け取り、本人確認のためだけに使います。そのサービスのパスワードを受け取ることはなく、設定から連携を解除できます。"],
        ["占い履歴とメモ", "開いた占い結果（引いたカード、生年月日、分析した電話番号、AI の解釈）と個人メモは、あとで見返せるようアカウントに保存されます（最大 1,000 件）。1 件ずつ、またはすべていつでも削除できます。"],
        ["Selene とのチャットと記憶", "チャットのメッセージは AI 事業者で処理され、アカウントに保存されます。「記憶」がオンの場合、話した内容（ニックネームや目標など）を短くまとめて次回以降の会話に使います。健康情報、身分証番号、金融情報は保存しません。記憶をオフにしたり、1 件ずつ削除したり、すべて消去したりできます。"],
        ["通知", "通知をオンにすると、ブラウザのプッシュ宛先、言語、タイムゾーン、選んだ設定を保存します。設定からオフにでき、アカウント削除時に削除されます。"],
        ["会員と友だち招待", "会員状態と支払い履歴を保存します。友だち招待では、招待した人には友だちのメールアドレスが一部伏せた形でのみ表示されます。不正防止のため、一方向ハッシュ値で同じネットワークからのアカウントかを確認します（新たに IP アドレスは保存しません）。"],
        ["商品レビュー", "レビュー、評価、写真、ショップの返信は公開されます。お名前は一部伏せて表示され、メールアドレスは表示されません。"],
      ],
    },
    terms: {
      title: "利用規約",
      sections: [
        ["本サービス", "占いおよび AI による解釈は娯楽およびインスピレーションを目的としたものであり、医療、法律または財務に関する助言ではありません。"],
        ["トークン", "トークンは本アプリ内のサービスおよび商品にのみ使用できます。完了したチャージは、法令で定められている場合を除き、現金での払い戻しはできません。"],
        ["マーケットプレイス", "購入者の支払いは、購入者が受取りを確認するまで（または店舗が配達済みとしてから 7 日が経過するまで）保留されます。購入者は受取り確認前に返品・返金を申請でき、店舗は 3 日以内に回答しなければなりません。解決しない場合は紛争として申し立てることができ、当社チームが判断します。"],
        ["出品者", "出品者は商品を正確に説明しなければならず、保証できない結果（富、病気の回復など）を約束してはならず、違法な商品を販売してはなりません。プラットフォームは成立した売上から手数料を差し引き、規則に違反した店舗を停止することがあります。"],
        ["アカウント", "パスワードは秘密に保ち、他人のアカウントを使用しないでください。当社は、本サービスを不正に利用したアカウントを停止することがあります。"],
        ["Selene Plus 会員", "会員期間は購入したプラン（30 日または 365 日）で、自動更新はされません。更新すると現在の有効期限の後に期間が加算されます。特典は購入時にアプリで表示された内容に従います。"],
        ["友だち招待", "特典は友だちがメールアドレスを確認し、初回の支払いを完了した後に付与され、月ごとの上限があります。架空のアカウント作成や自分自身の招待は禁止で、不正に得た特典は取り消すことがあります。"],
        ["レビュー", "購入して受け取った商品のみレビューできます。内容は事実に基づき、暴言、他人の個人情報、広告を含めないでください。規約違反のレビューは非表示にすることがあります。"],
      ],
    },
    close: "閉じる",
    draftNote: "テスト用の草案です。正式公開前に弁護士の確認を受けてください",
    version: "版",
  },
};

// เติมภาษาจีน/ญี่ปุ่น (คีย์ที่ยังไม่แปลใช้ภาษาอังกฤษ) — ดู lib/i18n.js
withLangs(LEGAL_TEXT);
