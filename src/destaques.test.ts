import { readFileSync } from 'node:fs';

import { defineTemplate, formatCatalogue, parseManifest } from '@tyto/core';
import { compileTemplate } from '@tyto/template-kit/testing';
import { describe, expect, it } from 'vitest';

import { build as buildEngineering } from './engenharia.js';
import { BOLD, DESTAQUE_DEFAULT, build as buildHouse } from './template.js';

import type { Diagnostic, Frame, SceneNode, TemplateBuild, TextNode } from '@tyto/core';
import type { CompileTemplateOptions } from '@tyto/template-kit/testing';

/**
 * TYTO-896: the highlight colours every Tyto template shares, `destaque`, `destaque-2` and
 * `destaque-3`, paint `**…**` and `{cor:destaque…}` in the statement, the options and the
 * answer only (the coordinator's call B); the cover and the sign-off keep their words' colours.
 * Left at their default they paint nothing. A brief's own `colors:` (Tyto ADR 0233) draws a
 * free name, never one of the template's.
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

const COVER = '::lamina {capa}\n  {cor:destaque}PROVA{/} **2026** Vale\n\n';
const STATEMENT = [
  '::lamina',
  '  Qual **viga** recebe a {cor:destaque}carga{/}, o {cor:destaque-2}peso{/} e o {cor:destaque-3}vento{/}?',
  '  A) A **longarina**.',
  '  B) A {cor:destaque}transversina{/}.',
  '',
].join('\n');
const ANSWER = [
  '::lamina {resposta}',
  '  Letra A',
  '  A **longarina** leva a {cor:destaque-2}carga{/} aos pilares.',
  '',
].join('\n');
/** The house reads its sign-off from `fecho`, the engineering frame from its slide's lines. */
const SIGN_OFF: Record<Name, { readonly header: string; readonly body: string }> = {
  'questao-estrategica': {
    header: 'fecho: |\n  {cor:destaque}Valeu{/} sempre\n  Até a **próxima** vez.\n',
    body: '::lamina {fecho}\n',
  },
  'questao-engenharia': { header: '', body: '::lamina {fecho}\n  {cor:destaque}Valeu{/} sempre\n' },
};
const TITLE = 'titulo: Questão **de** {cor:destaque}fixação{/}\n';

async function compiled(
  name: Name,
  header = '',
  options: Pick<CompileTemplateOptions, 'values'> = {},
  /** The name the cover's and the sign-off's `{cor:…}` take, `destaque` as written above. */
  elsewhere = 'destaque',
): Promise<{ readonly slides: Frame[]; readonly diagnostics: readonly Diagnostic[] }> {
  const renamed = (text: string) => text.replaceAll('{cor:destaque}', `{cor:${elsewhere}}`);
  const header0 = `${renamed(TITLE)}${renamed(SIGN_OFF[name].header)}${header}`;
  const result = await compileTemplate({
    brief: [
      `---\ntemplate: ${name}\nformats: [grid]\n${header0}---`,
      renamed(COVER),
      STATEMENT,
      ANSWER,
      renamed(SIGN_OFF[name].body),
    ].join('\n'),
    template: TEMPLATES[name],
    formats,
    ...options,
  });
  if (!result.ok) throw new Error(result.error.map((item) => item.message).join('\n'));
  return {
    slides: result.value.scene.artworks.flatMap((artwork) => artwork.frames),
    diagnostics: result.diagnostics ?? [],
  };
}

function nodes(node: Frame | SceneNode): SceneNode[] {
  const children = 'children' in node ? node.children : [];
  return [
    ...('kind' in node && node.kind !== undefined ? [node as SceneNode] : []),
    ...children.flatMap(nodes),
  ];
}

