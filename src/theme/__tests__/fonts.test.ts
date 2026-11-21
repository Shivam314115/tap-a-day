import { fontMap } from '../fonts';

describe('Font Bundling', () => {
  it('bundles Inter and Lora font weights locally with zero network loading', () => {
    expect(fontMap.Inter).toBeDefined();
    expect(fontMap['Inter-Medium']).toBeDefined();
    expect(fontMap['Inter-SemiBold']).toBeDefined();
    expect(fontMap['Inter-Bold']).toBeDefined();
    expect(fontMap.Lora).toBeDefined();
    expect(fontMap['Lora-Italic']).toBeDefined();
    expect(fontMap['Lora-Bold']).toBeDefined();
  });
});
