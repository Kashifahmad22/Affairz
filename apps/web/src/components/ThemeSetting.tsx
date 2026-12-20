import { Switch } from '../ui';
import { useThemeChoice } from '../lib/theme';

/** Appearance setting on the Profile page. Light is the default for everyone; dark is opt-in and remembered on this device only. */
export function ThemeSetting() {
  const [theme, setTheme] = useThemeChoice();
  return <section aria-labelledby="appearance-title" className="card p-4">
    <h2 id="appearance-title" className="text-lg">Appearance</h2>
    <Switch checked={theme === 'dark'} onCheckedChange={(on) => setTheme(on ? 'dark' : 'light')} label="Dark theme" description="Saved on this device. Light is the default." />
  </section>;
}
