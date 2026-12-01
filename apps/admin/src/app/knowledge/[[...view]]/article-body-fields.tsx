'use client';

import { useRef, useState } from 'react';
import type { components } from '@assam/contracts';

type Revision = components['schemas']['KnowledgeDetailDto']['current'];
const control =
  'mt-1 block min-h-11 w-full border border-forest/30 bg-white px-2';
const action = 'min-h-11 text-sm underline underline-offset-4';

export function ArticleBodyFields({
  blocks,
  sources,
}: Pick<Revision, 'blocks' | 'sources'>) {
  const [blockRows, setBlockRows] = useState(() =>
    (blocks.length ? blocks : [{ kind: 'paragraph' as const, text: '' }]).map(
      (block, id) => ({ ...block, id }),
    ),
  );
  const [sourceRows, setSourceRows] = useState(() =>
    (sources.length ? sources : [{ label: '', url: '' }]).map((source, id) => ({
      ...source,
      id,
    })),
  );
  const nextBlock = useRef(blockRows.length);
  const nextSource = useRef(sourceRows.length);
  return (
    <>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-semibold">Article content</legend>
        {blockRows.map((block, index) => (
          <div
            key={block.id}
            className="space-y-2 border-t border-forest/20 pt-3"
          >
            <label className="block">
              Block {index + 1} type
              <select
                name="blockKind"
                className={control}
                defaultValue={block.kind}
              >
                <option value="paragraph">Paragraph</option>
                <option value="heading">Heading</option>
              </select>
            </label>
            <label className="block">
              Block {index + 1} text
              <textarea
                name="blockText"
                className={control}
                rows={3}
                maxLength={4000}
                defaultValue={block.text}
              />
            </label>
            <button
              type="button"
              className={action}
              onClick={() =>
                setBlockRows(blockRows.filter(({ id }) => id !== block.id))
              }
            >
              Remove block {index + 1}
            </button>
          </div>
        ))}
        <button
          type="button"
          className={action}
          disabled={blockRows.length >= 60}
          onClick={() => {
            const id = nextBlock.current++;
            setBlockRows([...blockRows, { id, kind: 'paragraph', text: '' }]);
          }}
        >
          Add content block
        </button>
      </fieldset>
      <fieldset className="min-w-0 space-y-3">
        <legend className="font-semibold">Sources</legend>
        <p className="text-sm">
          Editorial review requires at least one source.
        </p>
        {sourceRows.map((source, index) => (
          <div
            key={source.id}
            className="space-y-2 border-t border-forest/20 pt-3"
          >
            <label className="block">
              Source {index + 1} label
              <input
                name="sourceLabel"
                className={control}
                maxLength={160}
                defaultValue={source.label}
              />
            </label>
            <label className="block">
              Source {index + 1} URL
              <input
                name="sourceUrl"
                type="url"
                className={control}
                maxLength={1000}
                defaultValue={source.url}
              />
            </label>
            <button
              type="button"
              className={action}
              onClick={() =>
                setSourceRows(sourceRows.filter(({ id }) => id !== source.id))
              }
            >
              Remove source {index + 1}
            </button>
          </div>
        ))}
        <button
          type="button"
          className={action}
          disabled={sourceRows.length >= 20}
          onClick={() => {
            const id = nextSource.current++;
            setSourceRows([...sourceRows, { id, label: '', url: '' }]);
          }}
        >
          Add source
        </button>
      </fieldset>
    </>
  );
}
