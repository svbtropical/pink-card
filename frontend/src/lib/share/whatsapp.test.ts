import { describe, it, expect } from 'vitest';
import { whatsappShareUrl } from './whatsapp';

describe('whatsappShareUrl', () => {
  it('points at the WhatsApp chat picker', () => {
    expect(whatsappShareUrl('hola')).toBe('https://wa.me/?text=hola');
  });

  it('round-trips the message exactly', () => {
    const message = '⚽ Entrenamiento GMadrid Fútbol Sala\n🔴 Equipo Javi\n• Zack';
    const url = new URL(whatsappShareUrl(message));
    expect(url.searchParams.get('text')).toBe(message);
  });

  it('percent-encodes the line breaks rather than dropping them', () => {
    expect(whatsappShareUrl('a\nb')).toContain('%0A');
  });

  it('encodes characters that would otherwise split the query', () => {
    const url = new URL(whatsappShareUrl('a&b=c#d'));
    expect(url.searchParams.get('text')).toBe('a&b=c#d');
  });
});
