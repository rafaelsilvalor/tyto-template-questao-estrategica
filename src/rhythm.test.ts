import { readFileSync } from 'node:fs';

import { type FaceCache, defineTemplate, formatCatalogue, parseManifest } from '@tyto/core';
import { plain } from '@tyto/template-kit';
import { compileTemplate } from '@tyto/template-kit/testing';
import { describe, expect, it } from 'vitest';

import { build, optionsOf } from './template.js';

import type { Frame, SceneNode, SuppliedValues, TextNode } from '@tyto/core';

/**
 * The middle slides' rhythm (Tyto ADR 0167): blocks spaced by the reference's gaps in
 * proportion, centred between the logo and the footer, and no paragraph ending on one word.
 *
 * Measured against a face whose every character is half an em wide, standing in for CircularXX,
 * which CI does not have: the line breaks are then known, so the gaps can be read off the scene.
 * What CircularXX itself does is looked at in a render, outside this repository.
 */

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = parseManifest(
  read('../templates/questao-estrategica/manifest.yaml'),
  'manifest.yaml',
);
if (!manifest.ok) throw new Error(manifest.error.map((item) => item.message).join('\n'));
const template = defineTemplate(manifest.value, build);
const formats = formatCatalogue({ grid: { w: 1080, h: 1350, kind: 'grid' } });

const faces: FaceCache = {
  get: (face) =>
    face.family === 'CircularXX'
      ? { advance: (characters: string) => characters.length * 0.5, contentHeight: 1 }
      : undefined,
};

/** The logo's foot and the footer's top: the room the middle blocks stand in. */
const ROOM = { top: 127, bottom: 1259 };
/** CircularXX's capitals and the room a line's content leaves over them, in em. */
const CAP_HEIGHT = 0.709;
const CAP_OFFSET = 0.75 - 0.709;

/** The explanation on the maintainer's screenshot, which ended on "princípio." alone. */
const EXPLANATION =
  'A gestão democrática pressupõe participação coletiva, diálogo, transparência e ' +
  'compartilhamento das decisões. Relações hierárquicas rígidas e decisões impostas ' +
  'verticalmente contrariam esse princípio.';

async function compiled(slides: string, values?: SuppliedValues) {
  const result = await compileTemplate({
    brief: `---\ntemplate: questao-estrategica\nformats: [grid]\n---\n${slides}`,
    template,
    formats,
    faces,
    ...(values === undefined ? {} : { values }),
  });
  if (!result.ok) throw new Error(result.error.map((item) => item.message).join('\n'));
  return result;
}

async function slide(slides: string, values?: SuppliedValues): Promise<Frame> {
  const result = await compiled(slides, values);
  const frame = result.value.scene.artworks[0]?.frames[0];
  if (frame === undefined) throw new Error('no frame');
  return frame;
}

/**
 * Every node of a slide, each at its place on the slide: a group moves what it holds, so its
 * offset is summed into its children's. Since TYTO-882 an option sits in a cell of a row of the
 * options' table, and its own transform is only its place in the cell.
 */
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

function textNode(frame: Frame, name: string): TextNode {
  const found = nodes(frame).find((node) => node.name === name);
  if (found?.kind !== 'text') throw new Error(`no text ${name}`);
  return found;
}

function sizeOf(node: TextNode): number {
  const first = node.runs.find((run) => run.kind === 'text');
  return first?.kind === 'text' ? first.size : 0;
}

/** Where a text's capitals start, undoing the template's placement by the line's content. */
function capTop(node: TextNode): number {
  const size = sizeOf(node);
  return node.transform.y + size * ((node.lineHeight - 1) / 2 + CAP_OFFSET);
}

function lineCount(node: TextNode): number {
  return node.runs.filter((run) => run.kind === 'break').length + 1;
}

/** Where a text's last line stands: its baseline. */
function baseline(node: TextNode): number {
  const size = sizeOf(node);
  return capTop(node) + (lineCount(node) - 1) * size * node.lineHeight + size * CAP_HEIGHT;
}

/** A text's laid lines, each as its words joined by single spaces. */
function linesOf(node: TextNode): string[] {
  const lines: string[] = [''];
  for (const run of node.runs) {
    if (run.kind === 'break') lines.push('');
    else lines[lines.length - 1] += run.text;
  }
  return lines.map((line) => line.trim().split(/\s+/u).join(' '));
}

function lastLineWords(node: TextNode): string[] {
  const lines: string[] = [''];
  for (const run of node.runs) {
    if (run.kind === 'break') lines.push('');
    else lines[lines.length - 1] += run.text;
  }
  return (lines.at(-1) ?? '').split(/\s+/u).filter((word) => word !== '');
}

