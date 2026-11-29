import { readFileSync } from 'node:fs';

import { defineTemplate, formatCatalogue, noBrandKit, parseManifest } from '@tyto/core';
import { compileTemplate } from '@tyto/template-kit/testing';
import { describe, expect, it } from 'vitest';

import { build as buildEngineering } from './engenharia.js';
import { NUMBER_DEFAULTS, build as buildHouse } from './template.js';

import type {
  AssetRef,
  AssetResolver,
  FaceCache,
  Frame,
  RichText,
  SceneNode,
  SuppliedValues,
  TemplateBuild,
  TemplateContext,
  TextNode,
} from '@tyto/core';

/**
 * What the perturbation phase of TYTO-896 found no test catching: each test below fails under
 * one or more edits of `src/template.ts` or `src/engenharia.ts` that the rest of the suite
 * passed. The perturbation each one answers is named in its comment.
 */

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const formats = formatCatalogue({ grid: { w: 1080, h: 1350, kind: 'grid' } });

function templateOf(name: string, build: TemplateBuild) {
  const manifest = parseManifest(read(`../templates/${name}/manifest.yaml`), 'manifest.yaml');
  if (!manifest.ok) throw new Error(manifest.error.map((item) => item.message).join('\n'));
  return defineTemplate(manifest.value, build);
}

const TEMPLATES = {
  'questao-estrategica': templateOf('questao-estrategica', buildHouse),
  'questao-engenharia': templateOf('questao-engenharia', buildEngineering),
} as const;

type Name = keyof typeof TEMPLATES;

/** Any image the brief names is found, with the `w x h` its name carries (Tyto ADR 0158). */
const anyImage: AssetResolver = {
  base: '.',
  resolve: (reference) => {
    const [, w, h] = /(\d+)x(\d+)/.exec(reference) ?? [];
    return Promise.resolve({
      id: reference,
      source: 'file',
      path: reference,
      hash: reference,
      ...(w === undefined || h === undefined ? {} : { size: { w: Number(w), h: Number(h) } }),
    });
  },
};

/** A face whose every character is half an em wide, standing in for CircularXX (as rhythm's). */
const halfEm: FaceCache = {
  get: (face) =>
    face.family === 'CircularXX'
      ? { advance: (characters: string) => characters.length * 0.5, contentHeight: 1 }
      : undefined,
};

interface Options {
  readonly header?: string;
  readonly values?: SuppliedValues;
  readonly measured?: boolean;
}

async function compiled(name: Name, slides: string, options: Options = {}) {
  const result = await compileTemplate({
    brief: `---\ntemplate: ${name}\nformats: [grid]\n${options.header ?? ''}---\n${slides}`,
    template: TEMPLATES[name],
    formats,
    assets: anyImage,
    ...(options.values === undefined ? {} : { values: options.values }),
    ...(options.measured === true ? { faces: halfEm } : {}),
  });
  if (!result.ok) throw new Error(result.error.map((item) => item.message).join('\n'));
  return {
    slides: result.value.scene.artworks.flatMap((artwork) => artwork.frames),
    diagnostics: result.diagnostics ?? [],
  };
}

/** Every node of a slide, each at its place on the slide (a group's offset summed in). */
function nodes(node: Frame | SceneNode, x = 0, y = 0): SceneNode[] {
  const own =
    'kind' in node && node.kind !== undefined
      ? ({
          ...node,
          transform: { ...node.transform, x: x + node.transform.x, y: y + node.transform.y },
        } as SceneNode)
      : undefined;
  const origin = own?.transform ?? { x, y };
  const children = 'children' in node ? node.children : [];
  return [
    ...(own === undefined ? [] : [own]),
    ...children.flatMap((child) => nodes(child, origin.x, origin.y)),
  ];
}

function find(slide: Frame | undefined, name: string): SceneNode {
  const found = slide === undefined ? undefined : nodes(slide).find((node) => node.name === name);
  if (found === undefined) throw new Error(`no ${name}`);
  return found;
}

function textNamed(slide: Frame | undefined, name: string): TextNode {
  const found = find(slide, name);
  if (found.kind !== 'text') throw new Error(`${name} is no text`);
  return found;
}

const words = (node: TextNode): string =>
  node.runs.map((piece) => (piece.kind === 'text' ? piece.text : '\n')).join('');

const sizeOf = (node: TextNode): number => {
  const first = node.runs.find((piece) => piece.kind === 'text');
  return first?.kind === 'text' ? first.size : 0;
};

const lineCount = (node: TextNode): number =>
  node.runs.filter((piece) => piece.kind === 'break').length + 1;

const overflows = (found: { readonly diagnostics: readonly { code: string; message: string }[] }) =>
  found.diagnostics.filter((item) => item.code === 'W_TEMPLATE_OVERFLOW');

