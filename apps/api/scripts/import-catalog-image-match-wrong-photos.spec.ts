import * as fs from 'node:fs';
import * as path from 'node:path';

import { toRawCoinImage } from '../../../scripts/import-catalog/lib/commons';
import type { CommonsFile, CommonsImageInfo } from '../../../scripts/import-catalog/lib/commons';
import { toCoinImageFields } from '../../../scripts/import-catalog/lib/image';
import { buildCoinQueries, chooseImage, findTextCandidates } from '../../../scripts/import-catalog/lib/image-match';
import type { CoinQuery, LoadedFixture, MatchOutcome } from '../../../scripts/import-catalog/lib/image-match';
import type { RawCoinEntry, RawFixtureFile } from '../../../scripts/import-catalog/lib/types';

// The 16 photos `find-images` had put on Ukrainian coins, checked by hand on 2026-12-24
// (docs/adr/2026-12-24-commons-image-match-rejects-other-countries-and-unknown-subjects.md): 7 were of another coin. Titles, categories, authors and licences are
// real Commons data recorded that day in recorded-ukraine-photos.json; the coins come from
// the committed fixtures. No network.

interface RecordedFile {
  title: string;
  fixture: string;
  index: number;
  info: Omit<CommonsImageInfo, 'title'>;
}

const RECORDED = (
  JSON.parse(fs.readFileSync(path.join(__dirname, '__fixtures__/commons/recorded-ukraine-photos.json'), 'utf8')) as {
    files: RecordedFile[];
  }
).files;