describe('the answer slide’s rhythm', () => {
  const brief = `::lamina {resposta}\n  Letra D\n  ${EXPLANATION}\n`;

  it('keeps the reference’s gaps in proportion: 102 over the label, 165 under the answer', async () => {
    const frame = await slide(brief);
    const over = capTop(textNode(frame, 'rotulo')) - ROOM.top;
    const between = capTop(textNode(frame, 'explicacao')) - baseline(textNode(frame, 'resposta'));

    expect(between / over).toBeCloseTo(165 / 102, 6);
    // At the default gap floor, never closer than the reference.
    expect(over).toBeGreaterThanOrEqual(102 - 1e-6);
  });

  it('centres the heading and the explanation between the logo and the footer', async () => {
    const frame = await slide(brief);
    const over = capTop(textNode(frame, 'rotulo')) - ROOM.top;
    const under = ROOM.bottom - baseline(textNode(frame, 'explicacao'));

    expect(under).toBeCloseTo(over, 6);
  });

  it('grows the gaps together for a shorter explanation, the middle one still the largest', async () => {
    const long = await slide(brief);
    const short = await slide('::lamina {resposta}\n  Letra D\n  Uma frase curta e direta.\n');
    const overOf = (frame: Frame) => capTop(textNode(frame, 'rotulo')) - ROOM.top;

    expect(overOf(short)).toBeGreaterThan(overOf(long));
    const between = capTop(textNode(short, 'explicacao')) - baseline(textNode(short, 'resposta'));
    expect(between / overOf(short)).toBeCloseTo(165 / 102, 6);
  });

  it('centres an explanation that goes on from the slide before, which has no heading', async () => {
    const frame = await slide(`::lamina {resposta, continua}\n  ${EXPLANATION}\n`);
    const body = textNode(frame, 'explicacao');

    expect(ROOM.bottom - baseline(body)).toBeCloseTo(capTop(body) - ROOM.top, 6);
  });

  it('ends the screenshot’s explanation on more than one word, and reports nothing', async () => {
    const result = await compiled(brief);
    const frame = result.value.scene.artworks[0]!.frames[0]!;

    expect(lastLineWords(textNode(frame, 'explicacao')).length).toBeGreaterThan(1);
    expect(result.diagnostics.filter((item) => item.code === 'W_TEMPLATE_ORPHAN')).toEqual([]);
  });
});

describe('the statement slide’s rhythm', () => {
  const brief =
    '::lamina\n' +
    '  De acordo com o regulamento fictício do município de Vale Alto, qual documento ' +
    'organiza o atendimento aos estudantes que precisam de apoio na escola?\n' +
    '  A) O calendário anual.\n  B) O plano da escola.\n  C) O caderno de chamada.\n' +
    '  D) O mapa das salas de aula.\n' +
    '  E) O registro de visitas ao Sistema Municipal de Bibliotecas.\n';

  it('keeps the reference’s gaps in proportion: 70, 60 and 71, the options 26 px further down', async () => {
    const frame = await slide(brief);
    const over = capTop(textNode(frame, 'rotulo')) - ROOM.top;
    const labelToBody = capTop(textNode(frame, 'enunciado')) - baseline(textNode(frame, 'rotulo'));
    const statement = textNode(frame, 'enunciado');
    const bodyToOptions = capTop(textNode(frame, 'alternativa-1')) - baseline(statement);
    // The lead is the reference's 26 px at its 40 px statement, scaled with the statement.
    const lead = 26 * (sizeOf(statement) / 40);

    expect(labelToBody / over).toBeCloseTo(60 / 70, 6);
    expect((bodyToOptions - lead) / over).toBeCloseTo(71 / 70, 6);
  });

  it('adds the same lead over options after a long statement as after a short one', async () => {
    const leadOf = async (slides: string): Promise<number> => {
      const frame = await slide(slides);
      const over = capTop(textNode(frame, 'rotulo')) - ROOM.top;
      const statement = textNode(frame, 'enunciado');
      const bodyToOptions = capTop(textNode(frame, 'alternativa-1')) - baseline(statement);
      return (bodyToOptions - (71 / 70) * over) / (sizeOf(statement) / 40);
    };
    const short = '::lamina\n  Qual é a capital fictícia?\n  A) Vale Alto.\n  B) Vale Baixo.\n';

    expect(await leadOf(short)).toBeCloseTo(26, 6);
    expect(await leadOf(brief)).toBeCloseTo(26, 6);
  });

  it('centres the label, the statement and the options between the logo and the footer', async () => {
    const frame = await slide(brief);
    const over = capTop(textNode(frame, 'rotulo')) - ROOM.top;
    const under = ROOM.bottom - baseline(textNode(frame, 'alternativa-5'));

    expect(under).toBeCloseTo(over, 6);
  });
});

