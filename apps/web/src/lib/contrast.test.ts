/**
 * Tests for: apps/web/src/lib/contrast.ts
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Module: contrast
 * Covers criteria: #14 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance } from '@/lib/contrast';

describe('relativeLuminance', () => {
  it('is 0 for black, 1 for white and weighs the channels', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#ff0000')).toBeCloseTo(0.2126, 4);
    expect(relativeLuminance('#00ff00')).toBeCloseTo(0.7152, 4);
    expect(relativeLuminance('#0000ff')).toBeCloseTo(0.0722, 4);
  });

  it('ignores the case of the hex digits', () => {
    expect(relativeLuminance('#ABCDEF')).toBeCloseTo(relativeLuminance('#abcdef'), 10);
  });
});

describe('contrastRatio', () => {
  it('is 21 for black on white and 1 for equal colours', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#7d5411', '#7d5411')).toBeCloseTo(1, 5);
  });

  it('does not depend on which colour is the foreground', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(contrastRatio('#000000', '#ffffff'), 10);
  });

  it('matches known WCAG values', () => {
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it.each(['#fff', 'ffffff', 'red', '#12345g', '#1234567', ''])('throws on %j', (bad) => {
    expect(() => contrastRatio(bad, '#ffffff')).toThrow(Error);
    expect(() => contrastRatio('#ffffff', bad)).toThrow(Error);
  });
});
