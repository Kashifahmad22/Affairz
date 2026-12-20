import type { SVGProps } from 'react';

/** Small stroke icons for the primitives. Decorative: always hidden from assistive technology; meaning travels in text. */
const base: SVGProps<SVGSVGElement> = { 'aria-hidden': true, focusable: false, viewBox: '0 0 20 20', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

export const SpinnerIcon = (p: SVGProps<SVGSVGElement>) => <svg {...base} {...p} className={`animate-spin ${p.className ?? ''}`}><path d="M10 2.5a7.5 7.5 0 1 0 7.5 7.5" /></svg>;
export const InfoIcon = (p: SVGProps<SVGSVGElement>) => <svg {...base} {...p}><circle cx="10" cy="10" r="7.5" /><path d="M10 9v4.5M10 6.5h.01" /></svg>;
export const CheckCircleIcon = (p: SVGProps<SVGSVGElement>) => <svg {...base} {...p}><circle cx="10" cy="10" r="7.5" /><path d="m6.8 10.2 2.2 2.2 4.2-4.6" /></svg>;
export const WarningIcon = (p: SVGProps<SVGSVGElement>) => <svg {...base} {...p}><path d="M10 3 18 16.5H2L10 3Z" /><path d="M10 8.5v3.5M10 14.3h.01" /></svg>;
export const ErrorIcon = (p: SVGProps<SVGSVGElement>) => <svg {...base} {...p}><circle cx="10" cy="10" r="7.5" /><path d="m7.5 7.5 5 5m0-5-5 5" /></svg>;
export const CloseIcon = (p: SVGProps<SVGSVGElement>) => <svg {...base} {...p}><path d="m5 5 10 10m0-10L5 15" /></svg>;
