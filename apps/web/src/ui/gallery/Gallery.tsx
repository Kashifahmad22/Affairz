import { useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Dialog, EmptyState, FormField, Input, Select, Switch, Tabs, Textarea } from '../index';
import { useThemeChoice } from '../../lib/theme';
import { Colours } from './Colours';
import { FontSpecimen } from './FontSpecimen';
import { Section, Specimen } from './Section';

const NAV = [['colour', 'Colour'], ['type', 'Typography'], ['fonts', 'Typography in context'], ['shape', 'Shape and space'], ['buttons', 'Buttons'], ['forms', 'Forms'], ['feedback', 'Feedback'], ['navigation', 'Tabs'], ['dialogs', 'Dialog']] as const;
const SCALE = [['Display', 'text-5xl', '48 / 1.12, Bricolage 700'], ['Page title (h1)', 'text-4xl', '30–48 fluid, Bricolage 700'], ['Section (h2)', 'text-2xl', '21–27 fluid, Bricolage 700'], ['Card title (h3)', 'text-lg', '18, Bricolage 700'], ['Reading', 'text-lg', '18 / 1.65, Hind 400'], ['Body', 'text-base', '16 / 1.65, Hind 400'], ['Small', 'text-sm', '14, Hind 400'], ['Caption', 'text-xs', '12, Hind 500']] as const;

