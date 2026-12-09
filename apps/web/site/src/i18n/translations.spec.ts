import { describe, expect, it } from 'vitest';

import { esContent } from '../content/content-es';

import es from './es.json';
import { createTranslator, defaultLocale, getPagePath, locales, stripHtml } from './translations';

describe('translations', () => {
  it('exposes the supported locales', () => {
    expect(defaultLocale).toBe('en');
    expect(locales).toEqual(['en', 'es']);
  });

  it('creates locale-aware translators', () => {
    const translateEn = createTranslator('en');
    const translateEs = createTranslator('es');

    expect(translateEn('navHome')).toBe('// HOME');
    expect(translateEs('navHome')).toBe('// INICIO');
  });

  it('builds page paths for the default and translated locales', () => {
    expect(getPagePath('en', 'home')).toBe('/');
    expect(getPagePath('en', 'projects')).toBe('/projects/');
    expect(getPagePath('es', 'resume')).toBe('/es/resume/');
  });

  it('strips html tags from rich strings', () => {
    expect(stripHtml('<strong>Hello</strong>   <em>world</em>')).toBe('Hello world');
  });

  it.each([
    ['es.json', Object.values(es).join('\n')],
    ['content-es.ts', JSON.stringify(esContent)],
  ])('keeps required accents in %s', (_file, copy) => {
    const unaccented =
      /(?<!\p{L})(?:anos|aplicacion|automatizacion|codigo|curriculum|direccion|diseno|ejecucion|espanol|ingenieria|integracion|lider|lideres|mentoria|migracion|pagina|produccion|seleccion|tecnic[oa]s?|tecnologias?)(?!\p{L})/giu;

    expect(copy.match(unaccented) ?? []).toEqual([]);
  });
});
