// Шаблон сетки «BGB Cup, 10 команд» — точная копия схемы с картинки турнира:
// каждая клетка — это сторона матча (две клетки соединены линией и дают одну клетку справа).
// Координаты взяты с картинки; y клеток-«победителей» считается автоматически
// (по середине между двумя клетками матча), как и нарисовано.

export type BoxDef = { x: number; w: number; h?: number; cy?: number; from?: string };
export type TemplateMatch = {
  key: string;
  stage: string;
  round: number; // номер раунда в БД (порядок)
  title: string;
  pos: number; // позиция матча внутри раунда
  a: BoxDef; // верхняя клетка
  b: BoxDef; // нижняя клетка
  jx: number; // x вертикальной линии-соединителя
  lose?: { key: string; slot: 'a' | 'b' }; // куда падает проигравший
  seed?: [number, number]; // индексы команд для клеток первого раунда
  route?: { enter: 'top' }; // победитель входит в следующую клетку сверху (как у финалистов на картинке)
};

const leaf = (cy: number, x: number, w = 92): BoxDef => ({ x, w, cy });
const next = (from: string, x: number, w = 93, h?: number, cy?: number): BoxDef => ({ x, w, from, h, cy });

const U = 'Верхняя сетка';
const D = 'Нижняя сетка';

export const BGB10_MATCHES: TemplateMatch[] = [
  // Верхняя сетка, раунд 1: все 10 команд
  { key: 'U1', stage: U, round: 0, title: 'Верхняя сетка — раунд 1', pos: 0, a: leaf(66, 47), b: leaf(115, 47), jx: 158, seed: [0, 1], lose: { key: 'L1', slot: 'a' } },
  { key: 'U2', stage: U, round: 0, title: 'Верхняя сетка — раунд 1', pos: 1, a: leaf(162, 47), b: leaf(208, 47), jx: 158, seed: [2, 3], lose: { key: 'L1', slot: 'b' } },
  { key: 'U3', stage: U, round: 0, title: 'Верхняя сетка — раунд 1', pos: 2, a: leaf(262, 47), b: leaf(310, 47), jx: 157, seed: [4, 5], lose: { key: 'L2', slot: 'a' } },
  { key: 'U4', stage: U, round: 0, title: 'Верхняя сетка — раунд 1', pos: 3, a: leaf(364, 47), b: leaf(410, 47), jx: 158, seed: [6, 7], lose: { key: 'L2', slot: 'b' } },
  { key: 'U5', stage: U, round: 0, title: 'Верхняя сетка — раунд 1', pos: 4, a: leaf(458, 47), b: leaf(505, 47), jx: 158, seed: [8, 9] },
  // раунд 2
  { key: 'U6', stage: U, round: 1, title: 'Верхняя сетка — раунд 2', pos: 0, a: next('U1', 175), b: next('U2', 175), jx: 285, lose: { key: 'L3', slot: 'a' } },
  { key: 'U7', stage: U, round: 1, title: 'Верхняя сетка — раунд 2', pos: 1, a: next('U4', 175), b: next('U5', 175), jx: 290, lose: { key: 'L4', slot: 'a' } },
  // раунд 3: победитель 3-й пары ждал и играет с победителем «4 против 5»
  { key: 'U8', stage: U, round: 2, title: 'Верхняя сетка — раунд 3', pos: 0, a: next('U3', 303), b: next('U7', 303), jx: 415, lose: { key: 'L5', slot: 'a' } },
  // финал верхней сетки
  { key: 'U9', stage: U, round: 3, title: 'Финал верхней сетки', pos: 0, a: next('U6', 303), b: next('U8', 432, 94), jx: 612, route: { enter: 'top' }, lose: { key: 'L7', slot: 'a' } },

  // Нижняя сетка
  { key: 'L1', stage: D, round: 4, title: 'Нижняя сетка — раунд 1', pos: 0, a: leaf(580, 50, 94), b: leaf(628, 50, 94), jx: 160 },
  { key: 'L2', stage: D, round: 4, title: 'Нижняя сетка — раунд 1', pos: 1, a: leaf(712, 50, 94), b: leaf(760, 50, 94), jx: 160 },
  { key: 'L3', stage: D, round: 5, title: 'Нижняя сетка — раунд 2', pos: 0, a: leaf(555, 178, 94), b: next('L1', 178, 94), jx: 288 },
  { key: 'L4', stage: D, round: 5, title: 'Нижняя сетка — раунд 2', pos: 1, a: leaf(687, 178, 94), b: next('L2', 178, 94), jx: 290 },
  { key: 'L5', stage: D, round: 6, title: 'Нижняя сетка — раунд 3', pos: 0, a: leaf(663, 308, 94), b: next('L4', 308, 94), jx: 418 },
  { key: 'L6', stage: D, round: 7, title: 'Нижняя сетка — раунд 4', pos: 0, a: next('L3', 436, 94), b: next('L5', 436, 94), jx: 618 },
  { key: 'L7', stage: D, round: 8, title: 'Финал нижней сетки', pos: 0, a: leaf(570, 636, 94), b: next('L6', 636, 94), jx: 790 },

  // Гранд-финал: две большие клетки друг над другом (победитель верхней и победитель нижней сетки)
  { key: 'GF', stage: 'Гранд-финал', round: 9, title: 'Гранд-финал', pos: 0, a: next('U9', 850, 165, 62, 520), b: next('L7', 850, 165, 62), jx: 905 },
];

