import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Checkbox } from './Checkbox';
import { FormField } from './FormField';
import { Input, Select, Textarea } from './controls';
import { Switch } from './Switch';
import { useState } from 'react';

describe('FormField wiring', () => {
  it('connects the label, hint and control', () => {
    render(<FormField label="Email" hint="We never share it">{(c) => <Input {...c} />}</FormField>);
    const input = screen.getByLabelText('Email');
    expect(input.tagName).toBe('INPUT');
    const hint = screen.getByText('We never share it');
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });
  it('announces an error, marks the control invalid and keeps the hint described', () => {
    render(<FormField label="Name" hint="As on your ID" error="Enter your name">{(c) => <Input {...c} />}</FormField>);
    const input = screen.getByLabelText('Name');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Enter your name');
    const described = input.getAttribute('aria-describedby')!.split(' ');
    expect(described).toContain(alert.id);
    expect(described).toContain(screen.getByText('As on your ID').id);
  });
  it('marks required fields to the user and to assistive technology', () => {
    render(<FormField label="Subject" required>{(c) => <Select {...c}><option value="">Choose</option><option>Polity</option></Select>}</FormField>);
    const select = screen.getByLabelText(/Subject/) as HTMLSelectElement;
    expect(select.required).toBe(true);
    expect(select.tagName).toBe('SELECT');
  });
  it('gives each field its own ids', () => {
    render(<><FormField label="A">{(c) => <Input {...c} />}</FormField><FormField label="B">{(c) => <Textarea {...c} />}</FormField></>);
    expect(screen.getByLabelText('A').id).not.toBe(screen.getByLabelText('B').id);
  });
});

describe('controls', () => {
  it('accept typing and pass attributes through', async () => {
    const onChange = vi.fn();
    render(<Input aria-label="Search" placeholder="Search" onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Search'), 'abc');
    expect(onChange).toHaveBeenCalledTimes(3);
  });
  it('select changes value by keyboard', async () => {
    render(<Select aria-label="Paper"><option value="a">One</option><option value="b">Two</option></Select>);
    await userEvent.selectOptions(screen.getByLabelText('Paper'), 'b');
    expect((screen.getByLabelText('Paper') as HTMLSelectElement).value).toBe('b');
  });
  it('Textarea defaults to a usable height', () => {
    render(<Textarea aria-label="Notes" />);
    expect(screen.getByLabelText('Notes').getAttribute('rows')).toBe('4');
  });
});

describe('Checkbox', () => {
  it('toggles by clicking its label and by Space, and describes itself', async () => {
    render(<Checkbox label="Remember me" description="On this device only" />);
    const box = screen.getByRole('checkbox', { name: 'Remember me' }) as HTMLInputElement;
    expect(box.getAttribute('aria-describedby')).toBe(screen.getByText('On this device only').id);
    await userEvent.click(screen.getByText('Remember me'));
    expect(box.checked).toBe(true);
    box.focus();
    await userEvent.keyboard(' ');
    expect(box.checked).toBe(false);
  });
});

describe('Switch', () => {
  function Demo({ onChange }: { onChange?: (v: boolean) => void }) {
    const [on, setOn] = useState(false);
    return <Switch checked={on} onCheckedChange={(v) => { setOn(v); onChange?.(v); }} label="Dark theme" description="Easier on the eyes at night" />;
  }
  it('is a switch with a name, a description and a state', () => {
    render(<Demo />);
    const sw = screen.getByRole('switch', { name: 'Dark theme' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(sw.getAttribute('aria-describedby')).toBe(screen.getByText('Easier on the eyes at night').id);
  });
  it('toggles with the mouse, Space and Enter and reports each change', async () => {
    const onChange = vi.fn();
    render(<Demo onChange={onChange} />);
    const sw = screen.getByRole('switch');
    await userEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
    sw.focus();
    await userEvent.keyboard(' ');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    await userEvent.keyboard('{Enter}');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([true, false, true]);
  });
  it('cannot be toggled when disabled', async () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onCheckedChange={onChange} label="Locked" disabled />);
    await userEvent.click(screen.getByRole('switch'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