export function Gallery() {
  const [theme, setTheme] = useThemeChoice();
  const [dialog, setDialog] = useState<null | 'dialog' | 'alertdialog'>(null);
  const [dismissed, setDismissed] = useState(false);
  const [on, setOn] = useState(true);
  const [email, setEmail] = useState('aspirant@example');
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const emailError = email.includes('@') && email.split('@')[1]!.includes('.') ? undefined : 'Enter a full email address, such as name@example.com';
  return <div className="min-h-[100dvh]">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 md:px-6">
        <p className="font-display text-xl font-bold">affairz<span className="text-pen">.</span> <span className="text-base font-medium text-muted">component gallery</span></p>
        <nav aria-label="Gallery sections" className="order-3 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">{NAV.map(([id, label]) => <a key={id} href={`#${id}`} className="flex min-h-11 flex-none items-center rounded-control px-3 text-sm font-medium text-muted hover:bg-chip hover:text-ink">{label}</a>)}</nav>
        <Switch className="ml-auto" checked={theme === 'dark'} onCheckedChange={(v) => setTheme(v ? 'dark' : 'light')} label="Dark theme" />
      </div>
    </header>

    <main id="main" className="mx-auto max-w-6xl space-y-14 px-4 py-10 md:px-6">
      <div className="max-w-2xl space-y-3">
        <h1>Affairz design system</h1>
        <p className="text-lg text-muted">Phase A foundation: colour tokens, type, and the first set of accessible primitives. This page exists only in development and is not an application route. Every screen shown here uses the same components the product will use.</p>
      </div>

      <Section id="colour" title="Colour" note="Semantic tokens only. Light is the default for everyone; dark is an explicit opt-in. Ratios below are computed live from the theme currently shown."><Colours /></Section>

      <Section id="type" title="Typography" note="Bricolage Grotesque for headings, Hind for text (under review, see Body font). Sentence case, tabular numerals in data, reading lines of 60 to 70 characters.">
        <Card className="divide-y divide-line" padding="none">{SCALE.map(([name, cls, spec]) => <div key={name} className="grid gap-1 p-4 md:grid-cols-[14rem_1fr_16rem] md:items-baseline md:gap-4"><span className="text-sm text-faint">{name}</span><span className={`${cls} ${name.includes('(h') || name === 'Display' ? 'font-display font-bold tracking-tight' : ''}`}>Why this matters for UPPCS</span><span className="text-sm text-faint">{spec}</span></div>)}</Card>
      </Section>

      <Section id="fonts" title="Typography in context" note="Source Sans 3 for the interface and body text, Bricolage Grotesque for display headings, Hind for Devanagari only. Real question layouts with synthetic text, plus reading text, a table and dashboard tiles.">
        <FontSpecimen />
      </Section>

      <Section id="shape" title="Shape and space" note="4px base unit. Radius: 8px controls, 14px cards, full round for chips only. Elevation: border first; shadow only for floating layers.">
        <div className="flex flex-wrap gap-4">
          {[4, 8, 12, 16, 24, 32, 48, 64].map((n) => <div key={n} className="text-center text-sm text-faint"><div className="mb-1 bg-pen" style={{ width: n, height: n }} />{n}</div>)}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid h-20 w-32 place-items-center rounded-control border border-edge bg-surface text-sm">Control 8</div>
          <div className="grid h-20 w-32 place-items-center rounded-card border border-line bg-surface text-sm">Card 14</div>
          <div className="grid h-20 w-32 place-items-center rounded-card bg-surface text-sm shadow-lift">Floating</div>
          <Badge>Chip</Badge>
        </div>
      </Section>

      <Section id="buttons" title="Buttons" note="One primary action per view. Medium (44px) is the default and the touch minimum; small is for dense desktop tables only.">
        <Specimen label="Variants"><Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="quiet">Quiet</Button><Button variant="danger">Delete</Button></Specimen>
        <Specimen label="Sizes"><Button size="sm">Small 36</Button><Button size="md">Medium 44</Button><Button size="lg">Large 48</Button></Specimen>
        <Specimen label="States"><Button loading>Saving</Button><Button disabled>Disabled</Button><Button variant="secondary" disabled>Disabled</Button><Button variant="secondary" loading>Loading</Button></Specimen>
        <Button fullWidth variant="secondary" className="max-w-sm">Full width (phones)</Button>
      </Section>

      <Section id="forms" title="Forms" note="Label above, hint below it, error below the field and announced. Native controls underneath, so keyboard and mobile behaviour are the platform's own.">
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-4"><h3>Fields</h3>
            <FormField label="Email" hint="We use it only to sign you in." required error={emailError}>{(c) => <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" {...c} />}</FormField>
            <FormField label="Subject">{(c) => <Select {...c} defaultValue=""><option value="">All subjects</option><option>Polity</option><option>Economy</option><option>Geography</option></Select>}</FormField>
            <FormField label="Your note">{(c) => <Textarea placeholder="What should you remember about this?" {...c} />}</FormField>
            <FormField label="Disabled field">{(c) => <Input disabled value="Not editable" readOnly {...c} />}</FormField>
          </Card>
          <Card className="space-y-2"><h3>Choices</h3>
            <Checkbox label="Remind me to revise" description="A reminder appears on your home screen." defaultChecked />
            <Checkbox label="Only show PYQs" />
            <Checkbox label="Unavailable option" disabled />
            <Switch checked={on} onCheckedChange={setOn} label="Show answers after each question" description="Applies to practice mode. Takes effect immediately." />
            <Switch checked={false} onCheckedChange={() => {}} label="Unavailable setting" disabled />
          </Card>
        </div>
      </Section>

      <Section id="feedback" title="Feedback" note="Status always pairs an icon and words with colour.">
        <div className="grid gap-3 md:grid-cols-2">
          <Alert tone="info" title="New edition available">The Hindu, 20 December 2026 is ready to read.</Alert>
          <Alert tone="success" title="Saved">Your answer has been recorded.</Alert>
          <Alert tone="warning" title="Verify before publishing">Two figures in this article have no source yet.</Alert>
          <Alert tone="danger" title="Could not load your progress">Check your connection and try again.</Alert>
          {!dismissed && <Alert tone="info" title="You can dismiss this" onDismiss={() => setDismissed(true)} />}
        </div>
        <div className="flex flex-wrap gap-2"><Badge>Draft</Badge><Badge tone="accent">In review</Badge><Badge tone="success">Published</Badge><Badge tone="warning">Needs facts check</Badge><Badge tone="danger">Rejected</Badge><Badge tone="highlight">Asked in PYQ</Badge></div>
        <Card><EmptyState headingLevel={3} title="Nothing saved yet" description="Save an article or a question and it will wait here for your next revision." action={<Button variant="secondary">Browse current affairs</Button>} /></Card>
      </Section>

      <Section id="navigation" title="Tabs" note="Left and Right arrows move between tabs, Home and End jump, Tab moves into the panel.">
        <Card><Tabs label="Article sections" tabs={[
          { id: 'read', label: 'Read', panel: <p className="max-w-prose">The summary and the full article, written in our own words from the day's papers.</p> },
          { id: 'facts', label: 'Key facts', panel: <ul className="list-disc space-y-1 pl-5"><li>Facts you should be able to recall without the article.</li><li>Each one can be added to revision.</li></ul> },
          { id: 'pyq', label: 'Connected PYQs', panel: <p>Previous-year questions that this topic connects to.</p> },
        ]} /></Card>
      </Section>

      <Section id="dialogs" title="Dialog" note="Focus moves in and stays in, Esc closes, the page behind is inert, and focus returns to the button that opened it. Use the alert dialog for a question that needs an answer.">
        <div className="flex flex-wrap gap-3"><Button onClick={() => setDialog('dialog')}>Open dialog</Button><Button variant="danger" onClick={() => setDialog('alertdialog')}>Delete draft…</Button></div>
        <Dialog open={dialog === 'dialog'} onClose={() => setDialog(null)} title="Add a revision note" description="Notes stay on your account and are only visible to you." initialFocusRef={reasonRef}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button><Button onClick={() => setDialog(null)}>Save note</Button></>}>
          <FormField label="Note">{(c) => <Textarea ref={reasonRef} {...c} />}</FormField>
        </Dialog>
        <Dialog open={dialog === 'alertdialog'} onClose={() => setDialog(null)} role="alertdialog" size="sm" title="Delete this draft?" description="This removes the draft article permanently. This cannot be undone."
          footer={<><Button variant="secondary" onClick={() => setDialog(null)} data-autofocus>Keep draft</Button><Button variant="danger" onClick={() => setDialog(null)}>Delete draft</Button></>} />
      </Section>
    </main>
  </div>;
}