describe('orphans past the limits', () => {
  it('draws the slide and names the word when nothing, a rebreak included, clears it', async () => {
    const result = await compiled(`::lamina {resposta}\n  Letra D\n  ${PAST_LIMITS}\n`);
    const frame = result.value.scene.artworks[0]!.frames[0]!;

    expect(lastLineWords(textNode(frame, 'explicacao'))).toEqual(['fim.']);
    expect(
      result.diagnostics
        .filter((item) => item.code === 'W_TEMPLATE_ORPHAN')
        .map((item) => item.message),
    ).toEqual([
      "Artwork 'lamina-1' ends a paragraph on the single word 'fim.' in format 'grid': no size or letter spacing within the template's limits moved another word down to it.",
    ]);
  });

  it('clears the sentence that once needed a lone line above it, by a last-resort rebreak', async () => {
    // Before Tyto TYTO-616 no rebreak cleared it: moving "das" down would leave the line
    // above on its own. The kit now rebreaks there as a last resort.
    const result = await compiled(`::lamina {resposta}\n  Letra D\n  ${ONCE_PAST_LIMITS}\n`);
    const frame = result.value.scene.artworks[0]!.frames[0]!;

    expect(lastLineWords(textNode(frame, 'explicacao'))).toEqual(['das', 'decisões.']);
    expect(result.diagnostics.map((item) => item.code)).not.toContain('W_TEMPLATE_ORPHAN');
  });

  it('clears the screenshot’s explanation by a rebreak alone, letter spacing and size off', async () => {
    const off = { 'orphan-shrink': { value: 0 }, 'orphan-tracking': { value: 0 } };
    const result = await compiled(
      `::lamina {resposta}
  Letra D
  ${EXPLANATION}
`,
      off,
    );
    const frame = result.value.scene.artworks[0]!.frames[0]!;
    const explanation = textNode(frame, 'explicacao');

    expect(lastLineWords(explanation).length).toBeGreaterThan(1);
    expect(explanation.letterSpacing).toBe(0);
    expect(result.diagnostics.map((item) => item.code)).not.toContain('W_TEMPLATE_ORPHAN');
  });

  it('clears the screenshot’s explanation with the default limits, which is the control', async () => {
    const result = await compiled(`::lamina {resposta}\n  Letra D\n  ${EXPLANATION}\n`);
    const frame = result.value.scene.artworks[0]!.frames[0]!;

    expect(lastLineWords(textNode(frame, 'explicacao')).length).toBeGreaterThan(1);
    expect(result.diagnostics.map((item) => item.code)).not.toContain('W_TEMPLATE_ORPHAN');
  });
});