function hexOf(paint: unknown): string {
  const { r, g, b } = (paint as { color: { r: number; g: number; b: number } }).color;
  return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/** The colour and weight of the run holding `words`, in the text called `name` on `slide`. */
function runOf(slide: Frame | undefined, name: string, words: string) {
  const text = (slide === undefined ? [] : nodes(slide)).find(
    (node): node is TextNode => node.kind === 'text' && node.name === name,
  );
  const piece = (text?.runs ?? []).find(
    (item) => item.kind === 'text' && item.text.trim() === words,
  );
  return piece?.kind === 'text' ? { color: hexOf(piece.color), weight: piece.weight } : undefined;
}

/** Every place a highlight is written in the briefs above: slide, text, words. */
const PAPER = [
  [1, 'enunciado', 'viga', 'destaque'],
  [1, 'enunciado', 'carga', 'destaque'],
  [1, 'enunciado', 'peso', 'destaque-2'],
  [1, 'enunciado', 'vento', 'destaque-3'],
  [1, 'alternativa-1', 'longarina', 'destaque'],
  [1, 'alternativa-2', 'transversina', 'destaque'],
  [2, 'explicacao', 'longarina', 'destaque'],
  [2, 'explicacao', 'carga', 'destaque-2'],
] as const;

/** The cover's and the sign-off's highlights, each beside a plain word of the same text. */
const ELSEWHERE = [
  [0, 'titulo', 'fixação', 'Questão'],
  [0, 'titulo', 'de', 'Questão'],
  [0, 'prova', 'PROVA', 'Vale'],
  [0, 'prova', '2026', 'Vale'],
  [3, 'fecho-titulo', 'Valeu', 'sempre'],
] as const;

const SET = { destaque: '#e30613', 'destaque-2': '#1a7f37', 'destaque-3': '#8250df' } as const;

const values = (set: Readonly<Record<string, string>>) =>
  Object.fromEntries(Object.entries(set).map(([key, value]) => [key, { value }]));

describe.each(Object.keys(TEMPLATES) as Name[])('%s: the destaque colours (TYTO-896)', (name) => {
  it('paints nothing at the defaults: every highlight on paper in its words’ own colour', async () => {
    const { slides } = await compiled(name);
    for (const [slide, text, words] of PAPER) {
      expect(runOf(slides[slide], text, words), `${text} ${words}`).toEqual({
        color: DESTAQUE_DEFAULT,
        weight: BOLD,
      });
    }
  });

  it('paints a set destaque, destaque-2 and destaque-3 in the statement, the options and the answer', async () => {
    const { slides } = await compiled(name, '', { values: values(SET) });
    for (const [slide, text, words, value] of PAPER) {
      expect(runOf(slides[slide], text, words), `${text} ${words}`).toEqual({
        color: SET[value],
        weight: BOLD,
      });
    }
  });

  it('takes destaque from the brief’s frontmatter, and an unset destaque-2 follows it', async () => {
    const { slides } = await compiled(name, "destaque: '#e30613'\n");
    expect(runOf(slides[1], 'enunciado', 'viga')?.color).toBe('#e30613');
    // A `{cor:…}` name is drawn like `**…**` (the family's `like: 'bold'`), so a name left at
    // its default takes `destaque`'s colour, as in voce-conhece.
    expect(runOf(slides[1], 'enunciado', 'peso')?.color).toBe('#e30613');
  });

  it('keeps the cover’s and the sign-off’s words in their own colour, with every destaque set', async () => {
    const { slides } = await compiled(name, '', { values: values(SET) });
    for (const [slide, text, words, plain] of ELSEWHERE) {
      expect(runOf(slides[slide], text, words)?.color, `${text} ${words}`).toBe(
        runOf(slides[slide], text, plain)?.color,
      );
    }
  });

  it('keeps a brief’s colour off the cover and the sign-off, as destaque, unreported', async () => {
    const { slides, diagnostics } = await compiled(
      name,
      "colors:\n  marca: '#123abc'\n",
      {},
      'marca',
    );
    for (const [slide, text, words, plain] of ELSEWHERE) {
      expect(runOf(slides[slide], text, words)?.color, `${text} ${words}`).toBe(
        runOf(slides[slide], text, plain)?.color,
      );
    }
    expect(diagnostics.filter((item) => item.code === 'W_TEMPLATE_MARK_UNKNOWN')).toEqual([]);
  });

  it('reports a name nobody defines once per slide, on the cover and the sign-off too', async () => {
    const { diagnostics } = await compiled(name, '', {}, 'roxo');
    // The cover writes it in the title and in the exam's lines, laid at many sizes.
    expect(
      diagnostics
        .filter((item) => item.code === 'W_TEMPLATE_MARK_UNKNOWN')
        .map((item) => /lamina-\d+/.exec(item.message)?.[0]),
    ).toEqual(['lamina-1', 'lamina-4']);
  });

  // P62 of the perturbation phase: the destaque names dropped from the cover's highlights.
  it('knows every {cor:destaque…} name at the defaults, on the cover and the sign-off too', async () => {
    const { diagnostics } = await compiled(name);

    expect(diagnostics.filter((item) => item.code === 'W_TEMPLATE_MARK_UNKNOWN')).toEqual([]);
  });

  // On the deep colour the `deep-mark-cor-*` colours are laid over last, so this holds even
  // with U3 (the brief's names laid over the template's); the sign-off's paragraph, on paper,
  // is where U3 shows (below).
  it('keeps a template colour on the cover when the brief’s `colors:` names it too', async () => {
    const own = await compiled(name, '', {}, 'azul');
    const renamed = await compiled(name, "colors:\n  azul: '#abcdef'\n", {}, 'azul');
    const color = (found: typeof own) => runOf(found.slides[0], 'prova', 'PROVA')?.color;

    expect(color(renamed)).toBe(color(own));
    expect(color(own)).not.toBe(runOf(own.slides[0], 'prova', 'Vale')?.color);
  });

  it('draws a brief’s free colour name, and never takes a template name over', async () => {
    const { slides, diagnostics } = await compiled(
      name,
      "colors:\n  marca: '#123abc'\n  destaque: '#abcdef'\n  azul: '#abcdef'\n",
    );
    const brief = await compileTemplate({
      brief: [
        `---\ntemplate: ${name}\nformats: [grid]\ncolors:\n  marca: '#123abc'\n---`,
        '::lamina',
        '  A {cor:marca}marca{/}, o {cor:destaque}destaque{/}, o {cor:azul}azul{/} e o {cor:roxo}roxo{/}.',
        '  A) Uma.',
        '',
      ].join('\n'),
      template: TEMPLATES[name],
      formats,
    });
    if (!brief.ok) throw new Error(brief.error.map((item) => item.message).join('\n'));
    const [statement] = brief.value.scene.artworks.flatMap((artwork) => artwork.frames);

    expect(runOf(statement, 'enunciado', 'marca')).toEqual({ color: '#123abc', weight: BOLD });
    expect(runOf(statement, 'enunciado', 'destaque')?.color).toBe(DESTAQUE_DEFAULT);
    // The brief's `destaque` and `azul` change nothing: the template's names win (ADR 0233).
    expect(runOf(slides[1], 'enunciado', 'carga')?.color).toBe(DESTAQUE_DEFAULT);
    // No `{cor:destaque…}` is unknown, on paper or on the cover; the control, a name nobody
    // defines, is reported once.
    const unknown = (found: readonly Diagnostic[] | undefined) =>
      (found ?? []).filter((item) => item.code === 'W_TEMPLATE_MARK_UNKNOWN');
    expect(unknown(diagnostics)).toEqual([]);
    expect(unknown(brief.diagnostics).map((item) => item.message)).toEqual([
      expect.stringContaining('roxo'),
    ]);
  });
});

/** questao-estrategica's sign-off paragraph, the lines under `fecho:`'s first (P61b, U4, P68b). */
describe('questao-estrategica: the sign-off’s paragraph (TYTO-896)', () => {
  async function paragraph(header: string, options: Pick<CompileTemplateOptions, 'values'> = {}) {
    const result = await compileTemplate({
      brief: [
        '---',
        'template: questao-estrategica',
        'formats: [grid]',
        'fecho: |',
        '  Valeu',
        '  Até a **próxima** {cor:marca}vez{/} sempre {cor:azul}azul{/}.',
        `${header}---`,
        '::lamina\n  Qual?\n  A) Uma.\n',
        '::lamina {fecho}\n',
      ].join('\n'),
      template: TEMPLATES['questao-estrategica'],
      formats,
      ...options,
    });
    if (!result.ok) throw new Error(result.error.map((item) => item.message).join('\n'));
    return result.value.scene.artworks.flatMap((artwork) => artwork.frames)[1];
  }

  // P61b: the paragraph painted as the paper's words are.
  it('keeps `**…**` in the words’ colour with every destaque set', async () => {
    const slide = await paragraph('', { values: values(SET) });

    expect(runOf(slide, 'fecho-texto', 'próxima')?.color).toBe(
      runOf(slide, 'fecho-texto', 'Até a')?.color,
    );
  });

  // U4: a brief's own colour painted there.
  it('keeps a brief’s colour off it', async () => {
    const slide = await paragraph("colors:\n  marca: '#123abc'\n");

    expect(runOf(slide, 'fecho-texto', 'vez')?.color).toBe(
      runOf(slide, 'fecho-texto', 'Até a')?.color,
    );
  });

  // A guard, not a catch: U3 (the brief's names laid over the template's) is equivalent, as
  // the kit reads each template name's colour again from its `mark-cor-<name>` value.
  it('keeps a template colour when the brief’s `colors:` names it too', async () => {
    const slide = await paragraph("colors:\n  azul: '#abcdef'\n");

    expect(runOf(slide, 'fecho-texto', 'azul')?.color).toBe('#2f628a');
  });

  // P68b: its highlight weight not snapped to a declared face.
  it('draws a configured highlight weight at the nearest declared face', async () => {
    const slide = await paragraph('', { values: { 'highlight-weight': { value: 650 } } });

    expect(runOf(slide, 'fecho-texto', 'próxima')?.weight).toBe(BOLD);
  });
});
