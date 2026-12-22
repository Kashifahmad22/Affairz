import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import axe from 'axe-core';
import { Alert, Badge, Button, Card, Checkbox, Dialog, EmptyState, FormField, Input, Select, Switch, Tabs, Textarea } from './index';

/**
 * Structural accessibility rules (names, roles, labels, ARIA validity, headings). Colour contrast cannot be computed without layout,
 * so it is covered by src/styles/tokens.test.ts (values) and tests/e2e/gallery.spec.ts (real browser, both themes).
 */
async function violations(container: Element) {
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

describe('primitives have no structural accessibility violations', () => {
  it('buttons in every variant, size and state', async () => {
    const { container } = render(<div>{(['primary', 'secondary', 'quiet', 'danger'] as const).map((v) => <Button key={v} variant={v}>{v}</Button>)}<Button size="sm">Small</Button><Button size="lg">Large</Button><Button loading>Saving</Button><Button disabled>Disabled</Button><Button aria-label="Close">×</Button></div>);
    expect(await violations(container)).toEqual([]);
  });
  it('form fields, controls and error states', async () => {
    const { container } = render(<form>
      <FormField label="Email" hint="We never share it" required>{(c) => <Input type="email" {...c} />}</FormField>
      <FormField label="Name" error="Enter your name">{(c) => <Input {...c} />}</FormField>
      <FormField label="Subject">{(c) => <Select {...c}><option>Polity</option><option>Economy</option></Select>}</FormField>
      <FormField label="Notes">{(c) => <Textarea {...c} />}</FormField>
      <Checkbox label="Remember me" description="On this device" />
      <Switch checked onCheckedChange={() => {}} label="Dark theme" description="Easier at night" />
    </form>);
    expect(await violations(container)).toEqual([]);
  });
  it('alerts, badges, cards, empty state and tabs', async () => {
    const { container } = render(<main>
      <Alert tone="danger" title="Could not save">Try again.</Alert><Alert tone="info" title="Note" onDismiss={() => {}} />
      <Badge tone="success">Published</Badge>
      <Card as="section" aria-labelledby="h"><h2 id="h">Progress</h2></Card>
      <EmptyState title="Nothing yet" description="Come back later." action={<Button>Browse</Button>} headingLevel={2} />
      <Tabs label="Sections" tabs={[{ id: 'a', label: 'One', panel: <p>One</p> }, { id: 'b', label: 'Two', panel: <p>Two</p> }]} />
    </main>);
    expect(await violations(container)).toEqual([]);
  });
  it('an open dialog', async () => {
    render(<Dialog open onClose={() => {}} title="Discard changes?" description="Your edits will be lost." footer={<Button>OK</Button>}><Input aria-label="Reason" /></Dialog>);
    expect(await violations(document.body)).toEqual([]);
  });
});

describe('the check itself', () => {
  it('does catch a real problem (so a clean result means something)', async () => {
    const { container } = render(<div><button type="button" /><input /></div>);
    const found = await violations(container);
    expect(found.some((v) => v.startsWith('button-name'))).toBe(true);
    expect(found.some((v) => v.startsWith('label'))).toBe(true);
  });
});
