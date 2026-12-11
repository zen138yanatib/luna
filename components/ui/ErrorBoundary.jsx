"use client";

/* กันพังเฉพาะส่วน — ถ้าเนื้อหาของเมนูหนึ่งพัง ส่วนอื่นของแอป (เมนู/แถบด้านบน) ยังใช้ได้
   ใส่ key={deck} จากข้างนอก → สลับเมนูแล้วเริ่มใหม่เอง */

import { Component } from "react";
import { UI_TEXT } from "@/lib/uiText";
import { reportError } from "@/lib/errorReport";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[Selene] section crashed:", error, info?.componentStack);
    reportError(error, "section");
  }

  render() {
    if (!this.state.error) return this.props.children;
    const t = UI_TEXT[this.props.lang] || UI_TEXT.th;
    return (
      <section role="alert" className="relative z-[1] mx-auto mt-8 max-w-reading px-5 pb-10">
        <div className="rounded-[22px] border border-cream-deep bg-surface px-6 py-8 shadow-form">
          <span aria-hidden="true" className="mb-2 block text-[2rem] text-gold">
            ☾
          </span>
          <h2 className="font-display text-[1.25rem] text-ink">{t.errTitle}</h2>
          <p className="mt-1.5 text-[.95rem] text-ink-soft">{t.errBody}</p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="mt-5 min-h-[44px] rounded-full bg-accent-grad px-6 py-2.5 font-display text-white shadow-accent transition-transform hover:-translate-y-0.5"
          >
            {t.errRetry}
          </button>
        </div>
      </section>
    );
  }
}