describe('options (TYTO-520)', () => {
  /** The maintainer's statement and options, from the brief that failed to render. */
  const STATEMENT =
    'As afirmativas a seguir descrevem acertadamente uma escola pautada na gestão democrática, à exceção de uma. Assinale-a.';
  const OPTIONS = [
    'A) Liberdade de aprender, ensinar e divulgar conhecimentos.',
    'B) Pluralismo de ideias e participação da comunidade nas decisões.',
    'C) Práticas educativas fundamentadas nos direitos humanos.',
    'D) Relações hierárquicas verticais para cumprir metas estabelecidas pelas secretarias.',
    'E) Formação democrática, diálogo, transparência e respeito.',
  ];
  const slideOf = (options: readonly string[]) =>
    `::lamina\n  ${STATEMENT}\n${options.map((line) => `  ${line}\n`).join('')}`;

  it('reads a `\\` inside an option as a break in it, never as an option with no words', async () => {
    const broken = OPTIONS.map((line, index) =>
      index === 0 ? line.replace('ensinar e divulgar', 'ensinar e\\divulgar') : line,
    );
    const result = await compiled(slideOf(broken));
    const frame = result.value.scene.artworks[0]!.frames[0]!;
    const names = nodes(frame).flatMap((node) => (node.name === undefined ? [] : [node.name]));

    expect(names.filter((name) => name.startsWith('alternativa-'))).toHaveLength(5);
    expect(names).not.toContain('alternativa-6');
    expect(linesOf(textNode(frame, 'alternativa-1')).slice(-1)).toEqual([
      'divulgar conhecimentos.',
    ]);
  });

  it('reads the option forms: `X)` in either case starts one, `X.` too after the first', () => {
    const options = optionsOf([
      'A) um',
      'dois',
      'a) três',
      'B. quatro',
      'etc. e cinco',
      'II. seis',
    ]);

    const read = options.map(({ letter, words }) => ({
      letter,
      words: words.map(plain).join('\n'),
    }));
    expect(read).toEqual([
      { letter: 'A)', words: 'um\ndois' },
      { letter: 'a)', words: 'três' },
      { letter: 'B.', words: 'quatro\netc. e cinco\nII. seis' },
    ]);
  });

  it("draws an option's highlights, its letter cut off and nothing else (TYTO-607)", async () => {
    const frame = await slide(
      slideOf(['A) a **chave** e {cor:verde}Δv{/}', 'B. {cor:azul}x²{/} ≤ **y**']),
    );
    const solid = (r: number, g: number, b: number) => ({
      kind: 'solid',
      color: { r, g, b, a: 1 },
    });
    const styled = (name: string) =>
      textNode(frame, name).runs.flatMap((run) =>
        run.kind === 'text' ? [[run.text, run.weight, run.color] as const] : [],
      );
    // The options' own weight and colour: Light in the body ink (#4d4d4d).
    const light = 300;
    const ink = solid(77, 77, 77);

    expect(styled('alternativa-1')).toEqual([
      ['a ', light, ink],
      ['chave', 700, ink],
      [' e ', light, ink],
      ['Δv', 700, solid(57, 144, 46)],
    ]);
    expect(styled('alternativa-2')).toEqual([
      ['x²', 700, solid(47, 98, 138)],
      [' ≤ ', light, ink],
      ['y', 700, ink],
    ]);
  });

  it('cuts a trailing space off an option without leaving an empty piece', () => {
    const [option] = optionsOf(['A) a **chave** e {cor:verde}Δv{/} ']);

    expect(option?.words[0]?.map((inline) => inline.kind)).toEqual([
      'text',
      'bold',
      'text',
      'mark',
    ]);
    expect(option?.words.map(plain)).toEqual(['a chave e Δv']);
  });

  it('moves a word down beside a lonely last one, a word that would have fitted above', async () => {
    // Under the half-em face this option, as written, ends on "divulgar" alone.
    const result = await compiled(
      slideOf(['A) Liberdade de aprender, ensinar e divulgar', 'B) Pluralismo de ideias.']),
    );
    const frame = result.value.scene.artworks[0]!.frames[0]!;
    const option = textNode(frame, 'alternativa-1');
    const [first = '', last = ''] = linesOf(option);

    expect([first, last]).toEqual(['Liberdade de aprender, ensinar', 'e divulgar']);
    // Half an em a character: "e" fitted on the first line, so the break was moved, not met.
    expect(`${first} e`.length * 0.5 * sizeOf(option)).toBeLessThanOrEqual(option.box.w!);
    expect(result.diagnostics.map((item) => item.code)).not.toContain('W_TEMPLATE_ORPHAN');
  });

  it('moves a word down in the statement too, letter spacing and size off', async () => {
    // Under the half-em face this statement, as written, ends on "na" alone.
    const off = { 'orphan-shrink': { value: 0 }, 'orphan-tracking': { value: 0 } };
    const statement = 'As afirmativas a seguir descrevem acertadamente uma escola pautada na';
    const result = await compiled(
      `::lamina
  ${statement}
  A) Um.
  B) Dois.
`,
      off,
    );
    const frame = result.value.scene.artworks[0]!.frames[0]!;
    const body = textNode(frame, 'enunciado');
    const lines = linesOf(body);

    expect(lines.at(-1)).toBe('pautada na');
    expect(`${lines.at(-2) ?? ''} pautada`.length * 0.5 * sizeOf(body)).toBeLessThanOrEqual(
      body.box.w!,
    );
    expect(result.diagnostics.map((item) => item.code)).not.toContain('W_TEMPLATE_ORPHAN');
  });

  it('names an option’s last word that nothing can move, a whole line above it', async () => {
    const long = 'Inconstitucionalissimamente-inconstitucionalissimamente fim.';
    const result = await compiled(slideOf([OPTIONS[0]!, `B) ${long}`]));

    expect(
      result.diagnostics
        .filter((item) => item.code === 'W_TEMPLATE_ORPHAN')
        .map((item) => /word '([^']+)'/u.exec(item.message)?.[1]),
    ).toEqual(['fim.']);
  });
});

/**
 * An explanation whose last word nothing can move: the line above holds one word that no
 * size within the limits fits beside it, so a rebreak would leave nothing behind.
 */
const PAST_LIMITS = 'Inconstitucionalissimamente-inconstitucionalissimamente fim.';

/**
 * The screenshot's first sentence: under the half-em face its fitted setting ends on
 * "decisões." alone, and before Tyto TYTO-616 neither a rebreak (the line above would be left
 * alone), letter spacing nor a smaller size cleared it. Found by compiling growing prefixes of
 * the explanation.
 */
const ONCE_PAST_LIMITS =
  'A gestão democrática pressupõe participação coletiva, diálogo, transparência e ' +
  'compartilhamento das decisões.';
