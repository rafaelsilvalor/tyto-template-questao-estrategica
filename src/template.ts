/**
 * `questao-estrategica` — one exam question as a carousel of 1080×1350 slides.
 *
 * ## The four slides
 *
 * | slide     | the brief writes           | drawn                                                   |
 * | --------- | -------------------------- | ------------------------------------------------------- |
 * | cover     | `::lamina {capa}`          | the title over a rule, the exam's lines, "swipe" arrow  |
 * | statement | `::lamina` with its lines  | "Enunciado:", the statement, an image, the options      |
 * | answer    | `::lamina {resposta}`      | "Resposta", the answer in large, the explanation        |
 * | sign-off  | `::lamina {fecho}`, empty  | the sign-off's title and paragraph, the like bar        |
 *
 * One `::lamina` is one slide in Tyto, and a template cannot add slides of its own, so the
 * brief marks every slide but the statement. Each slide is numbered `01 I 04` from its place.
 *
 * Every position is the reference art's (the maintainer's PSD), in the slide's pixels: a text
 * is placed by the top of its capitals, as the reference's layer bounds give it. The logo and
 * the signature are the brand kit's (Tyto ADR 0063), placeholders without one; every colour is
 * a declared value (Tyto ADR 0153) whose default is the reference's.
 */

import {
  colorValue,
  imageValue,
  numberValue,
  frame,
  lineBreak,
  run,
  runsOf,
  solid,
} from '@tyto/core/template';
import { drawLogo, oneInk, sealOf, signatureOf } from '@tyto/house-style';
import {
  DEFAULT_METRICS,
  ORPHAN_LIMITS,
  anchorOf,
  arrowShape,
  at,
  barePicture,
  block,
  buttonRow,
  capOffset,
  capText,
  fitSizes,
  fittedColumn,
  framedPicture,
  highlightsFromValues,
  icon,
  keepTogether,
  labelOf,
  lines,
  plain,
  plainRuns,
  reportOverflow,
  richTextOfPlain,
  roleOf as slideRole,
  rule,
  sealed,
  signatureLine,
  slideCounter,
  slideRichLines,
  slotRichLines,
  slotText,
  table,
  trimmed,
} from '@tyto/template-kit';

import type {
  AssetRef,
  ResolvedSlot,
  RichText,
  TemplateBuild,
  TemplateContext,
  TextRun,
} from '@tyto/core';
import type { NodeDraft, TextDraft } from '@tyto/core/template';
import type {
  Block,
  Button,
  ButtonStyle,
  ColumnExtra,
  ColumnPiece,
  ColumnStack,
  ColumnTuning,
  HighlightSpec,
  Highlights,
  Icon,
  RoleSpec,
  TableRow,
  TableStyle,
} from '@tyto/template-kit';

/* -------------------------------------------------------------------------- the words -- */

/** The cover's words over its rule, when the brief writes no `titulo`. */
export const DEFAULT_TITLE = 'Questão de fixação';

/** The sign-off's title, then its paragraph, when the brief writes no `fecho`. */
export const DEFAULT_SIGN_OFF_TITLE = 'Curtiu?';
export const DEFAULT_SIGN_OFF_BOLD = 'Salve o post para revisar';
export const DEFAULT_SIGN_OFF_REST = ' e envie a um amigo que também estuda para concurso.';

/** The fixed words over the statement and the answer, and the cover's call to swipe. */
const STATEMENT_LABEL = 'Enunciado:';
const ANSWER_LABEL = 'Resposta';
const SWIPE = 'Arraste para o lado';

/* ------------------------------------------------------------------------- the tokens -- */

/** The colours a configuration may change, by declared value name, each the reference's. */
export const COLOR_DEFAULTS = {
  /** The cover's colour where the brief gives it no picture. */
  deep: '#00153d',
  /** The cover's title, its rule and its slide number. */
  accent: '#1d9ad5',
  /** The cover's other words, its arrow and its logo. */
  'on-deep': '#ffffff',
  /** The paper of every slide but the cover. */
  paper: '#ffffff',
  /** The headings, the options' letters, the logo, the numbers, the arrows, the frame. */
  'title-ink': '#081c3d',
  /** The statement, the options and the explanation. */
  'body-ink': '#4d4d4d',
  /** The sign-off's paragraph. */
  'closing-ink': '#676767',
  /** The like bar under the sign-off, and its icons. */
  'bar-fill': '#e2e2e2',
  'bar-ink': '#4c4c4c',
} as const;

type ColorName = keyof typeof COLOR_DEFAULTS;
/** A colour by its declared value's name, the configuration's or the template's default. */
export type Ink = (name: string) => string;

/** The numbers a configuration may change, by declared value name (Tyto ADR 0153). */
export const NUMBER_DEFAULTS = {
  /** The smallest the cover's exam lines are set; a longer title overflows, reported. */
  'exam-floor': 56,
  /** The largest the cover's exam lines are set, for a short title. */
  'exam-ceiling': 112,
  /** The statement's size range; its options follow it, at the reference's 37.5 to 40. */
  'statement-floor': 28,
  'statement-ceiling': 48,
  /** The answer's explanation's size range. */
  'explanation-floor': 32,
  'explanation-ceiling': 76,
  /**
   * The smallest a weight-1 gap of a middle slide may be, in px (Tyto ADR 0167): the words are
   * set at the largest size that leaves every gap at least its weight times this.
   */
  'gap-floor': 1,
  /** How far under its fitted size a text may go to keep a word off a line of its own. */
  'orphan-shrink': ORPHAN_LIMITS.shrink,
  /** The most letter spacing, in em, a text may take or give for the same. */
  'orphan-tracking': ORPHAN_LIMITS.tracking,
} as const;

export const FACE = { family: 'CircularXX', source: 'system' } as const;
export const LIGHT = 300;
export const REGULAR = 400;
export const MEDIUM = 500;
export const BOLD = 700;
/** The reference sets "Curtiu?" in ExtraBlack, which Tyto has no face for: Black, the maintainer's call. */
export const BLACK = 900;

/**
 * The CircularXX weights both manifests declare under `faces:` (`tests/faces.test.ts` holds
 * them equal). A configured `highlight-weight` snaps to the nearest of them (Tyto TYTO-619), so
 * a 600 draws at 700, in a face the plugin's process can measure.
 */
export const FACE_WEIGHTS = [LIGHT, REGULAR, MEDIUM, BOLD, BLACK].map((weight) => ({ weight }));

/** The four `{cor:…}` swatches of the engineering reference, public defaults in both looks. */
export const MARK_COLORS = {
  azul: '#2f628a',
  vermelho: '#873131',
  verde: '#39902e',
  ocre: '#8a662d',
} as const;

/**
 * The highlight colours every Tyto template shares (TYTO-896): `destaque`, which `**…**` takes,
 * and `destaque-2`, `destaque-3`, which only `{cor:…}` names.
 */
export const DESTAQUE_NAMES = ['destaque', 'destaque-2', 'destaque-3'] as const;

/**
 * The three's default, the words' own `body-ink`. Left at it, a highlight keeps its words'
 * colour, as `**…**` always has here: a brief that sets none draws today's art.
 */
export const DESTAQUE_DEFAULT = '#4d4d4d';

/**
 * What `**…**` and `{cor:azul|vermelho|verde|ocre|destaque|destaque-2|destaque-3}…{/}` look
 * like (Tyto TYTO-554): the highlight at Bold in the words' own colour, and each colour mark at
 * the highlight's weight in its swatch. The `destaque` names are the template's, so a brief's
 * `colors:` cannot take them over (Tyto ADR 0233); here they stay in the words' own colour, and
 * only the statement, the options and the answer paint them ({@link paintedDestaques}). A
 * configuration changes the rest through the house's value names (`HIGHLIGHT_DEFAULTS`).
 */
export const HIGHLIGHTS: HighlightSpec = {
  bold: { weight: BOLD },
  marks: {
    cor: {
      like: 'bold',
      values: {
        ...Object.fromEntries(
          Object.entries(MARK_COLORS).map(([name, color]) => [name, { color }]),
        ),
        ...Object.fromEntries(DESTAQUE_NAMES.map((name) => [name, {}])),
      },
    },
  },
};

/**
 * The highlight's declared values, under the names every Tyto template shares
 * (`docs/template-conventions.md`), each default the constant `HIGHLIGHTS` falls back to.
 */
