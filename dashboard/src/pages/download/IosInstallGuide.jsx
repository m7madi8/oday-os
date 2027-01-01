function ShareGlyph() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="dc-ios-step__glyph">
      <rect x="8" y="12" width="16" height="16" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M16 4v14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M11.5 8.5 16 4l4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AddGlyph() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="dc-ios-step__glyph">
      <rect x="6" y="6" width="20" height="20" rx="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16 11v10M11 16h10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function HomeGlyph() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="dc-ios-step__glyph">
      <rect x="7" y="9" width="18" height="16" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="16" cy="17" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 25h8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const STEPS = [
  { id: 'share', title: 'شارك', body: 'من شريط Safari، اضغط أيقونة المشاركة.', Glyph: ShareGlyph },
  { id: 'add', title: 'أضف', body: 'اختر «إضافة إلى الشاشة الرئيسية».', Glyph: AddGlyph },
  { id: 'open', title: 'افتح', body: 'أكد الإضافة ثم افتح ODAY OS كتطبيق.', Glyph: HomeGlyph },
];

/**
 * @param {{ safariRequired?: boolean }} props
 */
export function IosInstallGuide({ safariRequired = false }) {
  return (
    <div className="dc-ios-guide">
      <p className="dc-ios-guide__note">
        {safariRequired
          ? 'ثبّت التطبيق من Safari — لا يوجد رابط متجر.'
          : 'يُثبَّت من Safari على الشاشة الرئيسية — لا يوجد رابط متجر.'}
      </p>
      <ol className="dc-ios-guide__steps">
        {STEPS.map((step, index) => (
          <li key={step.id} className="dc-ios-step">
            <span className="dc-ios-step__index">{index + 1}</span>
            <step.Glyph />
            <div className="dc-ios-step__copy">
              <strong>{step.title}</strong>
              <span>{step.body}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