const FIXTURES_DIR = path.resolve(__dirname, '../../../scripts/import-catalog/fixtures');
const LOADED: LoadedFixture[] = fs
  .readdirSync(FIXTURES_DIR)
  .filter((name) => /^ukraine-.*\.json$/.test(name))
  .sort()
  .map((file) => ({ file, data: JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf8')) as RawFixtureFile }));
const QUERIES = buildCoinQueries(LOADED);

function recorded(title: string): RecordedFile {
  const found = RECORDED.find((f) => f.title === title);
  if (!found) throw new Error(`not recorded: ${title}`);
  return found;
}

function coinOf(title: string): CoinQuery {
  const { fixture, index } = recorded(title);
  const found = QUERIES.find((q) => q.file === fixture && q.index === index);
  if (!found) throw new Error(`no coin for ${title}`);
  return found;
}

function commonsFile(title: string): CommonsFile {
  const categories = recorded(title).info.extmetadata.Categories.split('|');
  return { title, categories: categories.map((c) => `Category:${c}`) };
}

function run(query: CoinQuery, files: CommonsFile[], infos: CommonsImageInfo[]): MatchOutcome {
  const match = findTextCandidates(query, files);
  if (match.kind === 'ambiguous') return { kind: 'ambiguous', candidates: match.titles };
  return chooseImage(match.titles, new Map(infos.map((i) => [i.title, i])));
}

function outcomeOf(title: string): MatchOutcome {
  return run(coinOf(title), [commonsFile(title)], [{ title, ...recorded(title).info }]);
}

const BELARUS_1 = 'File:1 kapeyka Belarus 2009 reverse.png';
const BELARUS_5 = 'File:5 kapeykas Belarus 2009 reverse.png';
const NAMES_A_SUBJECT = [
  'File:Coin of Ukraine G1 05 P60 a.jpg', // 60 years of Victory, 2005
  'File:1 Hryvnia coins golden reverse.jpg', // gold collector coin, 2021
  'File:Національна поліція України 10r.png',
  'File:XXIV Winter Olympic Games revers coin 2 grn 2022.jpg',
  'File:Аверс монети 2022 тигр.jpg',
];
const CORRECT = RECORDED.map((f) => f.title).filter(
  (t) => t !== BELARUS_1 && t !== BELARUS_5 && !NAMES_A_SUBJECT.includes(t),
);

describe('cause (a): a file of another country', () => {
  it.each([BELARUS_1, BELARUS_5])('never matches or lists %s', (title) => {
    expect(outcomeOf(title)).toEqual({ kind: 'none', reason: 'no-match', candidates: [] });
  });

  const plain = (title: string, categories: string[]): CommonsFile => ({ title, categories });
  const coin = (): CoinQuery => coinOf(BELARUS_5);
  const infoOf = (title: string, extmetadata: Record<string, string>): CommonsImageInfo => ({
    ...recorded(BELARUS_5).info,
    title,
    extmetadata: { LicenseShortName: 'Public domain', Copyrighted: 'False', ...extmetadata },
  });
  const NEUTRAL = 'File:5 kopeks 2009 reverse.jpg';

  it('accepts the neutral file these cases start from (so each rejection has one cause)', () => {
    const outcome = run(coin(), [plain(NEUTRAL, [])], [infoOf(NEUTRAL, { Artist: 'National Bank of Ukraine' })]);
    expect(outcome).toMatchObject({ kind: 'matched', title: NEUTRAL });
  });

  it.each([
    'File:5 копеек 2009 Беларусь 5 коп реверс.jpg',
    'File:5 коп Білорусь 2009 реверс.jpg',
    'File:5 kopeks Russia 2009.jpg',
    'File:5 коп 2009 Росія.jpg',
    'File:5 kopeks 2009 Transnistria.jpg',
    'File:5 kopeks 2009 Kazakhstan.jpg',
  ])('rejects a country named in the title: %s', (title) => {
    expect(findTextCandidates(coin(), [plain(title, [])])).toEqual({ kind: 'candidates', titles: [] });
  });

  it('rejects a country named in a crawled category', () => {
    expect(findTextCandidates(coin(), [plain(NEUTRAL, ['Category:Coins of Belarus 2009'])])).toEqual({
      kind: 'candidates',
      titles: [],
    });
  });

  it('rejects a country named only in the full category list or the author, and says why', () => {
    const metas: Record<string, string>[] = [
      { Artist: 'Bank', Categories: '5 kopeks coins|Coins of Belarus 2009' },
      { Artist: 'Национальный банк Республики Беларусь' },
      { Credit: '<b>National Bank of the Republic of Belarus</b>' },
    ];
    for (const meta of metas) {
      expect(run(coin(), [plain(NEUTRAL, [])], [infoOf(NEUTRAL, meta)])).toEqual({
        kind: 'none',
        reason: 'other-country',
        candidates: [NEUTRAL],
      });
    }
  });

  it('does not count a category that names Ukraine too (a war, a joint event)', () => {
    const files = [plain(NEUTRAL, ['Category:Coins of Ukraine, 2009'])];
    const infos = [infoOf(NEUTRAL, { Artist: 'NBU', Categories: 'Russian invasion of Ukraine|Coins of Ukraine, 2009' })];
    expect(run(coin(), files, infos)).toMatchObject({ kind: 'matched' });
  });
});

describe('cause (b): a circulation coin and a file that names a subject the coin does not have', () => {
  it.each(NAMES_A_SUBJECT)('lists %s for a human', (title) => {
    expect(outcomeOf(title)).toEqual({ kind: 'ambiguous', candidates: [title] });
  });

  it('lists a file whose title is plain but whose category names the subject', () => {
    const title = 'File:2 hryvni 2022 reverse.jpg';
    const query = coinOf('File:XXIV Winter Olympic Games revers coin 2 grn 2022.jpg');
    expect(findTextCandidates(query, [{ title, categories: ['Category:2022 Winter Olympics on coins'] }])).toEqual({
      kind: 'ambiguous',
      titles: [title],
    });
    expect(findTextCandidates(query, [{ title, categories: ['Category:Coins of Ukraine, 2022'] }])).toEqual({
      kind: 'candidates',
      titles: [title],
    });
  });

  it('lists a gold or silver coin even when it names the coin\'s own type', () => {
    const query = coinOf('File:1-hrywnia-coin-Volodymyr-the-Great-rev (cropped).PNG');
    const title = 'File:1 hryvnia Volodymyr the Great 2006 reverse.jpg';
    expect(findTextCandidates(query, [{ title, categories: ['Category:Gold coins of Ukraine'] }])).toEqual({
      kind: 'ambiguous',
      titles: [title],
    });
  });

  // Setting the subject file aside would turn a tie into a match: the rule may only make
  // the matcher stricter.
  it('lists every candidate when one of them names a subject, instead of picking the other', () => {
    const olympic = 'File:XXIV Winter Olympic Games revers coin 2 grn 2022.jpg';
    const plain = 'File:2 hryvni 2022 reverse.jpg';
    const files = [commonsFile(olympic), { title: plain, categories: ['Category:2 Hryvnia coins'] }];
    expect(findTextCandidates(coinOf(olympic), files)).toEqual({
      kind: 'ambiguous',
      titles: [plain, olympic],
    });
  });

  it('keeps two photos told apart by a counter a tie, and a counter alone is no subject', () => {
    const query = coinOf('File:XXIV Winter Olympic Games revers coin 2 grn 2022.jpg');
    const [one, two] = ['File:Ukraine-2-hryvni-2022 (1).jpg', 'File:Ukraine-2-hryvni-2022.jpg'];
    const bare = (title: string): CommonsFile => ({ title, categories: [] });
    expect(findTextCandidates(query, [bare(one)])).toEqual({ kind: 'candidates', titles: [one] });
    const infos = [one, two].map((title) => ({ ...recorded(BELARUS_5).info, title, extmetadata: { Copyrighted: 'False' } }));
    expect(run(query, [bare(one), bare(two)], infos)).toEqual({
      kind: 'ambiguous',
      candidates: [one, two],
    });
  });
});

describe('the photos that were checked and are right still match', () => {
  it('are the 9 expected', () => {
    expect(CORRECT).toHaveLength(9);
  });

  it.each(CORRECT)('%s', (title) => {
    expect(outcomeOf(title)).toMatchObject({ kind: 'matched', title });
    expect(outcomeOf(title)).toEqual({
      kind: 'matched',
      title,
      image: toRawCoinImage({ title, ...recorded(title).info }),
    });
  });
});

describe('the committed fixtures', () => {
  // Same Commons file, whatever thumbnail or query string the URL carries.
  const committed = LOADED.flatMap(({ data }) => data.coins)
    .flatMap((c) => [c.image, c.obverseImage, c.reverseImage, c.combinedImage])
    .flatMap((image) => (image ? [decodeURIComponent(image.url)] : []));
  const isCommitted = (title: string) => {
    const name = title.replace('File:', '').replace(/ /g, '_');
    return committed.some((url) => url.includes(`/${name}`));
  };

  it.each([BELARUS_1, BELARUS_5, ...NAMES_A_SUBJECT])('no longer use %s', (title) => {
    expect(isCommitted(title)).toBe(false);
  });

  it('show the real 2005 Volodymyr the Great coin, both sides, in place of the 2005 commemorative', () => {
    const coin = LOADED.find(({ file }) => file === 'ukraine-1-hryvnia.json')?.data.coins.find((c) => c.year === 2005);
    expect(coin?.variety).toBe('Volodymyr the Great');
    const fields = toCoinImageFields(coin as RawCoinEntry);
    expect(fields.obverseImageUrl).toContain('/1-hryvnia-coin-2005-front.jpg');
    expect(fields.reverseImageUrl).toContain('/1-hryvnia-coin-2005-back.jpg');
  });

  // Or find-images would add a legacy `image` beside them, which the import refuses.
  it('count a coin with per-side photos as having an image', () => {
    expect(QUERIES.find((q) => q.file === 'ukraine-1-hryvnia.json' && q.year === 2005)?.hasImage).toBe(true);
    expect(QUERIES.filter((q) => q.hasImage)).toHaveLength(10);
  });

  it.each(CORRECT)('keep %s', (title) => {
    expect(isCommitted(title)).toBe(true);
  });
});