export const HIGHLIGHT_DEFAULTS = {
  'highlight-weight': BOLD,
  ...Object.fromEntries(DESTAQUE_NAMES.map((name) => [name, DESTAQUE_DEFAULT])),
  ...Object.fromEntries(
    Object.entries(MARK_COLORS).map(([name, color]) => [`mark-cor-${name}`, color]),
  ),
} as Readonly<Record<string, number | string>>;

/** A mark name's colour, one per `{cor:…}` name. */
export type MarkColors = Readonly<Record<keyof typeof MARK_COLORS, string>>;

/**
 * The marks' colours on the cover's `deep` (TYTO-623). The swatches were chosen for white
 * paper and two of them nearly vanish on `#00153d`; each here keeps its swatch's hue and is
 * the darkest lightness that reads at a WCAG contrast of 4.5:1 or more on `deep`
 * (`tests/contrast.test.ts` pins it): azul 2.75 → 4.50, vermelho 2.14 → 4.53, verde
 * 4.43 → 4.54, ocre 3.42 → 4.51.
 */
export const DEEP_MARK_COLORS: MarkColors = {
  azul: '#4085bb',
  vermelho: '#c66262',
  verde: '#3a922f',
  ocre: '#a37835',
};

/**
 * The declared values of the marks on the deep colour, `deep-mark-cor-<name>`: the place is
 * `deep`, so a configuration that changes `deep` changes these beside it, and `mark-cor-<name>`
 * stays the colour on paper.
 */
export function deepMarkDefaults(colors: MarkColors): Readonly<Record<string, string>> {
  return Object.fromEntries(
    Object.entries(colors).map(([name, color]) => [`deep-mark-cor-${name}`, color]),
  );
}

/** The declared values of the marks on the cover's `deep`, each the default above. */
export const DEEP_MARK_DEFAULTS = deepMarkDefaults(DEEP_MARK_COLORS);

/**
 * The marks' colours laid over a text's highlights where it stands on the deep colour, each
 * under its declared `deep-mark-cor-<name>` (the kit's `highlights.with()`: the family's
 * `like: 'bold'` and every other style stay).
 */
export function marksOnDeep(context: TemplateContext, colors: MarkColors): HighlightSpec {
  return {
    marks: {
      cor: {
        values: Object.fromEntries(
          Object.entries(colors).map(([name, color]) => [
            name,
            { color: colorValue(context, `deep-mark-cor-${name}`, color) },
          ]),
        ),
      },
    },
  };
}

/**
 * CircularXX's cap height, in em, from the kit's metrics (its `OS/2` table, the same in every
 * weight): a block of lines is measured from its first capitals to its last baseline.
 */
const CAP_HEIGHT = DEFAULT_METRICS.capHeight;

export const SLIDE_WIDTH = 1080;
/** The top of the arrows at every slide's foot, which stay put when a seal lifts the rest. */
const FOOTER_TOP = 1259;
/** A glyph's advance, in em, for when nothing can be measured (a test, CI without the face). */
const ESTIMATED_ADVANCE = 0.5;

/* --------------------------------------------------------------------------- the build -- */

export type Role = 'capa' | 'enunciado' | 'resposta' | 'fecho';

/**
 * Which slide a `::lamina` is, read by the kit's `roleOf`: the brief marks every one but the
 * statement. A bare `{continua}` goes on from the slide before, so after an answer it is still
 * the answer (TYTO-679), walking back past other bare continuations (Tyto ADR 0203). Only an
 * answer carries on this way; after a cover or a sign-off it is a statement.
 */
export const ROLES: RoleSpec<Exclude<Role, 'enunciado'>, 'enunciado'> = {
  roles: ['capa', 'resposta', 'fecho'],
  default: 'enunciado',
  continuation: { flag: 'continua', carries: ['resposta'] },
};

/**
 * The cover's picture, full bleed: the kit's bare picture held at the page's own shape and
 * covering it, as voce-conhece draws its cover (TYTO-897).
 */
export function coverPicture(
  asset: AssetRef,
  size: { readonly w: number; readonly h: number },
): NodeDraft {
  const shape = size.w / size.h;
  return at(
    0,
    0,
    barePicture(
      asset,
      { width: size.w, height: size.h },
      { widest: shape, tallest: shape, fit: 'cover' },
      { name: 'fundo' },
    ),
  );
}

export const build: TemplateBuild = (context: TemplateContext) => {
  const ink: Ink = (name) => colorValue(context, name, COLOR_DEFAULTS[name as ColorName]);
  const role = slideRole(context, ROLES).role;
  const last = context.artwork.index === context.artwork.count - 1;
  // The house's seal, the brief's `selo`, glued to the last slide's foot (TYTO-201): the
  // numbers and the signature stand on the page above it and keep their distance to its foot.
  const page = sealed(context.size, sealOf(context));
  const foot = page.size.h;

  if (role === 'capa') {
    // The brief's `fundo` wins; else the configuration's `cover-background` (TYTO-518), so a
    // configuration sets one picture for every cover; else the flat colour.
    const written = context.slots['fundo']?.value;
    const picture =
      written?.kind === 'image' ? written.asset : imageValue(context, 'cover-background');
    return frame({
      format: context.format,
      size: context.size,
      idPrefix: context.idPrefix,
      background: solid(ink('deep')),
      children: [
        ...(picture === undefined ? [] : [coverPicture(picture, context.size)]),
        at(80, 72, drawLogo(context.brand, 62, oneInk(ink('on-deep')))),
        ...cover(context, ink, last, foot),
        ...page.seal,
      ],
    });
  }

  const body =
    role === 'resposta'
      ? answer(context, ink, foot, HOUSE)
      : role === 'fecho'
        ? signOff(context, ink)
        : statement(context, ink, foot, HOUSE);
  return frame({
    format: context.format,
    size: context.size,
    idPrefix: context.idPrefix,
    background: solid(ink('paper')),
    children: [
      at(80, 48, drawLogo(context.brand, 79, oneInk(ink('title-ink')))),
      ...body,
      slideNumber(context, {
        capTop: foot - 89,
        current: ink('title-ink'),
        total: ink('title-ink'),
      }),
      ...(last
        ? []
        : [nextArrow({ x: 877, y: FOOTER_TOP, w: 151, h: 28, shaft: 7.5 }, ink('title-ink'))]),
      ...page.seal,
    ],
  });
};

/* --------------------------------------------------------------------------- the cover -- */

function cover(context: TemplateContext, ink: Ink, last: boolean, foot: number): NodeDraft[] {
  return [
    richTextAt(
      context,
      'titulo',
      slotRichLines(context, 'titulo', DEFAULT_TITLE),
      {
        x: 82,
        capTop: 273,
        size: 86.17,
        weight: BLACK,
        color: ink('accent'),
        width: SLIDE_WIDTH - 85 - 40,
      },
      DEEP_MARK_COLORS,
    ),
    at(81, 388, ruleBlock(919, 10, ink('accent'))),
    examLines(context, ink('on-deep'), foot),
    slideNumber(context, { capTop: foot - 188, current: ink('accent'), total: ink('on-deep') }),
    ...(last
      ? []
      : [
          wordsAt('arraste', SWIPE, {
            x: 677,
            capTop: 1167,
            size: 25,
            weight: REGULAR,
            color: ink('on-deep'),
            letterSpacing: 0.5,
          }),
          nextArrow({ x: 912, y: 1164, w: 76, h: 26, shaft: 7 }, ink('on-deep')),
        ]),
    atCapitals(
      signatureLine(
        signatureOf(context.brand),
        { width: SLIDE_WIDTH, height: Infinity },
        { font: FACE, weight: REGULAR, color: ink('on-deep') },
        { size: 14.58, letterSpacing: 6.42, lineHeight: 1, align: 'center' },
        { name: 'assinatura' },
      ),
      0,
      foot - 73,
    ),
  ];
}

/** How a template sets the cover's exam lines, as plain numbers. */
export interface ExamLook {
  readonly x: number;
  readonly capTop: number;
  readonly lineHeight: number;
  readonly width: number;
  /** Where their room ends, as a distance up from the page's foot (above a seal, if any). */
  readonly fromFoot: number;
  readonly weight: number;
  readonly estimatedAdvance: number;
  /** Letter spacing, in em of the size the lines are set at. */
  readonly tracking?: number;
}

