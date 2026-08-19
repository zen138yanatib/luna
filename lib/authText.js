// ข้อความของหน้าเข้าสู่ระบบ / ลงทะเบียน / ลืมรหัสผ่าน
export const AUTH_TEXT = {
  en: {
    subtitle: "Sign in to begin your reading",
    login: "Sign In", register: "Register",
    name: "Name", email: "Email", password: "Password", confirm: "Confirm password",
    remember: "Remember me", loginBtn: "Sign In", regBtn: "Create account",
    or: "or continue with", google: "Continue with Google", facebook: "Continue with Facebook",
    foot: "Your account is stored securely on the server.", logout: "Log out",
    fillAll: "Please fill in every field.",
    badEmail: "That email doesn't look right.",
    nameLen: "Name must be 2–60 characters.",
    pwPolicy: "Password needs 8+ characters with an uppercase, a lowercase, and a number.",
    pwHint: "8+ chars · A-Z · a-z · 0-9",
    mismatch: "The passwords don't match.",
    exists: "An account with this email already exists.",
    forgotLink: "Forgot password?",
    forgotHeading: "Reset your password",
    forgotSub: "Enter your email and we'll send you a reset link.",
    sendReset: "Send reset link", backToLogin: "← Back to sign in",
    resetHeading: "Set a new password", newPassword: "New password",
    confirmNewPassword: "Confirm new password", doReset: "Change password",
    resetIfExists: "If that account exists, a reset link has been sent.",
    resetDemoNote: "Demo mode (no email server) — use this link to reset your password:",
    resetOpenLink: "Open reset link", resetDone: "Password changed — please sign in ✦",
    resetExpired: "This reset link has expired or is invalid.",
    invalidCreds: "Email or password is incorrect.",
    accountLocked: "Too many attempts. Please try again in ~10 seconds.",
    emailNotVerified: "Please verify your email first.",
    resendVerify: "Resend link",
    verifyDemoNote: "Demo mode (no email server) — click to verify your email:",
    verifyOpenLink: "Verify email", verifySent: "Verification link sent — check your email.",
    verifyDone: "Email verified — please sign in ✦",
    verifyExpired: "This verification link is invalid or has expired.",
    welcome: "Welcome back, {name} ✦",
    registered: "Almost there — verify your email to finish. ✦",
    serverDown: "Can't reach the server. Is the backend running?",
    genericErr: "Something went wrong, please try again.",
    oauthPhase2: "{p} sign-in will be enabled once backend OAuth is set up (phase 2).",
  },
  th: {
    subtitle: "เข้าสู่ระบบเพื่อเริ่มดูดวง",
    login: "เข้าสู่ระบบ", register: "ลงทะเบียน",
    name: "ชื่อ", email: "อีเมล", password: "รหัสผ่าน", confirm: "ยืนยันรหัสผ่าน",
    remember: "จดจำฉันไว้", loginBtn: "เข้าสู่ระบบ", regBtn: "สร้างบัญชี",
    or: "หรือเข้าสู่ระบบด้วย", google: "เข้าสู่ระบบด้วย Google", facebook: "เข้าสู่ระบบด้วย Facebook",
    foot: "บัญชีของคุณถูกเก็บอย่างปลอดภัยบนเซิร์ฟเวอร์", logout: "ออกจากระบบ",
    fillAll: "กรุณากรอกข้อมูลให้ครบทุกช่อง",
    badEmail: "รูปแบบอีเมลไม่ถูกต้อง",
    nameLen: "ชื่อต้องมี 2–60 ตัวอักษร",
    pwPolicy: "รหัสผ่านต้องมีอย่างน้อย 8 ตัว มีพิมพ์ใหญ่ พิมพ์เล็ก และตัวเลข",
    pwHint: "8+ ตัว · A-Z · a-z · 0-9",
    mismatch: "รหัสผ่านไม่ตรงกัน",
    exists: "มีบัญชีที่ใช้อีเมลนี้อยู่แล้ว",
    forgotLink: "ลืมรหัสผ่าน?",
    forgotHeading: "รีเซ็ตรหัสผ่าน",
    forgotSub: "กรอกอีเมลของคุณ แล้วเราจะส่งลิงก์สำหรับตั้งรหัสใหม่ไปให้",
    sendReset: "ส่งลิงก์รีเซ็ต", backToLogin: "← กลับไปเข้าสู่ระบบ",
    resetHeading: "ตั้งรหัสผ่านใหม่", newPassword: "รหัสผ่านใหม่",
    confirmNewPassword: "ยืนยันรหัสผ่านใหม่", doReset: "เปลี่ยนรหัสผ่าน",
    resetIfExists: "ถ้ามีบัญชีนี้อยู่ ระบบได้ส่งลิงก์รีเซ็ตไปแล้ว",
    resetDemoNote: "โหมดสาธิต (ไม่มีเซิร์ฟเวอร์อีเมล) — ใช้ลิงก์นี้เพื่อตั้งรหัสใหม่:",
    resetOpenLink: "เปิดลิงก์รีเซ็ต", resetDone: "เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบอีกครั้ง ✦",
    resetExpired: "ลิงก์รีเซ็ตนี้หมดอายุหรือไม่ถูกต้อง",
    invalidCreds: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
    accountLocked: "กรอกผิดหลายครั้งเกินไป กรุณาลองใหม่ในอีก ~10 วินาที",
    emailNotVerified: "กรุณายืนยันอีเมลก่อน",
    resendVerify: "ส่งลิงก์อีกครั้ง",
    verifyDemoNote: "โหมดสาธิต (ไม่มีเซิร์ฟเวอร์อีเมล) — กดลิงก์นี้เพื่อยืนยันอีเมล:",
    verifyOpenLink: "ยืนยันอีเมล", verifySent: "ส่งลิงก์ยืนยันแล้ว — เช็คอีเมลของคุณ",
    verifyDone: "ยืนยันอีเมลแล้ว กรุณาเข้าสู่ระบบ ✦",
    verifyExpired: "ลิงก์ยืนยันนี้หมดอายุหรือไม่ถูกต้อง",
    welcome: "ยินดีต้อนรับกลับมา คุณ{name} ✦",
    registered: "อีกนิดเดียว — ยืนยันอีเมลเพื่อเสร็จสิ้นการสมัคร ✦",
    serverDown: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — เปิด backend อยู่หรือเปล่า?",
    genericErr: "เกิดข้อผิดพลาด กรุณาลองใหม่",
    oauthPhase2: "การเข้าสู่ระบบด้วย {p} จะเปิดใช้เมื่อตั้งค่า OAuth ฝั่ง backend แล้ว (เฟส 2)",
  },
};

// รหัส error จาก backend → คีย์ข้อความ
const ERROR_MAP = {
  exists: "exists",
  bad_email: "badEmail",
  name_short: "nameLen",
  name_long: "nameLen",
  pw_short: "pwPolicy",
  pw_long: "pwPolicy",
  pw_lower: "pwPolicy",
  pw_upper: "pwPolicy",
  pw_digit: "pwPolicy",
  invalid_credentials: "invalidCreds",
  account_locked: "accountLocked",
  email_not_verified: "emailNotVerified",
};

export function authErrorKey(status, data) {
  if (status === 0) return "serverDown";
  return ERROR_MAP[data && data.error] || "genericErr";
}

export const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// อย่างน้อย 8 ตัว มีพิมพ์เล็ก พิมพ์ใหญ่ และตัวเลข
export function pwPolicyOk(pw) {
  return pw.length >= 8 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /[0-9]/.test(pw);
}
