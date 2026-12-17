/** Streak icon. Filled when the student has studied today, outlined when the streak is alive but today is still open. */
export function Flame({ lit = true, size = 20 }: { lit?: boolean; size?: number }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill={lit ? '#ff7a1a' : 'none'} stroke={lit ? '#e25a00' : 'currentColor'} strokeWidth="1.8" strokeLinejoin="round"><path d="M12 2.5c.6 3 2.4 4.6 4.1 6.6 1.6 1.9 2.4 3.7 2.4 5.7A6.5 6.5 0 0 1 12 21.3a6.5 6.5 0 0 1-6.5-6.5c0-2 .8-3.4 2-4.7.2 1.4 1 2.3 2 2.7-.3-3.6 1-6.3 2.5-10.3Z" />{lit && <path d="M12 21.3a3.2 3.2 0 0 1-3.2-3.2c0-1.6 1.1-2.5 2-3.6.5.9 1.4 1.1 2 1.9.7.9.7 1.9.7 2.1 0 1.6-.8 2.8-1.5 2.8Z" fill="#ffd93d" stroke="none" />}</svg>;
}
