/* =====================================================================
   birthday.js — ดูดวงวันเดือนปีเกิด (เลข 3 หลัก + ตาราง 8 สัตว์)
   ---------------------------------------------------------------------
   เลข 3 หลัก = [ปีนักษัตร][เดือน][วันในสัปดาห์]  ทุกหลักวนอยู่ในช่วง 1-7

     หลักที่ 1  ปีนักษัตร : ชวด=1 ฉลู=2 ... มะเมีย=7 มะแม=8→1 ... กุน=12→5
     หลักที่ 2  เดือน     : พฤศจิกายน=1 ธันวาคม=2 ... พฤษภาคม=7 มิถุนายน=8→1 ...
     หลักที่ 3  วัน       : อาทิตย์=1 จันทร์=2 ... เสาร์=7

   ตัวอย่าง 1 มีนาคม 2545 → 7 (มะเมีย) 5 (มีนาคม) 6 (ศุกร์) = 756
   ===================================================================== */

   (function () {
    const LANG_KEY = "tarot_lang";
    function curLang() {
      return localStorage.getItem(LANG_KEY) || (document.body.classList.contains("th") ? "th" : "en");
    }
  
    /* ============================================================
       [ จุดที่ 1 ]  ตาราง 8 สัตว์  (เรียงตามเข็มนาฬิกา เริ่มที่ "บนซ้าย")
  
          ลำดับวง : วัว → ครุฑ → แมว → สิงห์ → เสือ → นาค → หนู → ช้าง
  
          วัว  | ครุฑ   | แมว        ← วัว = บนซ้าย (เริ่มนับที่นี่)
          ช้าง | (ว่าง)  | สิงห์
          หนู  | นาค    | เสือ
  
       * อยากหมุนจุดเริ่ม ให้แก้ RING_POS แค่บรรทัดเดียว
       * คำทำนาย (desc) ยังเป็นข้อความชั่วคราว รอตำราจริง
       ============================================================ */
  
    // ตำแหน่งช่องในตาราง 3x3 เรียงตามเข็ม เริ่มที่บนซ้าย (5 = ช่องกลาง ไม่ใช้)
    const RING_POS = [1, 2, 3, 6, 9, 8, 7, 4];
  
    const ANIMALS = [
      { id: "wua",   emoji: "\ud83d\udc2e", name: { th: "วัว",   en: "Ox" },
        desc: { th: "ขยัน อดทน หนักแน่น เป็นที่พึ่งของคนรอบข้าง การงานมั่นคงจากความเพียร",
                en: "Diligent, patient, and steady — a dependable soul whose effort builds lasting security." } },
      { id: "krut",  emoji: "\ud83e\udd85", name: { th: "ครุฑ",  en: "Garuda" },
        desc: { th: "สูงส่ง องอาจ มีอำนาจวาสนา ไปได้ไกล",
                en: "Soaring and commanding — carries authority and rises far above the crowd." } },
      { id: "maew",  emoji: "\ud83d\udc31", name: { th: "แมว",   en: "Cat" },
        desc: { th: "มีเสน่ห์ อิสระ รู้จังหวะ เอาตัวรอดเก่ง",
                en: "Charming and independent — quick to read a room and always lands on its feet." } },
      { id: "sing",  emoji: "\ud83e\udd81", name: { th: "สิงห์", en: "Lion" },
        desc: { th: "สง่างาม เชื่อมั่นในตัวเอง ทำสิ่งใดมักโดดเด่น",
                en: "Proud and self-assured — carries a noble air and tends to stand out wherever they go." } },
      { id: "suea",  emoji: "\ud83d\udc2f", name: { th: "เสือ",  en: "Tiger" },
        desc: { th: "กล้าหาญ มีอำนาจ เป็นผู้นำโดยธรรมชาติ แต่ต้องระวังใจร้อน",
                en: "Brave and commanding — a natural leader, bold of heart, but mindful of a quick temper." } },
      { id: "nak",   emoji: "\ud83d\udc09", name: { th: "นาค",   en: "Naga" },
        desc: { th: "ลึกซึ้ง มีบารมี เจ้าน้ำเจ้าท่า ผู้ใหญ่อุ้มชู",
                en: "Deep and dignified — a keeper of hidden wealth, watched over by powerful patrons." } },
      { id: "nu",    emoji: "\ud83d\udc2d", name: { th: "หนู",   en: "Rat" },
        desc: { th: "ช่างสังเกต รอบคอบ เก็บออมเก่ง เอาตัวรอดได้ทุกสถานการณ์",
                en: "Observant and prudent — a careful saver with foresight who adapts and survives anything." } },
      { id: "chang", emoji: "\ud83d\udc18", name: { th: "ช้าง",  en: "Elephant" },
        desc: { th: "ใจกว้าง มีบารมี มั่นคง ค่อยเป็นค่อยไปแต่ยั่งยืน",
                en: "Generous and dignified — respected and supported by elders; slow but enduring success." } }
    ];
  
    // ใส่ num (ลำดับในวง 1-8) และ pos (ช่องในตาราง) ให้อัตโนมัติ
    ANIMALS.forEach((a, i) => { a.num = i + 1; a.pos = RING_POS[i]; });
  
    // ช่องกลาง (pos 5) เว้นว่างตามรูป
  
    /* ============================================================
       [ จุดที่ 2 ]  12 นักษัตร + สูตรเลข 3 หลัก
       ============================================================ */
    const ZODIAC = [
      { th: "ชวด",    en: "Rat" },      // 1
      { th: "ฉลู",    en: "Ox" },       // 2
      { th: "ขาล",    en: "Tiger" },    // 3
      { th: "เถาะ",   en: "Rabbit" },   // 4
      { th: "มะโรง",  en: "Dragon" },   // 5
      { th: "มะเส็ง", en: "Snake" },    // 6
      { th: "มะเมีย", en: "Horse" },    // 7
      { th: "มะแม",   en: "Goat" },     // 8 → 1
      { th: "วอก",    en: "Monkey" },   // 9 → 2
      { th: "ระกา",   en: "Rooster" },  // 10 → 3
      { th: "จอ",     en: "Dog" },      // 11 → 4
      { th: "กุน",    en: "Pig" }       // 12 → 5
    ];
  
    // รับได้ทั้ง พ.ศ. และ ค.ศ. (เผื่ออนาคตเปลี่ยนปฏิทินเป็น พ.ศ.)
    function toCE(y) { return y > 2200 ? y - 543 : y; }
  
    // วนเลขให้อยู่ในช่วง 1-7  (8→1, 9→2, ...)
    function wrap7(n) { return ((n - 1) % 7) + 1; }
  
    // ลำดับปีนักษัตร 0-11 (0 = ชวด) ; ยึดปีปฏิทิน 1 ม.ค.
    function zodiacIndex(year) {
      return (((toCE(year) + 536) % 12) + 12) % 12;
    }
  
    // ลำดับเดือน 1-12 โดยเริ่มนับ พฤศจิกายน = 1
    function monthOrder(month) { return ((month + 1) % 12) + 1; }
  
    // → { code:"756", d1, d2, d3, zi, dow }
    function computeCode(day, month, year) {
      const ce = toCE(year);
      const zi = zodiacIndex(year);
      const dow = new Date(ce, month - 1, day).getDay(); // 0=อาทิตย์
      const d1 = wrap7(zi + 1);              // ปีนักษัตร
      const d2 = wrap7(monthOrder(month));   // เดือน
      const d3 = dow + 1;                    // วันในสัปดาห์ (อาทิตย์=1)
      return { code: "" + d1 + d2 + d3, d1: d1, d2: d2, d3: d3, zi: zi, dow: dow };
    }
  
    /* ============================================================
       [ จุดที่ 3 ]  วิธีหาสัตว์ประจำตัว
  
         • ผู้หญิง เริ่มนับที่ "วัว"   (ตัวที่ 1 ของวง)
         • ผู้ชาย  เริ่มนับที่ "เสือ"  (ตัวที่ 5 ของวง)
         • นับตามเข็มนาฬิกา เป็นจำนวน (อายุ + 1) ตัว
         • ถ้าเกิดก่อน 10 เมษายน → คาบเกี่ยว ได้สัตว์ตัวถัดไปอีกหนึ่งตัว
  
         ตัวอย่าง ชาย เกิด 1 มี.ค. 2545 อายุ 24 → นับ 25 ตัวจากเสือ = เสือ
                  และเกิดก่อน 10 เม.ย. จึงได้ "นาค" ควบมาด้วย
       ============================================================ */
  
    const START_INDEX = { f: 0, m: 4 };   // f = หญิง เริ่มวัว, m = ชาย เริ่มเสือ
    const CUTOFF = { month: 4, day: 10 }; // เกิดก่อนวันนี้ = คาบเกี่ยว 2 ตัว
  
    // อายุปัจจุบัน (ปีเต็ม) จากวันเกิด
    function calcAge(day, month, year) {
      const ce = toCE(year);
      const now = new Date();
      let age = now.getFullYear() - ce;
      const passed = (now.getMonth() + 1) * 100 + now.getDate() >= month * 100 + day;
      if (!passed) age--;
      return age;
    }
  
    // เกิดก่อน 10 เมษายน หรือไม่ (ดูแค่วัน-เดือน)
    function isEarly(day, month) {
      return month < CUTOFF.month || (month === CUTOFF.month && day < CUTOFF.day);
    }
  
    // → { age, count, animals: [ตัวหลัก, (ตัวคาบเกี่ยว)] }
    function pickAnimals(r, g) {
      const age = calcAge(r.day, r.month, r.year);
      const count = age + 1;
      const start = START_INDEX[g] || 0;
      const i = (((start + count - 1) % 8) + 8) % 8;
      const list = [ANIMALS[i]];
      if (isEarly(r.day, r.month)) list.push(ANIMALS[(i + 1) % 8]);
      return { age: age, count: count, animals: list };
    }
  
    // ---------- ข้อความสองภาษา ----------
    const T = {
      en: {
        deckBtn: "🎂 Birth Date",
        title: "Luna",
        subtitle: "Enter your date of birth to reveal your number and day-animal.",
        birthdate: "Date of birth",
        pickPrompt: "Select your date…",
        months: ["January","February","March","April","May","June","July","August","September","October","November","December"],
        weekShort: ["Su","Mo","Tu","We","Th","Fr","Sa"],
        reveal: "Reveal my reading ✨",
        needDate: "Please pick your date of birth first ✦",
        bornOn: "You were born on",
        yourNumber: "Your number",
        codeLabel: "Your three-digit code",
        yearOf: "Year of the",
        genderLabel: "You are",
        male: "Male",
        female: "Female",
        ageLine: function (a, n) { return "Age " + a + " → count " + n + " around the ring"; },
        overlapNote: "Born before 10 April — the reading straddles two animals.",
        tableTitle: "The eight animals",
        dows: ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]
      },
      th: {
        deckBtn: "🎂 วันเกิด",
        title: "Luna",
        subtitle: "กรอกวันเดือนปีเกิดของคุณ เพื่อดูเลขประจำตัวและสัตว์ประจำวันเกิด",
        birthdate: "วันเดือนปีเกิด",
        pickPrompt: "เลือกวันเกิดของคุณ…",
        months: ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"],
        weekShort: ["อา","จ","อ","พ","พฤ","ศ","ส"],
        reveal: "ดูดวงของฉัน ✨",
        needDate: "กรุณาเลือกวันเดือนปีเกิดก่อนนะคะ ✦",
        bornOn: "คุณเกิดวัน",
        yourNumber: "เลขประจำตัวของคุณ",
        codeLabel: "เลขประจำวันเกิดของคุณ",
        yearOf: "ปี",
        genderLabel: "เพศ",
        male: "ชาย",
        female: "หญิง",
        ageLine: function (a, n) { return "อายุ " + a + " ปี → นับ " + n + " ตัวตามเข็ม"; },
        overlapNote: "เกิดก่อน 10 เมษายน จึงคาบเกี่ยว 2 ตัว",
        tableTitle: "ตารางสัตว์ทั้ง 8",
        dows: ["อาทิตย์","จันทร์","อังคาร","พุธ","พฤหัสบดี","ศุกร์","เสาร์"]
      }
    };
  
    // ---------- element ----------
    const $ = (id) => document.getElementById(id);
    const section = $("birthSection");
    const form = $("birthForm");
    const result = $("birthResult");
    const deckBtns = document.querySelectorAll(".deck-btn");
  
    // ปฏิทิน
    const calTrigger = $("calTrigger");
    const calDisplay = $("calDisplay");
    const calPop = $("calPop");
    const calPrev = $("calPrev");
    const calNext = $("calNext");
    const calMonth = $("calMonth");
    const calYear = $("calYear");
    const calWeekdays = $("calWeekdays");
    const calGrid = $("calGrid");
  
    const MAX_YEAR = new Date().getFullYear();
    const MIN_YEAR = 1920;
  
    let active = false;         // อยู่ในโหมดวันเกิดหรือไม่
    let lastReading = null;     // {day, month, year} เก็บไว้ re-render ตอนเปลี่ยนภาษา
    let selected = null;        // {day, month(1-12), year} วันที่เลือกจากปฏิทิน
    let view = { y: 2000, m: 0 }; // เดือน/ปีที่ปฏิทินกำลังแสดง
  
    // ---------- ตัวเลือกเพศ (สร้างเองจาก JS ไม่ต้องแก้ HTML) ----------
    const GENDER_KEY = "birth_gender";
    let gender = localStorage.getItem(GENDER_KEY) || "f";
    let genderWrap = null;
  
    function buildGenderUI() {
      if ($("birthGender")) { genderWrap = $("birthGender"); return; }
      genderWrap = document.createElement("div");
      genderWrap.id = "birthGender";
      genderWrap.className = "birth-gender";
      genderWrap.innerHTML =
        '<span class="birth-gender-label" id="lblGender"></span>' +
        '<div class="gender-switch">' +
          '<button type="button" class="gender-btn" data-g="f"></button>' +
          '<button type="button" class="gender-btn" data-g="m"></button>' +
        "</div>";
      const submit = $("birthSubmit");
      submit.parentNode.insertBefore(genderWrap, submit);
      genderWrap.addEventListener("click", (e) => {
        const b = e.target.closest(".gender-btn");
        if (!b) return;
        gender = b.dataset.g;
        localStorage.setItem(GENDER_KEY, gender);
        paintGender();
        if (lastReading) renderReading(lastReading);
      });
    }
    function paintGender() {
      if (!genderWrap) return;
      const t = T[curLang()];
      $("lblGender").textContent = t.genderLabel;
      genderWrap.querySelectorAll(".gender-btn").forEach((b) => {
        b.textContent = b.dataset.g === "m" ? t.male : t.female;
        b.classList.toggle("active", b.dataset.g === gender);
      });
    }
  
    // ---------- ปฏิทิน ----------
    function buildYearOptions() {
      let html = "";
      for (let y = MAX_YEAR; y >= MIN_YEAR; y--) html += '<option value="' + y + '">' + y + "</option>";
      calYear.innerHTML = html;
    }
    function buildMonthOptions() {
      const t = T[curLang()];
      calMonth.innerHTML = t.months.map((m, i) => '<option value="' + i + '">' + m + "</option>").join("");
    }
    function renderWeekdays() {
      calWeekdays.innerHTML = T[curLang()].weekShort.map((w) => "<span>" + w + "</span>").join("");
    }
    function renderGrid() {
      calMonth.value = view.m;
      calYear.value = view.y;
      const firstDow = new Date(view.y, view.m, 1).getDay(); // 0=อาทิตย์
      const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
      let cells = "";
      for (let i = 0; i < firstDow; i++) cells += '<span class="cal-day empty"></span>';
      for (let d = 1; d <= daysInMonth; d++) {
        const on = selected && selected.year === view.y && selected.month === view.m + 1 && selected.day === d;
        cells += '<button type="button" class="cal-day' + (on ? " sel" : "") + '" data-d="' + d + '">' + d + "</button>";
      }
      calGrid.innerHTML = cells;
    }
    function openPop() {
      if (selected) { view = { y: selected.year, m: selected.month - 1 }; }
      renderGrid();
      calPop.hidden = false;
    }
    function closePop() { calPop.hidden = true; }
    function togglePop() { calPop.hidden ? openPop() : closePop(); }
  
    function updateDisplay() {
      const t = T[curLang()];
      calDisplay.textContent = selected
        ? selected.day + " " + t.months[selected.month - 1] + " " + selected.year
        : t.pickPrompt;
    }
  
    function selectDay(d) {
      selected = { day: d, month: view.m + 1, year: view.y };
      updateDisplay();
      renderGrid();
      closePop();
    }
  
    calTrigger.addEventListener("click", (e) => { e.stopPropagation(); togglePop(); });
    calPop.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("click", () => { if (!calPop.hidden) closePop(); });
  
    calPrev.addEventListener("click", () => {
      view.m--; if (view.m < 0) { view.m = 11; view.y = Math.max(MIN_YEAR, view.y - 1); } renderGrid();
    });
    calNext.addEventListener("click", () => {
      view.m++; if (view.m > 11) { view.m = 0; view.y = Math.min(MAX_YEAR, view.y + 1); } renderGrid();
    });
    calMonth.addEventListener("change", () => { view.m = parseInt(calMonth.value, 10); renderGrid(); });
    calYear.addEventListener("change", () => { view.y = parseInt(calYear.value, 10); renderGrid(); });
    calGrid.addEventListener("click", (e) => {
      const btn = e.target.closest(".cal-day[data-d]");
      if (btn) selectDay(parseInt(btn.dataset.d, 10));
    });
  
    // ---------- ปรับข้อความตามภาษา ----------
    function applyLang() {
      const t = T[curLang()];
      $("deckBirthday").textContent = t.deckBtn;
      $("lblBirthdate").textContent = t.birthdate;
      $("birthSubmit").textContent = t.reveal;
  
      const keepMonth = calMonth.value;
      buildMonthOptions();
      if (keepMonth !== "") calMonth.value = keepMonth;
      renderWeekdays();
      updateDisplay();
      paintGender();
      if (!calPop.hidden) renderGrid();
  
      if (active) {
        $("title").textContent = t.title;
        $("subtitle").textContent = t.subtitle;
      }
      if (lastReading) renderReading(lastReading);
    }
  
    // ---------- แสดงผลคำทำนาย ----------
    function renderReading(r) {
      const lang = curLang();
      const t = T[lang];
      const c = computeCode(r.day, r.month, r.year);
      const pick = pickAnimals(r, gender);
      const hitPos = pick.animals.map((a) => a.pos);
  
      // คำอธิบายของแต่ละหลัก
      const zName = lang === "th" ? t.yearOf + ZODIAC[c.zi].th : t.yearOf + " " + ZODIAC[c.zi].en;
      const parts = [
        { n: c.d1, label: zName },
        { n: c.d2, label: t.months[r.month - 1] },
        { n: c.d3, label: (lang === "th" ? "วัน" : "") + t.dows[c.dow] }
      ];
      const breakdown = parts.map((p) =>
        '<span class="code-part"><b>' + p.n + "</b> " + p.label + "</span>"
      ).join("");
  
      // เลข 3 หลัก แยกเป็นตัว ๆ เพื่อจัดสไตล์ได้
      const digits = c.code.split("").map((d) => '<span class="code-digit">' + d + "</span>").join("");
  
      // ตาราง 3x3 : ช่องกลางเว้นว่าง
      let cells = "";
      for (let p = 1; p <= 9; p++) {
        if (p === 5) { cells += '<div class="animal-cell center"></div>'; continue; }
        const a = ANIMALS.find((x) => x.pos === p);
        if (!a) { cells += '<div class="animal-cell empty"></div>'; continue; }
        cells +=
          '<div class="animal-cell' + (hitPos.indexOf(p) >= 0 ? " on" : "") + '" data-pos="' + p + '">' +
          '<span class="animal-emoji">' + a.emoji + "</span>" +
          '<span class="animal-name">' + a.name[lang] + "</span>" +
          "</div>";
      }
  
      const heroes = pick.animals.map((a) =>
        '<div class="birth-hero-animal">' +
          '<span class="hero-emoji">' + a.emoji + "</span>" +
          '<div class="hero-text">' +
            '<span class="hero-name">' + a.name[lang] + "</span>" +
            '<p class="hero-desc">' + a.desc[lang] + "</p>" +
          "</div>" +
        "</div>"
      ).join("");
  
      const note = pick.animals.length > 1
        ? '<p class="birth-overlap-note">' + t.overlapNote + "</p>"
        : "";
  
      result.innerHTML =
        '<div class="birth-code-box">' +
          '<span class="birth-code-label">' + t.codeLabel + "</span>" +
          '<div class="birth-code">' + digits + "</div>" +
          '<div class="birth-code-parts">' + breakdown + "</div>" +
        "</div>" +
        '<div class="birth-headline">' +
          '<span class="birth-born">' + t.bornOn + " " + t.dows[c.dow] + "</span>" +
          '<span class="birth-num-badge">' + t.ageLine(pick.age, pick.count) + "</span>" +
        "</div>" +
        note +
        '<div class="birth-heroes">' + heroes + "</div>" +
        '<h3 class="birth-table-title">' + t.tableTitle + "</h3>" +
        '<div class="animal-grid">' + cells + "</div>";
      result.classList.add("show");
    }
  
    // ---------- เข้า/ออกโหมดวันเกิด ----------
    function enter() {
      active = true;
      document.body.classList.add("birthday-mode");
      section.hidden = false;
      deckBtns.forEach((b) => b.classList.toggle("active", b.id === "deckBirthday"));
      const t = T[curLang()];
      $("title").textContent = t.title;
      $("subtitle").textContent = t.subtitle;
    }
    function exit() {
      if (!active) return;
      active = false;
      document.body.classList.remove("birthday-mode");
      section.hidden = true;
      closePop();
    }
  
    // ---------- events ----------
    $("deckBirthday").addEventListener("click", enter);
  
    deckBtns.forEach((b) => {
      if (b.id === "deckBirthday") return;
      b.addEventListener("click", () => {
        exit();
        deckBtns.forEach((x) => x.classList.toggle("active", x === b));
      });
    });
  
    document.querySelectorAll(".lang-btn").forEach((b) => {
      b.addEventListener("click", () => setTimeout(applyLang, 0));
    });
  
    function doReveal(e) {
      if (e) e.preventDefault(); // กันไม่ให้ฟอร์มโหลดหน้าใหม่ (กรณีกด Enter)
      const t = T[curLang()];
      if (!selected) {
        result.innerHTML = '<p class="birth-msg">' + t.needDate + "</p>";
        result.classList.add("show");
        return;
      }
      lastReading = { day: selected.day, month: selected.month, year: selected.year };
      renderReading(lastReading);
      if (window.LunaAnalytics) window.LunaAnalytics.track("birthday"); // เก็บสถิติการดูดวง
      result.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    form.addEventListener("submit", doReveal); // เผื่อกด Enter ในฟอร์ม
    $("birthSubmit").addEventListener("click", doReveal); // ปุ่มดูดวง (type=button)
  
    // ---------- เริ่มต้น ----------
    buildYearOptions();
    buildGenderUI();
    applyLang(); // ตั้งเดือน/วัน/ป้ายกำกับตามภาษาที่บันทึกไว้
  })();