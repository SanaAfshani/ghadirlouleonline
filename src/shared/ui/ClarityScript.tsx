import Script from 'next/script';

/**
 * کد رسمی نصب Microsoft Clarity (نقشه حرارتی و فیلم رفتار کاربر). afterInteractive: بعد از hydration بار می‌شود
 * تا سرعت اولیه صفحه را نگیرد. projectId باید از parseClarityId گذشته باشد.
 */
export function ClarityScript({ projectId }: { projectId: string }) {
  return (
    <Script id="ms-clarity" strategy="afterInteractive">
      {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${projectId}");`}
    </Script>
  );
}
