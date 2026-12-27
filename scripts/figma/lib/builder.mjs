// Сборка кода для use_figma из page-spec: один page-spec → последовательность ops (create → cards… → finalize),
// каждая из которых укладывается в лимит use_figma (50 000 символов кода / 100 KiB JSON-запроса).
import { RUNTIME } from './runtime.mjs';

export const MAX_SCRIPT_BYTES = 40000;

export function codeFor(spec) {
  return 'const SPEC = ' + JSON.stringify(spec) + ';\n' + RUNTIME;
}

export function bytesOf(s) {
  return Buffer.byteLength(String(s), 'utf8');
}

/**
 * @param {object} fullSpec page-spec (см. runtime.mjs). fullSpec.pageId — только для уже существующей страницы.
 * @param {{maxBytes?: number}} [opts]
 * @returns {{steps: Array<{op:string, spec:object, code:string, bytes:number, description:string}>}}
 */
export function splitPageOps(fullSpec, opts = {}) {
  const max = opts.maxBytes || MAX_SCRIPT_BYTES;
  const groups = (fullSpec.groups || []).map((g) => ({ ...g, cards: g.cards || [] }));
  const frameName = fullSpec.frameName || ('BOARD::' + fullSpec.pageName);
  const createSpec = {
    op: 'create',
    pageId: fullSpec.pageId,
    pageName: fullSpec.pageName,
    pageW: fullSpec.pageW,
    header: fullSpec.header,
    heroes: fullSpec.heroes || [],
    groups: groups.map((g) => ({ ...g, cards: [] })),
    frameName,
  };
  for (const k of ['mode', 'sectionName', 'position', 'clearPage', 'sectionBg']) {
    if (fullSpec[k] !== undefined) createSpec[k] = fullSpec[k];
  }
  const remaining = groups.map(() => []);
  let createClosed = false;
  let inCreate = 0;
  for (let gi = 0; gi < groups.length; gi++) {
    for (const card of groups[gi].cards) {
      if (!createClosed) {
        createSpec.groups[gi].cards.push(card);
        if (bytesOf(codeFor(createSpec)) <= max) { inCreate++; continue; }
        createSpec.groups[gi].cards.pop();
        createClosed = true;
      }
      remaining[gi].push(card);
    }
  }
  const steps = [];
  steps.push({
    op: 'create',
    spec: createSpec,
    code: codeFor(createSpec),
    bytes: bytesOf(codeFor(createSpec)),
    description: `Создать страницу «${fullSpec.pageName}»: шапка, hero ×${createSpec.heroes.length}, групп ×${createSpec.groups.length}, карточек в create: ${inCreate}`,
  });

  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const cards = remaining[gi];
    if (!cards.length) continue;
    let chunk = [];
    let k = 1;
    const flush = () => {
      if (!chunk.length) return;
      const spec = {
        op: 'cards',
        pageId: fullSpec.pageId,
        pageName: fullSpec.pageName,
        frameName,
        groupId: g.id,
        group: { id: g.id, columns: g.columns, cardW: g.cardW, gap: g.gap },
        cards: chunk,
      };
      const code = codeFor(spec);
      steps.push({
        op: 'cards',
        spec,
        code,
        bytes: bytesOf(code),
        description: `Добавить ${chunk.length} карточек в группу «${g.title || g.id}» (${g.id}), часть ${k}`,
      });
      chunk = [];
      k += 1;
    };
    for (const card of cards) {
      chunk.push(card);
      const specTry = { op: 'cards', pageId: fullSpec.pageId, pageName: fullSpec.pageName, frameName, groupId: g.id, group: { id: g.id, columns: g.columns, cardW: g.cardW, gap: g.gap }, cards: chunk };
      if (bytesOf(codeFor(specTry)) > max) {
        chunk.pop();
        if (!chunk.length) {
          throw new Error(`Карточка «${card.id}» не помещается в лимит use_figma (${max} байт). Сократите текст или разбейте её.`);
        }
        flush();
        chunk.push(card);
      }
    }
    flush();
  }

  if (fullSpec.footer) {
    const spec = { op: 'finalize', pageName: fullSpec.pageName, pageId: fullSpec.pageId, frameName, footer: fullSpec.footer };
    const code = codeFor(spec);
    steps.push({
      op: 'finalize',
      spec,
      code,
      bytes: bytesOf(code),
      description: `Добавить футер и вернуть размеры страницы «${fullSpec.pageName}»`,
    });
  }
  return { steps };
}

/** Полный JSON-запрос к use_figma (для оценки лимита 100 KiB). */
export function requestBytes(code) {
  return bytesOf(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'use_figma', arguments: { fileKey: 'x'.repeat(43), code, description: 'd'.repeat(200), skillNames: 'figma-use,figma-generate-design' } } }));
}
