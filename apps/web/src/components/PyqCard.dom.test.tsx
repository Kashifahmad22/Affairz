import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PyqCard, PyqChips } from './PyqCard';

const card = (props: Partial<Parameters<typeof PyqCard>[0]> = {}) => render(<MemoryRouter><PyqCard id="q9" variant="strip" paperLine="2023 · GS Paper I" chips={<PyqChips />} text="  A question\n\n\nwith spacing " {...props} /></MemoryRouter>);

describe('PyqCard', () => {
  it('links to the question and shows the paper line and the question text', () => {
    card();
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/pyqs/q9');
    expect(screen.getByText('2023 · GS Paper I')).toBeTruthy();
  });
  it('makes the question a heading only in the list variant', () => {
    const { unmount } = card({ variant: 'list' });
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy();
    unmount();
    card({ variant: 'related' });
    expect(screen.queryByRole('heading')).toBeNull();
  });
  it('puts the note under the paper line and the detail under the tags', () => {
    card({ note: <span>NOTE</span>, detail: <span>DETAIL</span> });
    const order = [...screen.getByRole('link').children].map((child) => child.textContent);
    expect(order[0]).toBe('2023 · GS Paper I');
    expect(order[1]).toBe('NOTE');
    expect(order[order.length - 2]).toBe('DETAIL');
  });
});

describe('PyqChips', () => {
  it('shows nothing for a plain static question, and never a Descriptive tag', () => {
    const { container } = render(<PyqChips format="DESCRIPTIVE" level={0} />);
    expect(container.querySelectorAll('span')).toHaveLength(0);
  });
  it('shows the style, how current the topic is, and its kind, in that order', () => {
    const { container } = render(<PyqChips format="MULTIPLE_STATEMENTS" level={2} type="SPORTS" levelPrefix="Current affairs · " />);
    expect([...container.querySelectorAll('span')].map((span) => span.textContent)).toEqual(['Statement-wise', 'Current affairs · Pure current event', 'Sports']);
  });
  it('shows the kind only when the question is current affairs', () => {
    const { container } = render(<PyqChips level={0} type="SPORTS" />);
    expect(container.querySelectorAll('span')).toHaveLength(0);
  });
  it('puts the reason first, as on an article page', () => {
    const { container } = render(<PyqChips reason="Same subject" format="SINGLE_CORRECT" />);
    expect([...container.querySelectorAll('span')].map((span) => span.textContent)).toEqual(['Same subject', 'Single question']);
  });
});