/** The house's exam lines: capitals 573 px down, 129 px apart at 93.28, 268 px over the foot. */
const EXAM = { capTop: 573, lineHeight: 129 / 93.28, fromFoot: 268 } as const;
/** CircularXX's capitals, in em: the kit's default metrics. */
const CAP_HEIGHT = 0.709;
/** The house's seal band (TYTO-201). */
const SEAL = 140;

/** The largest whole size whose `lines` exam lines end their capitals over `foot`'s bottom. */
const examSize = (lines: number, foot: number): number =>
  Math.min(
    NUMBER_DEFAULTS['exam-ceiling'],
    Math.floor((foot - EXAM.fromFoot - EXAM.capTop) / ((lines - 1) * EXAM.lineHeight + CAP_HEIGHT)),
  );

const examOf = (lines: readonly string[]) =>
  `::lamina {capa}\n${lines.map((line) => `  ${line}\n`).join('')}`;

describe('what the perturbation phase found uncaught (TYTO-896)', () => {
  describe('the seal (TYTO-201)', () => {
    const middle = '::lamina\n  Qual?\n  A) Uma.\n  B) Outra.\n\n';

    // P5 (engineering foot from the slide, not the sealed page), P11 (its signature not lifted).
    it('lifts the engineering signature on the last slide by the seal’s band', async () => {
      const signatureY = async (header: string) => {
        const { slides } = await compiled('questao-engenharia', `${middle}${middle}`, { header });
        return find(slides.at(-1), 'assinatura').transform.y;
      };

      expect((await signatureY('')) - (await signatureY('selo: ./selo.png\n'))).toBe(SEAL);
    });

    // P40b: the statement's room ignores the seal.
    it('measures a last statement’s overflow to the seal’s top, 140 more than without it', async () => {
      const many = Array.from(
        { length: 26 },
        (_, index) => `  ${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[index]}) Uma opção.`,
      ).join('\n');
      const overflow = async (header: string) => {
        const found = await compiled(
          'questao-estrategica',
          `${middle}::lamina\n  Qual?\n${many}\n`,
          {
            header,
          },
        );
        const [only] = overflows(found);
        return Number(/runs (\d+(?:\.\d+)?)px/.exec(only?.message ?? '')?.[1]);
      };

      expect((await overflow('selo: ./selo.png\n')) - (await overflow(''))).toBeCloseTo(SEAL, 6);
    });
  });

  describe('the cover’s exam lines', () => {
    // P27 (the foot check dropped), P28b (no overflow report).
    it('sets an exam too tall for the cover at its floor, and reports it once', async () => {
      const found = await compiled('questao-estrategica', examOf(Array(20).fill('X')));

      expect(sizeOf(textNamed(found.slides[0], 'prova'))).toBe(NUMBER_DEFAULTS['exam-floor']);
      expect(overflows(found)).toHaveLength(1);
    });

    // P31 (the foot without the last line's capitals), P29b (the room ignores the seal).
    it('sets the largest whole size whose last line’s capitals end over the room, a seal’s too', async () => {
      const lines = ['FGV – 2026', 'TCU', 'Auditor', 'Federal', 'Controle'];
      const size = async (header: string) =>
        sizeOf(
          textNamed(
            (await compiled('questao-estrategica', examOf(lines), { header })).slides[0],
            'prova',
          ),
        );

      expect(await size('')).toBe(examSize(lines.length, 1350));
      expect(await size('selo: ./selo.png\n')).toBe(examSize(lines.length, 1350 - SEAL));
      expect(examSize(lines.length, 1350)).toBeLessThan(NUMBER_DEFAULTS['exam-ceiling']);
    });

    // P32: the exam's lines not trimmed.
    it('cuts the spaces around an exam line’s words, inside a mark too', async () => {
      const { slides } = await compiled('questao-estrategica', examOf(['{cor:azul} PROVA {/}']));

      expect(words(textNamed(slides[0], 'prova'))).toBe('PROVA');
    });

    // P24: the sizes start from the ceiling itself, not the whole pixel under it.
    it('tries whole pixels from under a fractional ceiling', async () => {
      const { slides } = await compiled('questao-estrategica', examOf(['FGV']), {
        values: { 'exam-ceiling': { value: 100.5 } },
      });

      expect(sizeOf(textNamed(slides[0], 'prova'))).toBe(100);
    });

    // P25: the size that keeps every written line on one line is never preferred.
    it('shrinks a measured exam line to keep it on one line, though a wrapped one would fit', async () => {
      const { slides } = await compiled(
        'questao-estrategica',
        examOf(['ABCD EFGH IJKL MNOP QRST']),
        {
          measured: true,
        },
      );
      const exam = textNamed(slides[0], 'prova');

      expect(lineCount(exam)).toBe(1);
      expect(sizeOf(exam)).toBeLessThan(NUMBER_DEFAULTS['exam-ceiling']);
    });
  });

  describe('the middle slides’ column', () => {
    // P34: the statement's sizes start from the ceiling itself, not the whole pixel under it.
    it('tries a statement at whole pixels from under a fractional ceiling', async () => {
      const { slides } = await compiled('questao-estrategica', '::lamina\n  Qual?\n  A) Uma.\n', {
        values: { 'statement-ceiling': { value: 47.5 } },
      });

      expect(sizeOf(textNamed(slides[0], 'enunciado'))).toBe(47);
    });

    // P36: the configured gap floor ignored.
    it('shrinks a statement further for a larger configured gap floor', async () => {
      const long = `::lamina\n  ${'Uma frase longa do enunciado. '.repeat(14)}\n  A) Uma.\n  B) Outra.\n`;
      const size = async (values: SuppliedValues) =>
        sizeOf(
          textNamed(
            (await compiled('questao-estrategica', long, { values })).slides[0],
            'enunciado',
          ),
        );

      expect(await size({ 'gap-floor': { value: 3 } })).toBeLessThan(await size({}));
    });

    // P52b: the gap over and under a statement's picture weighed as the options' gap.
    it('spaces a statement’s picture by the frame’s gap, 48 against the label’s 70', async () => {
      const { slides } = await compiled(
        'questao-estrategica',
        '::lamina\n  Qual destas?\n::imagem ./900x300.png\n  A) Uma.\n  B) Outra.\n',
        { measured: true },
      );
      const slide = slides[0];
      const label = textNamed(slide, 'rotulo');
      const statement = textNamed(slide, 'enunciado');
      const capTopOf = (node: TextNode) =>
        node.transform.y + sizeOf(node) * ((node.lineHeight - 1) / 2 + (0.75 - CAP_HEIGHT));
      const baselineOf = (node: TextNode) =>
        capTopOf(node) +
        (lineCount(node) - 1) * sizeOf(node) * node.lineHeight +
        sizeOf(node) * CAP_HEIGHT;
      const over = capTopOf(label) - 127;
      const picture = find(slide, 'moldura').transform.y - baselineOf(statement);

      expect(picture / over).toBeCloseTo(48 / 70, 1);
    });
  });

  describe('pictures', () => {
    // P46: the frame's white area drawn in the frame's ink.
    it('draws the frame’s white area apart from its ink', async () => {
      const { slides } = await compiled(
        'questao-estrategica',
        '::lamina\n  Qual?\n::imagem ./900x300.png\n  A) Uma.\n',
      );
      const paper = find(slides[0], 'fundo-imagem');
      const frame = find(slides[0], 'moldura');
      if (paper.kind !== 'rect' || frame.kind !== 'rect') throw new Error('the frame is drawn');

      expect(paper.fill).not.toEqual(frame.fill);
    });

    // P48: the cover's picture fitted whole instead of covering the slide.
    it.each(Object.keys(TEMPLATES) as Name[])(
      'covers %s’s cover with its picture',
      async (name) => {
        const { slides } = await compiled(name, '::lamina {capa}\n  FGV\n', {
          header: 'fundo: ./300x900.png\n',
        });
        const picture = find(slides[0], 'fundo');

        expect(picture.kind === 'image' ? picture.fit : picture.kind).toBe('cover');
      },
    );

    // P53: a host that hands no order of blocks gets its picture before the text.
    it('draws the picture of a host that hands no order of blocks, after the text', () => {
      const range = { start: 0, end: 1 };
      const value: RichText = [{ kind: 'text', value: 'Qual?', range }];
      const asset: AssetRef = {
        id: 'p',
        source: 'file',
        path: 'p.png',
        hash: 'p',
        size: { w: 900, h: 300 },
      };
      const context = {
        format: 'grid',
        size: { w: 1080, h: 1350 },
        idPrefix: 'artwork-0-grid',
        artwork: { id: 'artwork-0', index: 0, count: 2 },
        slots: {
          lamina: { name: 'lamina', value: { kind: 'rich-text', text: value }, adjustments: [] },
          imagem: { name: 'imagem', value: { kind: 'image', asset }, adjustments: [] },
        },
        adjustments: {},
        values: {},
        brand: noBrandKit,
        measure: () => undefined,
        report: () => undefined,
      } as unknown as TemplateContext;
      const names = nodes(buildHouse(context) as unknown as Frame).map((node) => node.name);

      expect(names).toContain('moldura');
      expect(names.indexOf('moldura')).toBeGreaterThan(names.indexOf('enunciado'));
    });
  });

  describe('the engineering sign-off', () => {
    // P76b: the sign-off's written title not trimmed.
    it('cuts the spaces around the written title’s words, inside a mark too', async () => {
      const { slides } = await compiled(
        'questao-engenharia',
        '::lamina {capa}\n  FGV\n\n::lamina {fecho}\n  {cor:azul} Valeu {/}\n',
      );

      expect(words(textNamed(slides[1], 'fecho-titulo'))).toBe('Valeu');
    });
  });
});