/** The cover's exam lines: where they start, how wide they may run, where their room ends. */
const EXAM = {
  x: 85,
  capTop: 573,
  /** The reference's 93.28 px lines are 129 px apart: the pitch keeps that ratio at any size. */
  lineHeight: 129 / 93.28,
  /** The reference's widest exam line is 898 px: a few pixels past it, no more. */
  width: 903,
  /** 80 px over the slide's number, whose capitals stand 188 px over the foot. */
  fromFoot: 188 + 80,
  /** A capital's advance, in em, for when nothing can be measured (a test, CI without the face). */
  estimatedAdvance: 0.6,
  weight: BOLD,
} as const;

/**
 * The exam's lines on the cover, at the largest size between `exam-floor` and `exam-ceiling`
 * that keeps them in their room: a short title grows to fill it and a long one shrinks, so the
 * cover keeps a balance of words and empty space (the maintainer, 2026-10-30). First the size
 * that keeps every line as the brief writes it; when none does, the size at which the lines may
 * wrap between words; when not even the floor fits, the floor, reported as an overflow. They
 * stand on the deep colour, so their marks take `deep`'s colours.
 */
export function examLines(
  context: TemplateContext,
  color: string,
  pageFoot: number,
  exam: ExamLook = EXAM,
  numbers: Readonly<Record<'exam-floor' | 'exam-ceiling', number>> = NUMBER_DEFAULTS,
  deep: MarkColors = DEEP_MARK_COLORS,
): NodeDraft {
  const rich = slideRichLines(context).map(trimmed);
  const written = rich.map((line) => plain(line));
  const floor = numberValue(context, 'exam-floor', numbers['exam-floor']);
  const ceiling = numberValue(context, 'exam-ceiling', numbers['exam-ceiling']);
  const bottom = pageFoot - exam.fromFoot;
  const blockAt = (size: number): Block =>
    richBlock(
      context,
      'prova',
      rich,
      {
        size,
        weight: exam.weight,
        color,
        lineHeight: exam.lineHeight,
        width: exam.width,
        ...(exam.tracking === undefined ? {} : { letterSpacing: exam.tracking * size }),
      },
      deep,
    );
  const draw = (size: number): NodeDraft => atCapitals(blockAt(size), exam.x, exam.capTop);
  const layout = (size: number): { readonly lines: number; readonly width: number } => {
    const node = blockAt(size).draft;
    const measured = node.kind === 'text' ? context.measure(node) : undefined;
    if (measured !== undefined) return measured;
    const widest = Math.max(0, ...written.map((line) => [...line].length));
    return { lines: written.length, width: widest * exam.estimatedAdvance * size };
  };
  const foot = (size: number, lines: number) =>
    exam.capTop + (lines - 1) * size * exam.lineHeight + size * CAP_HEIGHT;

  // Every whole pixel from the ceiling down to the floor, as the kit's fitted texts try them.
  const sizes = fitSizes({ floor, ceiling, start: 'whole', floorLast: 'on-step' });
  const fits = (size: number, keepLines: boolean) => {
    const laid = layout(size);
    return (
      laid.width <= exam.width + 0.5 &&
      foot(size, laid.lines) <= bottom &&
      (!keepLines || laid.lines <= Math.max(1, written.length))
    );
  };
  const chosen = sizes.find((size) => fits(size, true)) ?? sizes.find((size) => fits(size, false));
  if (chosen !== undefined) return draw(chosen);
  reportOverflow(context.report, foot(floor, layout(floor).lines), bottom);
  return draw(floor);
}

/* ----------------------------------------------------------------------- the statement -- */

/** The gap the reference leaves over and under an image's frame, in px. */
export const FRAME_GAP = 48;

/** Where a statement's frame stands: its left bar 8 px left of the words, as the reference. */
const FRAME_X = 123;

/** A fixed heading over a middle slide's words, and how it is set. */
export interface Label {
  readonly words: string;
  readonly size: number;
  readonly weight: number;
  /** A colour's declared value name. */
  readonly ink: string;
  /** Letter spacing, in em. */
  readonly tracking?: number;
}

/**
 * How a template sets the statement slide, as plain numbers: the house's below, another
 * template's (questao-engenharia) its own. Every size is the reference's at its 40 px body.
 */
export interface StatementLook {
  readonly x: number;
  /** The heading over the statement; none when undefined. */
  readonly label?: Label;
  readonly bodySize: number;
  readonly bodyWeight: number;
  readonly bodyInk: string;
  readonly bodyLineHeight: number;
  readonly bodyWidth: number;
  readonly optionX: number;
  readonly optionTextX: number;
  readonly optionSize: number;
  readonly optionLineHeight: number;
  readonly optionWidth: number;
  readonly optionPitch: number;
  readonly optionWeight: number;
  readonly letterWeight: number;
  readonly letterInk: string;
  /**
   * The gaps' weights (Tyto ADR 0167): over the first block, label to body, body to options,
   * a picture's, and under the last block.
   */
  readonly gaps: {
    readonly edge: number;
    readonly foot: number;
    readonly labelToBody: number;
    readonly bodyToOptions: number;
    readonly picture: number;
  };
  /**
   * Pixels at the reference's 40 px, scaled with the statement, added to the gap from the
   * statement's words to the options on top of that gap's share by weight. A weight alone
   * cannot open that gap: a weight large enough to hold the options off a long statement also
   * takes most of a short statement's spare room and leaves the options adrift (measured,
   * 2026-12-02). A fixed lead grows the gap by the same amount at any length.
   */
  readonly optionsLead: number;
  /** Where a picture's frame stands. */
  readonly frameX: number;
}

/**
 * The statement slide's numbers, the reference's. questao-engenharia sets its statement with
 * these too, in its own colours (the maintainer, 2026-12-02).
 */
export const STATEMENT = {
  x: 131,
  label: { words: STATEMENT_LABEL, size: 45.83, weight: BLACK, ink: 'title-ink' },
  bodySize: 40,
  bodyWeight: LIGHT,
  bodyInk: 'body-ink',
  bodyLineHeight: 1.5,
  bodyWidth: 810,
  /** An option's letter stands on the statement's left edge (the maintainer, 2026-10-30). */
  optionX: 131,
  /** Where an option's words start, after its letter. */
  optionTextX: 177,
  optionSize: 37.5,
  optionLineHeight: 1.2,
  optionWidth: 786,
  /** From one option's last line's capitals to the next option's first. */
  optionPitch: 74.25,
  optionWeight: LIGHT,
  letterWeight: MEDIUM,
  letterInk: 'title-ink',
  /**
   * The statement slide's gaps as weights (Tyto ADR 0167), from the reference: 70 px from the
   * logo to the label, 60 from the label to the statement, 71 from the statement to the
   * options, each over the 70 of the first. The gap under the options is the one over the
   * label, so the slide's middle is centred between the logo and the footer.
   */
  gaps: { edge: 70, foot: 70, labelToBody: 60, bodyToOptions: 71, picture: FRAME_GAP },
  /** The maintainer asked for more room between the statement and its options (2026-12-02). */
  optionsLead: 26,
  frameX: FRAME_X,
} as const;

/** An option line: `A) words`, the letter one to three characters, either case, before a `)`. */
const OPTION = /^\s*([A-Za-z]{1,3}\))\s*(.*)$/;

/**
 * After the first option, `B. words` starts an option too: one letter and a full stop, as an
 * exam copied into a brief may write it. Not before the first `X)`, where `I.` or `A.` numbers a
 * statement's items, and never two letters or more, which would read `etc.` as a letter.
 */
const LATER_OPTION = /^\s*([A-Za-z]\.)\s+(.*)$/;

/**
 * One option: its letter, and its words as the brief wrote them, one rich line per line the
 * brief broke them on, so `**…**` and `{cor:…}` reach an option as they reach the statement.
 */
interface Option {
  readonly letter: string;
  readonly words: readonly RichText[];
}

/**
 * The options, from the first `X)` line on. A line that starts no option continues the one
 * above on a line of its own (TYTO-520): a `\` or a new line inside an option is a break the
 * author asked for, not an option with no letter and no words. The letter is read on the
 * line's plain text and cut off its rich text with the kit's `labelOf`, so a highlight inside
 * the words is kept.
 */