export const BGB10 = {
  id: 'bgb10',
  offsetX: 40,
  offsetY: 40,
  width: 1290,
  height: 752,
  champion: { x: 1075, w: 235, h: 80 },
  matches: BGB10_MATCHES,
};

export type Box = { id: string; matchKey: string; side: 'a' | 'b'; x: number; y: number; w: number; h: number; cy: number };
export type TLine = { d: string; matchKey: string };

// Считает положение клеток и линий. Клетка-победитель стоит по центру между клетками своего матча.
export function computeLayout(t: typeof BGB10) {
  const byKey = new Map(t.matches.map((m) => [m.key, m]));
  const cache = new Map<string, number>();
  const boxCy = (d: BoxDef): number => (d.cy !== undefined ? d.cy : outCy(d.from!));
  const outCy = (key: string): number => {
    if (cache.has(key)) return cache.get(key)!;
    const m = byKey.get(key)!;
    const v = (boxCy(m.a) + boxCy(m.b)) / 2;
    cache.set(key, v);
    return v;
  };

  const boxes: Box[] = [];
  for (const m of t.matches) {
    for (const side of ['a', 'b'] as const) {
      const d = m[side];
      const h = d.h ?? 37;
      const cy = boxCy(d) - t.offsetY;
      boxes.push({ id: `${m.key}:${side}`, matchKey: m.key, side, x: d.x - t.offsetX, y: cy - h / 2, w: d.w, h, cy });
    }
  }
  const championCy = outCy('GF') - t.offsetY;
  const champion: Box = {
    id: 'champion', matchKey: 'GF', side: 'a',
    x: t.champion.x - t.offsetX, w: t.champion.w, h: t.champion.h, cy: championCy, y: championCy - t.champion.h / 2,
  };

  const lines: TLine[] = [];
  for (const m of t.matches) {
    const a = boxes.find((b) => b.id === `${m.key}:a`)!;
    const b = boxes.find((bx) => bx.id === `${m.key}:b`)!;
    const parent = t.matches.flatMap((p) => (['a', 'b'] as const).map((s) => ({ p, s }))).find(({ p, s }) => p[s].from === m.key);
    const target = parent ? boxes.find((bx) => bx.id === `${parent.p.key}:${parent.s}`)! : champion;
    const jx = m.jx - t.offsetX;
    const mid = (a.cy + b.cy) / 2;
    let tail: string;
    if (m.route?.enter === 'top') tail = `M${jx} ${mid}H${target.x + target.w / 2}V${target.y}`;
    else if (Math.abs(target.cy - mid) < 0.5) tail = `M${jx} ${mid}H${target.x}`;
    else tail = `M${jx} ${mid}H${jx + 14}V${target.cy}H${target.x}`;
    lines.push({ matchKey: m.key, d: `M${a.x + a.w} ${a.cy}H${jx}V${b.cy}M${b.x + b.w} ${b.cy}H${jx}${tail}` });
  }
  return { boxes, champion, lines };
}

// Для генератора: связи «куда идёт победитель/проигравший» из шаблона
export function templateLinks() {
  return BGB10_MATCHES.map((m) => {
    const parent = BGB10_MATCHES.flatMap((p) => (['a', 'b'] as const).map((s) => ({ p, s }))).find(({ p, s }) => p[s].from === m.key);
    return {
      match: m,
      win: parent ? { key: parent.p.key, slot: parent.s } : undefined,
      lose: m.lose,
    };
  });
}
