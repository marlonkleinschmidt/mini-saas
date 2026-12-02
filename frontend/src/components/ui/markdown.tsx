// §21.3 — Markdown simples (respostas do agente e resumo do catálogo por IA) (parágrafos, títulos, listas, negrito, itálico,
// código). Gera elementos React a partir do texto — nenhum HTML do modelo chega ao DOM, então não há
// o que sanitizar além dos links: só rotas internas do app viram link; endereço externo (ou qualquer
// esquema como `javascript:`) aparece como texto.
import { Link } from 'react-router';

import type { ReactNode } from 'react';

/** Item de lista com um nível de sub-itens (níveis mais fundos entram no mesmo sub-nível). */
interface ListItem {
  text: string;
  children: string[];
}

type Block =
  | { type: 'paragraph'; lines: string[] }
  | { type: 'heading'; text: string }
  | { type: 'list'; ordered: boolean; items: ListItem[] }
  | { type: 'code'; text: string };

const LIST_ITEM = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*```/;

const indentOf = (line: string) => line.length - line.trimStart().length;

function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]!;

    if (FENCE.test(line)) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !FENCE.test(lines[index]!)) {
        code.push(lines[index]!);
        index += 1;
      }
      index += 1; // fecha a cerca (ou fim do texto, durante o streaming)
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }

    if (line.trim() === '') {
      index += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: 'heading', text: heading[1]! });
      index += 1;
      continue;
    }

    const listItem = LIST_ITEM.exec(line);
    if (listItem) {
      const ordered = listItem[2] !== undefined;
      const baseIndent = indentOf(line);
      const items: ListItem[] = [];
      while (index < lines.length) {
        const current = lines[index]!;
        const item = LIST_ITEM.exec(current);
        const last = items.at(-1);
        if (current.trim() === '') {
          // Linha em branco entre itens não encerra a lista.
          const next = lines.slice(index + 1).find((candidate) => candidate.trim() !== '');
          if (next === undefined || !LIST_ITEM.test(next)) break;
        } else if (item && indentOf(current) <= baseIndent + 1) {
          if ((item[2] !== undefined) !== ordered) break;
          items.push({ text: item[3]!, children: [] });
        } else if (item && last) {
          last.children.push(item[3]!);
        } else if (last && indentOf(current) > baseIndent) {
          // Linha recuada continua o item (ou sub-item) anterior.
          if (last.children.length > 0) {
            last.children[last.children.length - 1] += ` ${current.trim()}`;
          } else {
            last.text += ` ${current.trim()}`;
          }
        } else {
          break;
        }
        index += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index]!.trim() !== '' &&
      !FENCE.test(lines[index]!) &&
      !HEADING.test(lines[index]!) &&
      !LIST_ITEM.test(lines[index]!)
    ) {
      paragraph.push(lines[index]!.trim());
      index += 1;
    }
    blocks.push({ type: 'paragraph', lines: paragraph });
  }
  return blocks;
}

const INLINE =
  /(`[^`\n]+`|\*\*[^*\n]+?\*\*|__[^_\n]+?__|\[[^\]\n]+\]\([^)\s]+\)|\*[^*\s][^*\n]*?\*|(?<![\w])_[^_\s][^_\n]*?_(?![\w]))/;

/** Rota interna do app (`/produtos/...`); `//host` e `\` não passam. */
function internalPath(href: string): string | null {
  if (/^\/(?![/\\])[^\s\\]*$/.test(href)) return href;
  try {
    const url = new URL(href);
    if (url.origin === window.location.origin) return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    // não é URL absoluta
  }
  return null;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let rest = text;
  let position = 0;

  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      nodes.push(rest);
      break;
    }
    if (match.index > 0) nodes.push(rest.slice(0, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${position}`;

    if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className='rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[0.92em]'>
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(
        <strong key={key} className='font-semibold text-fg'>
          {renderInline(token.slice(2, -2), key)}
        </strong>,
      );
    } else if (token.startsWith('[')) {
      const [, label = '', href = ''] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token) ?? [];
      const path = internalPath(href);
      nodes.push(
        path ? (
          <Link
            key={key}
            to={path}
            className='font-medium text-brand-300 underline underline-offset-2 hover:text-brand-200'
          >
            {renderInline(label, key)}
          </Link>
        ) : (
          <span key={key}>{renderInline(label, key)}</span>
        ),
      );
    } else {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    }

    rest = rest.slice(match.index + token.length);
    position += 1;
  }
  return nodes;
}

export function Markdown({ content }: { content: string }) {
  return (
    <div className='grid gap-3 text-[14px] leading-relaxed text-white/85 [overflow-wrap:anywhere]'>
      {parseBlocks(content).map((block, index) => {
        const key = `b${index}`;
        switch (block.type) {
          case 'heading':
            return (
              <p key={key} className='font-semibold text-fg'>
                {renderInline(block.text, key)}
              </p>
            );
          case 'code':
            return (
              <pre
                key={key}
                className='overflow-x-auto rounded-xl bg-night-950/80 p-3 text-[12.5px] leading-[1.75] text-white/75 ring-1 ring-white/[0.06]'
              >
                <code>{block.text}</code>
              </pre>
            );
          case 'list': {
            const List = block.ordered ? 'ol' : 'ul';
            return (
              <List
                key={key}
                className={`grid gap-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-brand-400`}
              >
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    {renderInline(item.text, `${key}-${itemIndex}`)}
                    {item.children.length > 0 && (
                      <ul className='mt-1.5 grid list-[circle] gap-1 pl-5'>
                        {item.children.map((child, childIndex) => (
                          <li key={childIndex}>
                            {renderInline(child, `${key}-${itemIndex}-${childIndex}`)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </List>
            );
          }
          default:
            return (
              <p key={key}>
                {block.lines.map((line, lineIndex) => (
                  <span key={lineIndex}>
                    {lineIndex > 0 && <br />}
                    {renderInline(line, `${key}-${lineIndex}`)}
                  </span>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