export function optionsOf(lines: readonly (RichText | string)[]): Option[] {
  const options: Option[] = [];
  for (const written of lines) {
    const line = typeof written === 'string' ? richTextOfPlain(written) : written;
    const text = plain(line);
    const first = OPTION.exec(text);
    const [, letter] = first ?? LATER_OPTION.exec(text) ?? [];
    const last = options.at(-1);
    // The regexes put the letter's `)` or `.` first in the line, so it is the first separator.
    const separator = first === null ? '.' : ')';
    const words = trimmed(
      letter === undefined
        ? line
        : labelOf(line, { separator, longestLabel: Infinity, notLabels: [] }).text,
    );
    if (letter !== undefined || last === undefined) {
      options.push({ letter: letter ?? '', words: [words] });
    } else {
      options[options.length - 1] = { letter: last.letter, words: [...last.words, words] };
    }
  }
  return options;
}

type StatementBlock = 'label' | 'body' | 'picture' | 'options';

export function statement(
  context: TemplateContext,
  ink: Ink,
  pageFoot: number,
  shared: Look,
): NodeDraft[] {
  const look = shared.statement;
  const segments = statementSegments(slideParts(context));
  // A statement that goes on from the slide before (`{continua}`) draws no label.
  const continued = context.adjustments['continua'] === true;
  const label = look.label;

  /** The slide's blocks at one tuning: the label, then what the slide wrote, in its order. */
  const stackAt = (tuning: ColumnTuning): ColumnStack => {
    const size = tuning.size;
    // The options, their letters and their pitch are the reference's, in proportion to its 40 px.
    const scale = size / look.bodySize;
    const optionSize = look.optionSize * scale;
    const pieces: ColumnPiece[] = [];
    const weights: number[] = [];
    const extras: ColumnExtra[] = [];
    let above: StatementBlock | undefined;
    let text: TextDraft | undefined;
    let bodies = 0;
    let optionCount = 0;
    const add = (kind: StatementBlock, piece: ColumnPiece): void => {
      weights.push(statementGap(look.gaps, above, kind));
      pieces.push(piece);
      above = kind;
    };

    if (!continued && label !== undefined) {
      const words = capBlock('rotulo', plainRuns(label.words, labelStyle(label, ink)), {
        size: label.size,
      });
      add('label', linesPiece(words, 1, label.size, 1, look.x));
    }
    for (const segment of segments) {
      if (segment.kind === 'picture') {
        add(
          'picture',
          picturePiece(segment.picture, look.frameX, ink, shared, { x: look.x, w: look.bodyWidth }),
        );
      } else if (segment.kind === 'body') {
        // The first run of statement is the text the slide is fitted by; a run after a picture
        // follows its size and is read for an orphan by a break or letter spacing, as an option.
        bodies += 1;
        const main = bodies === 1;
        const extra = extras.length;
        const style = { font: FACE, size, weight: look.bodyWeight, color: ink(look.bodyInk) };
        const words = capBlock(
          main ? 'enunciado' : `enunciado-${bodies}`,
          (main ? tuning.runs : tuning.extraRuns?.[extra]) ??
            richRuns(segment.lines, style, bodyRunsOptions(context, shared)),
          {
            size,
            lineHeight: look.bodyLineHeight,
            width: look.bodyWidth,
            letterSpacing: main ? tuning.letterSpacing : (tuning.extras[extra] ?? 0),
          },
          context.measure,
        );
        const draft = words.draft as TextDraft;
        if (main) text = draft;
        else extras.push({ text: draft, size });
        add('body', linesPiece(words, undefined, size, look.bodyLineHeight, look.x));
      } else {
        const first = optionCount;
        optionCount += segment.options.length;
        const piece = optionsPiece(
          context,
          segment.options,
          first,
          optionSize,
          tuning,
          extras,
          ink,
          look,
          bodyRunsOptions(context, shared),
        );
        add('options', above === 'body' ? led(piece, look.optionsLead * scale) : piece);
      }
    }
    weights.push(look.gaps.foot);
    return { pieces, weights, ...(text === undefined ? {} : { text }), extras };
  };

  return fitColumn(context, 'statement', stackAt, pageFoot - shared.room.fromFoot, shared);
}

/** A piece standing `lead` px lower in a block that much taller: room the weights never share. */
function led(piece: ColumnPiece, lead: number): ColumnPiece {
  return { height: piece.height + lead, place: (top) => piece.place(top + lead) };
}

/**
 * A run of options as one block, numbered on from `first` (`alternativa-3` after two), each read
 * for an orphan as one of the slide's extras, which it is appended to.
 *
 * Laid out by the kit's `table` (TYTO-882): a letter column as wide as the step to the words, a
 * words column taking the rest, a row per option. Each option is placed by its capitals' top,
 * and the table places boxes, so the table stands one cap offset above the first option's
 * capitals and every text sits at the top of its cell: a row is the option's lines, and the gap
 * between rows is the pitch less the line the pitch is measured from. Letter and words share a
 * size and a line height, so they share the offset.
 */
function optionsPiece(
  context: TemplateContext,
  options: readonly Option[],
  first: number,
  optionSize: number,
  tuning: ColumnTuning,
  extras: ColumnExtra[],
  ink: Ink,
  look: StatementLook,
  marked: RunsOptions,
): ColumnPiece {
  const scale = optionSize / look.optionSize;
  const textX = look.optionX + (look.optionTextX - look.optionX) * scale;
  const width = look.optionWidth - (textX - look.optionTextX);
  const offset = extras.length;
  const style = {
    font: FACE,
    size: optionSize,
    weight: look.optionWeight,
    color: ink(look.bodyInk),
  };
  const wordsIn = (index: number, w: number): Block =>
    capBlock(
      `alternativa-${first + index + 1}`,
      tuning.extraRuns?.[offset + index] ?? richRuns(options[index]?.words ?? [], style, marked),
      {
        size: optionSize,
        lineHeight: look.optionLineHeight,
        width: w,
        letterSpacing: tuning.extras[offset + index] ?? 0,
      },
      context.measure,
    );
  const counts = options.map((_option, index) => {
    const words = wordsIn(index, width);
    extras.push({ text: words.draft as TextDraft, size: optionSize });
    return lineCount(words, optionSize, look.optionLineHeight);
  });
  const leading = optionSize * look.optionLineHeight;
  // The table places boxes and each option is placed by its capitals: the capitals' place in
  // the option's first line.
  const capInLine = capOffset(optionSize, look.optionLineHeight);
  const letterWidth = textX - look.optionX;
  const layout: TableStyle = {
    columns: [
      { name: 'option-letter', width: letterWidth, valign: 'top' },
      { name: 'option-words', width: 'fill', valign: 'top' },
    ],
    kinds: { option: {} },
    rowGap: look.optionPitch * scale - leading,
    minRowHeight: 0,
    names: { table: 'options', row: 'option' },
  };
  const rows = options.map((option, index): TableRow => ({
    kind: 'option',
    cells: [
      {
        // The words' lines set the row; a letter alone is one line, and an option with no
        // words keeps the pitch it always had.
        sizesRow: false,
        draw: (cell) =>
          block(
            cell,
            leading,
            capBlock(
              `letra-${first + index + 1}`,
              plainRuns(option.letter, {
                font: FACE,
                size: optionSize,
                weight: look.letterWeight,
                color: ink(look.letterInk),
              }),
              { size: optionSize, lineHeight: look.optionLineHeight },
            ).draft,
          ),
      },
      {
        draw: (cell) => block(cell, counts[index]! * leading, wordsIn(index, cell).draft),
      },
    ],
  }));
  const lastCount = counts.at(-1) ?? 1;
  const lastTop = counts
    .slice(0, -1)
    .reduce((at, count) => at + (count - 1) * leading + look.optionPitch * scale, 0);
  return {
    height: lastTop + (lastCount - 1) * leading + optionSize * CAP_HEIGHT,
    place: (top) => [at(look.optionX, top - capInLine, table(layout, rows, letterWidth + width))],
  };
}

/** A statement slide's body as its blocks: statement, options and pictures, in written order. */
type Segment =
  | { readonly kind: 'body'; readonly lines: readonly RichText[] }
  | { readonly kind: 'options'; readonly options: readonly Option[] }
  | { readonly kind: 'picture'; readonly picture: Picture };

/**
 * The lines up to the slide's first `X)` are statement and every line from it on is options,
 * as before pictures could stand among them; a picture splits whichever run it is written in.
 */
function statementSegments(parts: readonly Part[]): Segment[] {
  const segments: Segment[] = [];
  let optionsBegun = false;
  for (const part of parts) {
    if (part.kind === 'picture') {
      segments.push(part);
      continue;
    }
    const firstOption = optionsBegun ? 0 : part.lines.findIndex((line) => OPTION.test(plain(line)));
    const body = firstOption < 0 ? part.lines : part.lines.slice(0, firstOption);
    if (body.length > 0) segments.push({ kind: 'body', lines: body });
    if (firstOption >= 0) {
      optionsBegun = true;
      segments.push({
        kind: 'options',
        options: optionsOf(part.lines.slice(firstOption)),
      });
    }
  }
  return segments;
}

/** The weight of the gap over a statement slide's block, from what stands above it. */
function statementGap(
  gaps: StatementLook['gaps'],
  above: StatementBlock | undefined,
  kind: StatementBlock,
): number {
  if (above === undefined) return gaps.edge;
  if (above === 'picture' || kind === 'picture') return gaps.picture;
  if (above === 'label' && kind === 'body') return gaps.labelToBody;
  return gaps.bodyToOptions;
}

/* ------------------------------------------------------------------------ the stacking -- */

/**
 * Where the middle slides' room starts: the logo's foot, drawn 79 px tall from 48 px down.
 * The room ends at the footer's top; between the two the blocks are spaced by weight (Tyto
 * ADR 0167), so the gaps keep their proportions and the middle is centred.
 */
const ROOM_TOP = 48 + 79;

/** The numbers a middle slide is fitted by: each a declared value's name and its default. */
export type StackNumbers = Readonly<
  Record<
    | 'statement-floor'
    | 'statement-ceiling'
    | 'explanation-floor'
    | 'explanation-ceiling'
    | 'gap-floor'
    | 'orphan-shrink'
    | 'orphan-tracking',
    number
  >
>;

/**
 * Everything a template sets differently on the middle slides it shares with this one: plain
 * numbers, weights and colour names, no code. The house's is `HOUSE`.
 */
export interface Look {
  readonly statement: StatementLook;
  readonly answer: AnswerLook;
  /** The middle slides' room: its top, and its foot as a distance up from the page's foot. */
  readonly room: { readonly top: number; readonly fromFoot: number };
  readonly numbers: StackNumbers;
  /** What `**…**` and the `{cor:…}` marks look like, before the configuration's values. */
  readonly highlights: HighlightSpec;
  /** A picture's frame and the paper behind the picture, by colour name. */
  readonly frameInk: string;
  readonly frameFill: string;
}

/**
 * A middle slide set at the largest size between the `<name>-floor` and `<name>-ceiling`
 * values at which every gap is at least its weight times `gap-floor`: short words grow to fill
 * the slide and long ones shrink (the maintainer, 2026-10-30), and the gaps with them. Then no
 * paragraph is left ending on one word, within the `orphan-*` limits, and a word that cannot
 * be cleared is reported (Tyto ADR 0167). When not even the floor fits, the floor, reported as
 * an overflow. The kit's `fittedColumn` (TYTO-889), trying every whole pixel from the ceiling
 * down, as this template always has.
 */
function fitColumn(
  context: TemplateContext,
  name: 'statement' | 'explanation',
  stackAt: (tuning: ColumnTuning) => ColumnStack,
  bottom: number,
  look: Look,
): NodeDraft[] {
  const defaults = look.numbers;
  const column = fittedColumn(
    stackAt,
    { width: SLIDE_WIDTH, top: look.room.top, bottom },
    {
      floor: numberValue(context, `${name}-floor`, defaults[`${name}-floor`]),
      ceiling: numberValue(context, `${name}-ceiling`, defaults[`${name}-ceiling`]),
      start: 'whole',
      floorLast: 'on-step',
      gapFloor: numberValue(context, 'gap-floor', defaults['gap-floor']),
      orphanShrink: numberValue(context, 'orphan-shrink', defaults['orphan-shrink']),
      orphanTracking: numberValue(context, 'orphan-tracking', defaults['orphan-tracking']),
    },
    { measure: context.measure, report: context.report },
  );
  return [at(0, 0, column)];
}

/**
 * A text block as a piece of a middle slide, from its first line's capitals to its last line's
 * baseline, placed at `x` by its capitals. `count` lines when given, else the block's own.
 */
function linesPiece(
  words: Block,
  count: number | undefined,
  size: number,
  lineHeight: number,
  x: number,
): ColumnPiece {
  const lines = count ?? lineCount(words, size, lineHeight);
  return {
    height: (lines - 1) * size * lineHeight + size * CAP_HEIGHT,
    place: (capTop) => [atCapitals(words, x, capTop)],
  };
}

/** How many lines a `capText` block holds: its line boxes, one at least. */
function lineCount(words: Block, size: number, lineHeight: number): number {
  return Math.max(1, Math.round(words.height / (size * lineHeight)));
}

/**
 * A picture as a block, from its top: framed at `x`, or, with `{sem-quadro}`, alone at the
 * words' own left edge and width (`text`), as voce-conhece sets its pictures. On whole pixels:
 * at a fractional y the frame's antialiased edges meet on one row and the paper shows through
 * as a light seam (measured, TYTO-608).
 */
function picturePiece(
  picture: Picture,
  x: number,
  ink: Ink,
  look: Look,
  text: { readonly x: number; readonly w: number },
): ColumnPiece {
  const shape = {
    widest: FRAME_SHAPES.widest,
    tallest: FRAME_SHAPES.tallest,
    fallback: picture.written,
  };
  const drawn = picture.bare
    ? barePicture(picture.asset, { width: text.w, height: Infinity }, shape, { name: 'imagem' })
    : framedPicture(
        picture.asset,
        { width: FRAME.w, height: Infinity },
        {
          border: solid(ink(look.frameInk)),
          paper: solid(ink(look.frameFill)),
          shadow: SHADOW.color,
        },
        { ...shape, ...FRAME_PARAMETERS, fit: FRAMED_PICTURE_FIT },
        {
          names: { frame: 'moldura', paper: 'fundo-imagem', image: 'imagem', outline: 'contorno' },
        },
      );
  const left = picture.bare ? text.x : x;
  return { height: drawn.height, place: (y) => [at(left, Math.round(y), drawn)] };
}

/** The image's frame: where it stands, how wide, and its gap to the words over and under it. */
const FRAME = {
  w: 835,
  /** The border on the top, the right and the foot. */
  border: 4,
  /** The bar down the left side, border included. */
  side: 29,
  /** The radius of the white area's two left corners, where it meets the bar. */
  radius: 32,
} as const;

/**
 * The shapes a frame may take, as width over height: from a 3:1 band to a square, the range the
 * hand-written `{proporcao}` of v0.2.0 offered. A taller picture is fitted whole into a square,
 * because a frame taller than wide leaves the statement no room on a 1080×1350 slide.
 */
export const FRAME_SHAPES = { widest: 3, tallest: 1 } as const;

/**
 * The proportions a slide may still write, `{proporcao: 2x1}`, as width over height. Since Tyto
 * 0.12 the host measures the file (ADR 0158) and its size wins; the proportion written is the
 * frame's shape only for a picture the host could not measure, 2:1 when the slide writes none.
 */
export const PROPORTIONS = {
  '3x1': 3,
  '5x2': 2.5,
  '7x3': 7 / 3,
  '2x1': 2,
  '16x9': 16 / 9,
  '3x2': 1.5,
  '4x3': 4 / 3,
  '1x1': 1,
} as const;
const DEFAULT_PROPORTION = '2x1';

interface Picture {
  readonly asset: AssetRef;
  /** The shape the slide writes, width over height: the frame's when the file has no size. */
  readonly written: number;
  /** `::imagem {sem-quadro} ./x.png`: the picture alone, at the words' left edge and width. */
  readonly bare: boolean;
}

/** A middle slide's body as written: runs of lines and the pictures among them. */
type Part =
  | { readonly kind: 'lines'; readonly lines: readonly RichText[] }
  | { readonly kind: 'picture'; readonly picture: Picture };

/**
 * The slide's lines and pictures in the order the brief wrote them (Tyto ADR 0160, amended
 * 2026-10-31): each `::imagem` after a `::lamina` adds a picture where it stands, and the lines
 * under it go on with the slide. `{proporcao: …}`, if written, is the shape of every picture on
 * the slide the host could not measure. Empty lines are dropped, and two runs of lines with no
 * picture between them (one refused) are one.
 */
function slideParts(context: TemplateContext): Part[] {
  const slide = context.slots['lamina'];
  const shape = context.adjustments['proporcao'];
  const written =
    PROPORTIONS[
      (typeof shape === 'string' && shape in PROPORTIONS
        ? shape
        : DEFAULT_PROPORTION) as keyof typeof PROPORTIONS
    ];
  const parts: Part[] = [];
  const addLines = (text: RichText): void => {
    const kept = lines(text).filter((line) => plain(line).trim() !== '');
    if (kept.length === 0) return;
    const last = parts.at(-1);
    if (last?.kind === 'lines')
      parts[parts.length - 1] = { kind: 'lines', lines: [...last.lines, ...kept] };
    else parts.push({ kind: 'lines', lines: kept });
  };
  const addPicture = (slot: ResolvedSlot | undefined): void => {
    const value = slot?.value;
    if (value?.kind !== 'image') return;
    const bare = slot?.adjustments.some((each) => each.name === 'sem-quadro') ?? false;
    parts.push({ kind: 'picture', picture: { asset: value.asset, written, bare } });
  };
  // A host that hands no order has the slide's opening text and its first picture, after it.
  if (slide?.blocks === undefined) {
    if (slide?.value.kind === 'rich-text') addLines(slide.value.text);
    addPicture(context.slots['imagem']);
    return parts;
  }
  for (const block of slide.blocks) {
    if (block.kind === 'text') addLines(block.text);
    else addPicture(block.slot);
  }
  return parts;
}

/**
 * The frame's shadow, measured on the reference: under the frame it holds 16 % dark for 10 px
 * and is gone 50 px down; beside it, it fades out within 18 px; it starts about 40 px in from
 * the left and casts nothing above. The frame casts it, `spread` 20 px narrower on every side:
 * since Tyto 0.36 a blur is a standard deviation in every exporter (TYTO-500) and a filter
 * keeps the frame's colour (TYTO-501), so no hidden shape stands in for it any more.
 */
const SHADOW = {
  kind: 'shadow',
  x: 17,
  y: 47,
  blur: 12,
  spread: -20,
  color: { r: 0, g: 0, b: 0, a: 0.16 },
} as const;

/**
 * How a framed picture's file fills it: the kit's `auto` (TYTO-608), written here because the
 * seam it prevents is this template's. A picture that took the file's own shape is covered, so
 * a height rounded to a whole pixel cannot leave a half-pixel line of paper inside the frame; a
 * picture the shapes held (a file taller than 1:1 or wider than 3:1) is fitted whole. A
 * `{sem-quadro}` picture keeps the kit's default, which is the same `auto`.
 */
const FRAMED_PICTURE_FIT = 'auto';

/** The frame and its shadow as the kit's `framedPicture` takes them (TYTO-625). */
const FRAME_PARAMETERS = {
  border: FRAME.border,
  side: FRAME.side,
  radius: FRAME.radius,
  shadowX: SHADOW.x,
  shadowY: SHADOW.y,
  shadowBlur: SHADOW.blur,
  shadowSpread: SHADOW.spread,
} as const;

/* -------------------------------------------------------------------------- the answer -- */

/** How a template sets the answer slide, as plain numbers, like `StatementLook`. */
export interface AnswerLook {
  readonly x: number;
  /** Where the explanation starts, when not at `x`. */
  readonly bodyX?: number;
  readonly label: Label;
  /** From the label's capitals to the answer's. */
  readonly labelToAnswer: number;
  readonly answerSize: number;
  readonly answerWeight: number;
  readonly answerInk: string;
  /** The answer's letter spacing, in em. */
  readonly answerTracking?: number;
  readonly bodyWeight: number;
  readonly bodyInk: string;
  readonly bodyLineHeight: number;
  readonly bodyWidth: number;
  /** A rule under the answer: its gap from the answer's baseline, its size and colour name. */
  readonly rule?: {
    readonly gap: number;
    readonly x: number;
    readonly w: number;
    readonly h: number;
    readonly ink: string;
  };
  /** The gaps' weights (Tyto ADR 0167): over, heading to body, a picture's, and under. */
  readonly gaps: {
    readonly edge: number;
    readonly foot: number;
    readonly headToBody: number;
    readonly picture: number;
  };
}

/** The answer slide's numbers, the reference's. */
const ANSWER = {
  x: 80,
  label: { words: ANSWER_LABEL, size: 45.06, weight: BLACK, ink: 'title-ink' },
  labelToAnswer: 59,
  answerSize: 103,
  answerWeight: BLACK,
  answerInk: 'title-ink',
  bodySize: 68.09,
  bodyWeight: LIGHT,
  bodyInk: 'body-ink',
  bodyLineHeight: 1.5,
  bodyWidth: 840,
  /**
   * The answer slide's gaps as weights (Tyto ADR 0167), from the reference: 102 px from the
   * logo to the label and 165 from the answer to the explanation, which stays the largest. The
   * gap under the explanation is the one over the label, so the slide's middle is centred.
   */
  gaps: { edge: 102, foot: 102, headToBody: 165, picture: FRAME_GAP },
} as const;

/** The house's middle slides. */
const HOUSE: Look = {
  statement: STATEMENT,
  answer: ANSWER,
  /** The room ends at the arrows' top, 91 px over the foot. */
  room: { top: ROOM_TOP, fromFoot: 1350 - FOOTER_TOP },
  numbers: NUMBER_DEFAULTS,
  highlights: HIGHLIGHTS,
  frameInk: 'title-ink',
  frameFill: 'paper',
};

type AnswerBlock = 'head' | 'body' | 'picture';

/** The weight of the gap over an answer slide's block: a picture keeps its frame's gap. */
function answerGap(
  gaps: AnswerLook['gaps'],
  above: AnswerBlock | undefined,
  kind: AnswerBlock,
): number {
  if (above === undefined) return gaps.edge;
  if (above === 'picture' || kind === 'picture') return gaps.picture;
  return gaps.headToBody;
}

export function answer(
  context: TemplateContext,
  ink: Ink,
  pageFoot: number,
  shared: Look,
): NodeDraft[] {
  const look = shared.answer;
  // An explanation that goes on from the slide before (`{continua}`) draws no label and no
  // answer: every line is explanation. Otherwise the slide's first line is the answer, drawn
  // first wherever the pictures stand, and the rest keeps its written order.
  const continued = context.adjustments['continua'] === true;
  const parts = slideParts(context);
  let first: RichText | undefined;
  const rest: Part[] = [];
  for (const part of parts) {
    if (continued || first !== undefined || part.kind !== 'lines') {
      rest.push(part);
      continue;
    }
    first = part.lines[0];
    if (part.lines.length > 1) rest.push({ kind: 'lines', lines: part.lines.slice(1) });
  }

  /** The slide's blocks at one tuning: the heading, then explanation and pictures in order. */
  const stackAt = (tuning: ColumnTuning): ColumnStack => {
    const pieces: ColumnPiece[] = [];
    const weights: number[] = [];
    const extras: ColumnExtra[] = [];
    let above: AnswerBlock | undefined;
    let text: TextDraft | undefined;
    let bodies = 0;
    const add = (kind: AnswerBlock, piece: ColumnPiece): void => {
      weights.push(answerGap(look.gaps, above, kind));
      pieces.push(piece);
      above = kind;
    };
    if (!continued) {
      const rule = look.rule;
      add('head', {
        height:
          look.labelToAnswer +
          look.answerSize * CAP_HEIGHT +
          (rule === undefined ? 0 : rule.gap + rule.h),
        place: (capTop) => [
          wordsAt('rotulo', look.label.words, {
            x: look.x,
            capTop,
            size: look.label.size,
            weight: look.label.weight,
            color: ink(look.label.ink),
            letterSpacing: (look.label.tracking ?? 0) * look.label.size,
          }),
          wordsAt('resposta', first === undefined ? '' : plain(first).trim(), {
            x: look.x,
            capTop: capTop + look.labelToAnswer,
            size: look.answerSize,
            weight: look.answerWeight,
            color: ink(look.answerInk),
            letterSpacing: (look.answerTracking ?? 0) * look.answerSize,
          }),
          ...(rule === undefined
            ? []
            : [
                at(
                  rule.x,
                  capTop + look.labelToAnswer + look.answerSize * CAP_HEIGHT + rule.gap,
                  ruleBlock(rule.w, rule.h, ink(rule.ink)),
                ),
              ]),
        ],
      });
    }
    for (const part of rest) {
      if (part.kind === 'picture') {
        add(
          'picture',
          picturePiece(part.picture, look.x, ink, shared, {
            x: look.bodyX ?? look.x,
            w: look.bodyWidth,
          }),
        );
        continue;
      }
      // The first run of explanation is the text the slide is fitted by; one after a picture
      // follows its size and is read for an orphan by a break or letter spacing alone.
      bodies += 1;
      const main = bodies === 1;
      const extra = extras.length;
      const size = tuning.size;
      const style = { font: FACE, size, weight: look.bodyWeight, color: ink(look.bodyInk) };
      const words = capBlock(
        main ? 'explicacao' : `explicacao-${bodies}`,
        (main ? tuning.runs : tuning.extraRuns?.[extra]) ??
          richRuns(part.lines, style, bodyRunsOptions(context, shared)),
        {
          size,
          lineHeight: look.bodyLineHeight,
          width: look.bodyWidth,
          letterSpacing: main ? tuning.letterSpacing : (tuning.extras[extra] ?? 0),
        },
        context.measure,
      );
      const draft = words.draft as TextDraft;
      if (main) text = draft;
      else extras.push({ text: draft, size });
      add('body', linesPiece(words, undefined, size, look.bodyLineHeight, look.bodyX ?? look.x));
    }
    weights.push(look.gaps.foot);
    return { pieces, weights, ...(text === undefined ? {} : { text }), extras };
  };

  return fitColumn(context, 'explanation', stackAt, pageFoot - shared.room.fromFoot, shared);
}

/* ------------------------------------------------------------------------ the sign-off -- */

/** The sign-off slide's numbers, the reference's. */
const SIGN_OFF = {
  titleTop: 375,
  titleSize: 107.66,
  paragraphX: 190,
  paragraphTop: 561,
  paragraphSize: 51.94,
  paragraphLineHeight: 1.6,
  paragraphWidth: 700,
} as const;

function signOff(context: TemplateContext, ink: Ink): NodeDraft[] {
  // The first line is the title, the rest the paragraph. A `::fecho` directive arrives parsed,
  // its lines and its bold already marked; the frontmatter hands its words over as written, so
  // there the lines and the `**bold**` are read here.
  const value = context.slots['fecho']?.value;
  const parsed =
    value?.kind === 'rich-text'
      ? lines(value.text).filter((line) => plain(line).trim() !== '')
      : [];
  const written = slotText(context, 'fecho', '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const [, ...paragraph] = written;
  const [title = richTextOfPlain(DEFAULT_SIGN_OFF_TITLE)] = slotRichLines(context, 'fecho', '');
  const style = {
    font: FACE,
    size: SIGN_OFF.paragraphSize,
    weight: LIGHT,
    color: ink('closing-ink'),
  };
  const words =
    written.length === 0
      ? `**${DEFAULT_SIGN_OFF_BOLD}**${DEFAULT_SIGN_OFF_REST}`
      : paragraph.join('\n');
  const box = {
    size: SIGN_OFF.paragraphSize,
    lineHeight: SIGN_OFF.paragraphLineHeight,
    width: SIGN_OFF.paragraphWidth,
    align: 'center' as const,
  };
  const closing = capBlock(
    'fecho-texto',
    richRuns(
      parsed.length > 1 ? parsed.slice(1) : words.split('\n').map(richTextOfPlain),
      style,
      runsOptions(context, HOUSE),
    ),
    box,
  );
  return [
    richTextAt(context, 'fecho-titulo', [title], {
      x: 0,
      capTop: SIGN_OFF.titleTop,
      size: SIGN_OFF.titleSize,
      weight: BLACK,
      color: ink('title-ink'),
      width: SLIDE_WIDTH,
      align: 'center',
    }),
    atCapitals(closing, SIGN_OFF.paragraphX, SIGN_OFF.paragraphTop),
    at(LIKE_BAR.x, LIKE_BAR.y, likeBar(ink)),
  ];
}

/** The like bar's numbers, the reference's: the pill, its side padding, the icons' row. */
const LIKE_BAR = { x: 269, y: 886, height: 95, radius: 47.5, side: 73, row: 41, down: 6 } as const;

/** The bar's icons as data: the reference's own paths, at 1:1 in a box 35 tall. */
const HEART =
  'M20 34C20 34 1 22.5 1 11C1 5 5.5 1 11 1C15 1 18.5 3.5 20 7C21.5 3.5 25 1 29 1C34.5 1 39 5 39 11C39 22.5 20 34 20 34Z';
const BUBBLE =
  'M19.5 2C29.5 2 37 8.5 37 16.5C37 24.5 29.5 31 19.5 31C17 31 14.5 30.6 12.3 29.8L5 33L7 26.5C3.9 23.9 2 20.4 2 16.5C2 8.5 9.5 2 19.5 2Z';
const PLANE = 'M33 2L2 14L15 19L20 33L33 2Z M15 19L33 2';
const BOOKMARK = 'M2 2H22V33L12 24L2 33Z';
/** Every icon but the heart is an outline. */
const OUTLINE = { kind: 'stroke', width: 3 } as const;

const LIKE_ICONS: readonly {
  readonly name: string;
  readonly shape: Icon;
  readonly step: number;
}[] = [
  {
    name: 'curtir',
    shape: { box: { w: 40, h: 35 }, d: HEART, paint: { kind: 'fill' } },
    step: 127,
  },
  { name: 'comentar', shape: { box: { w: 39, h: 35 }, d: BUBBLE, paint: OUTLINE }, step: 127 },
  { name: 'enviar', shape: { box: { w: 35, h: 35 }, d: PLANE, paint: OUTLINE }, step: 122 },
  { name: 'salvar', shape: { box: { w: 24, h: 35 }, d: BOOKMARK, paint: OUTLINE }, step: 24 },
];

/**
 * The bar of like, comment, share and save under the sign-off, the reference's: one button of
 * the kit's `buttonRow` (TYTO-888) whose words are a row of icon-only buttons, each as wide as
 * the step to the next icon, holding its icon at the reference's place (the kit's example in
 * `like-bar.test.ts`).
 */
function likeBar(ink: Ink): Block {
  const iconOnly: ButtonStyle = {
    height: LIKE_BAR.row,
    radius: 0,
    padding: { left: 0, right: 0 },
    gap: 0,
  };
  const icons: Button[] = LIKE_ICONS.map(({ name, shape, step }) => ({
    name: `${name}-botao`,
    style: iconOnly,
    leading: block(step, LIKE_BAR.row, at(0, LIKE_BAR.down, icon(shape, 35, ink('bar-ink'), name))),
  }));
  const pill: Button = {
    name: 'barra',
    style: {
      height: LIKE_BAR.height,
      radius: LIKE_BAR.radius,
      fill: ink('bar-fill'),
      padding: { left: LIKE_BAR.side, right: LIKE_BAR.side },
      gap: 0,
    },
    words: buttonRow(icons, { gap: 0, name: 'icones' }),
  };
  return buttonRow([pill], { gap: 0, name: 'barra-curtir' });
}

/* -------------------------------------------------------------------------- the shared -- */

/** `01 I 04` from the slide's place in the carousel, the current number bold: the kit's counter. */
function slideNumber(
  context: TemplateContext,
  placed: { readonly capTop: number; readonly current: string; readonly total: string },
): NodeDraft {
  const counter = slideCounter(
    context.artwork,
    { width: Infinity, height: Infinity },
    {
      font: FACE,
      currentWeight: BOLD,
      otherWeight: REGULAR,
      current: placed.current,
      total: placed.total,
    },
    { size: 29.34, letterSpacing: -1.17, lineHeight: 1 },
    { name: 'numero' },
  );
  return atCapitals(counter, 82, placed.capTop);
}

export interface ArrowBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  /** The head's height; the shaft is centred on it. */
  readonly h: number;
  readonly shaft: number;
}

/** The arrow pointing to the next slide, the kit's: its head 0.64 of its height long. */
export function nextArrow(box: ArrowBox, color: string): NodeDraft {
  return at(
    box.x,
    box.y,
    arrowShape(
      { w: box.w, h: box.h },
      solid(color),
      { shaft: box.shaft, headRatio: 0.64 },
      { name: 'seta' },
    ),
  );
}

type RunStyle = Parameters<typeof runsOf>[1];
type RunsOptions = NonNullable<Parameters<typeof runsOf>[2]>;
type Measure = TemplateContext['measure'];

/**
 * How the sign-off's paragraph takes `**…**` and `{cor:…}`: its look's highlights under the
 * configuration's, with no colour the `destaque` names or a brief's `colors:` would paint.
 */
function runsOptions(context: TemplateContext, look: Look): RunsOptions {
  return unpaintedHighlights(context, look.highlights).options;
}

/**
 * The highlights of the words no `destaque` colour paints, the cover's and the sign-off's (the
 * coordinator's call B, 2026-11-29). A brief's own `colors:` names (Tyto ADR 0233) do not paint
 * there either: each is laid into the `cor` family as the template's own name, drawn as `**…**`
 * is, in the words' own colour, so `{cor:marca}` is neither painted nor reported unknown. The
 * kit adds a brief's colour only to a name the template leaves undefined (ADR 0233), so this is
 * what keeps it off; `.with()` cannot, as it never removes a field. The template's names still
 * come first.
 */
function unpaintedHighlights(context: TemplateContext, spec: HighlightSpec): Highlights {
  const names = Object.keys(context.colors ?? {});
  const family = spec.marks?.cor;
  const named: HighlightSpec =
    family === undefined || names.length === 0
      ? spec
      : {
          ...spec,
          marks: {
            ...spec.marks,
            cor: {
              ...family,
              values: { ...Object.fromEntries(names.map((name) => [name, {}])), ...family.values },
            },
          },
        };
  return highlightsFromValues(context, named, undefined, FACE_WEIGHTS);
}

/**
 * The `destaque` colours a configuration or a brief sets, as highlights (TYTO-896): `**…**` and
 * `{cor:destaque}` in `destaque`, `{cor:destaque-2}` and `{cor:destaque-3}` in theirs. A value
 * left at its default paints nothing: `destaque` keeps the words' own colour, and `destaque-2`
 * or `destaque-3` is drawn as `**…**` is (the family's `like: 'bold'`), in `destaque`.
 */
export function paintedDestaques(context: TemplateContext): HighlightSpec {
  const painted = (name: (typeof DESTAQUE_NAMES)[number]): { readonly color?: string } => {
    const color = colorValue(context, name, DESTAQUE_DEFAULT);
    return color === DESTAQUE_DEFAULT ? {} : { color };
  };
  return {
    bold: painted('destaque'),
    marks: {
      cor: { values: Object.fromEntries(DESTAQUE_NAMES.map((name) => [name, painted(name)])) },
    },
  };
}

/**
 * How the words on paper take their highlights: the statement, the options and the answer, the
 * only places the `destaque` colours paint. The cover's and the sign-off's words keep theirs
 * (the coordinator's call B, 2026-11-29, after voce-conhece and informativo): `**…**` and the
 * `destaque` names stay in the words' own colour there.
 */
function bodyRunsOptions(context: TemplateContext, look: Look): RunsOptions {
  return highlightsFromValues(context, look.highlights, undefined, FACE_WEIGHTS).with(
    paintedDestaques(context),
  ).options;
}

/** Where a block anchored at its capitals stands for them to start at `capTop`. */
export function atCapitals(item: Block, x: number, capTop: number): NodeDraft {
  return at(x, capTop - anchorOf(item).capTop, item);
}

/** How a text is set, apart from where. */
interface TextBox {
  readonly size: number;
  readonly lineHeight?: number;
  readonly width?: number;
  readonly align?: 'left' | 'center';
  readonly letterSpacing?: number;
}

/** A text set and placed: its capitals at (`x`, `capTop`), in the slide's pixels. */
interface Placed extends TextBox {
  readonly x: number;
  readonly capTop: number;
  readonly weight: number;
  readonly color: string;
}

/**
 * Runs as the kit's `capText` block. Given `measure`, its lines are measured, or estimated at
 * `ESTIMATED_ADVANCE` em a glyph when nothing can measure (a test, CI without the face).
 */
function capBlock(name: string, runs: readonly TextRun[], box: TextBox, measure?: Measure): Block {
  const [head, ...tail] = runs;
  const empty = run('', { font: FACE, size: box.size, weight: REGULAR, color: '#000000' });
  return capText(
    [head ?? empty, ...tail],
    { width: box.width ?? Infinity, height: Infinity },
    {
      size: box.size,
      lineHeight: box.lineHeight ?? 1,
      letterSpacing: box.letterSpacing ?? 0,
      align: box.align ?? 'left',
      ...(measure === undefined ? {} : { estimatedAdvance: ESTIMATED_ADVANCE }),
    },
    { name, ...(measure === undefined ? {} : { measure }) },
  );
}

/** Plain words, one run per line, placed by the top of their capitals. */
export function wordsAt(name: string, words: string, placed: Placed): NodeDraft {
  const style = { font: FACE, size: placed.size, weight: placed.weight, color: placed.color };
  return atCapitals(capBlock(name, plainRuns(words, style), placed), placed.x, placed.capTop);
}

/** A fixed heading's run style. */
function labelStyle(
  label: Label,
  ink: Ink,
): {
  readonly font: typeof FACE;
  readonly size: number;
  readonly weight: number;
  readonly color: string;
} {
  return { font: FACE, size: label.size, weight: label.weight, color: ink(label.ink) };
}

/** Rich lines (bold kept as Bold) as runs, one line after the other. */
function richRuns(
  written: readonly RichText[],
  style: RunStyle,
  options: RunsOptions,
): readonly TextRun[] {
  // Every rich text keeps its pairs together (a currency sign and its amount, a number and its
  // percent) with the kit's rules: the spaces between them become no-break spaces.
  const runs = written.flatMap((line, index) => [
    ...(index > 0 ? [lineBreak()] : []),
    ...runsOf(keepTogether(line), style, options),
  ]);
  return runs.length === 0 ? [run('', style)] : runs;
}

/**
 * Rich lines set as {@link wordsAt} sets plain ones, taking `**…**` and the colour marks under
 * the template's highlights (TYTO-618): the cover's title and exam lines and the sign-off's
 * title, which were plain before.
 *
 * Those texts are Bold or Black already, and the highlight's Bold would draw a Black title
 * lighter: in a text at least as heavy, `**…**` and the marks keep the text's own weight, and a
 * colour mark is what shows. A text on the deep colour passes `deep`, the marks' colours there.
 */
function richBlock(
  context: TemplateContext,
  name: string,
  written: readonly RichText[],
  set: TextBox & { readonly weight: number; readonly color: string },
  deep?: MarkColors,
  spec: HighlightSpec = HIGHLIGHTS,
): Block {
  const style = { font: FACE, size: set.size, weight: set.weight, color: set.color };
  const configured = unpaintedHighlights(context, spec);
  // On the deep colour the marks take their `deep-mark-cor-*` colours (TYTO-623).
  const highlights = deep === undefined ? configured : configured.with(marksOnDeep(context, deep));
  const weight = highlights.spec.bold?.weight ?? BOLD;
  const kept =
    set.weight >= weight ? highlights.with({ bold: { weight: set.weight } }) : highlights;
  return capBlock(name, richRuns(written, style, kept.options), set);
}

/** {@link richBlock}, placed by the top of its capitals. */
export function richTextAt(
  context: TemplateContext,
  name: string,
  written: readonly RichText[],
  placed: Placed,
  deep?: MarkColors,
  spec: HighlightSpec = HIGHLIGHTS,
): NodeDraft {
  return atCapitals(richBlock(context, name, written, placed, deep, spec), placed.x, placed.capTop);
}

/** A rule `w` long and `h` thick, the kit's. */
function ruleBlock(w: number, h: number, color: string): Block {
  return rule(w, solid(color), { thickness: h }, { name: 'regua' });
}
